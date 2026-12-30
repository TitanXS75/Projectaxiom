-- ============================================================================
-- 012: Teacher & Student Join Requests + Approval Workflow
-- Topic: Multi-Tenant Onboarding Approvals
--   - Teachers signing up for an institution go to `pending` -> reviewed by
--     Institution Admin (or super_admin).
--   - Students signing up for an institution go to `pending` -> reviewed by
--     the chosen joined Teacher (or any approved teacher in the institution if
--     none specified) AND by the Institution Admin (or super_admin).
--   - Pending/rejected users cannot access tenant ERP data until approved.
-- Run order: 12 of 12 (requires 001 through 011)
-- ============================================================================

-- 1. Add approval_status to public.profiles
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('pending', 'approved', 'rejected'));

-- 2. Join requests table (source of truth & audit trail)
CREATE TABLE IF NOT EXISTS public.join_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('teacher', 'student')),
    target_teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    note TEXT,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT join_requests_user_inst_unique UNIQUE (user_id, institution_id)
);

DROP TRIGGER IF EXISTS trg_join_requests_updated_at ON public.join_requests;
CREATE TRIGGER trg_join_requests_updated_at
    BEFORE UPDATE ON public.join_requests
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.join_requests TO authenticated;

-- 3. Indexes (covers all FKs + hot dashboard queries + partial pending queues)
CREATE INDEX IF NOT EXISTS idx_profiles_inst_approval_role
    ON public.profiles (institution_id, approval_status, role);

CREATE INDEX IF NOT EXISTS idx_join_requests_inst_status_created
    ON public.join_requests (institution_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_join_requests_teacher_pending
    ON public.join_requests (target_teacher_id, created_at DESC)
    WHERE role = 'student' AND status = 'pending';

CREATE INDEX IF NOT EXISTS idx_join_requests_user_id
    ON public.join_requests (user_id);

CREATE INDEX IF NOT EXISTS idx_join_requests_reviewed_by
    ON public.join_requests (reviewed_by);

CREATE INDEX IF NOT EXISTS idx_join_requests_target_teacher_id
    ON public.join_requests (target_teacher_id);

-- 4. Private helper for current_user_approval_status + gate tenant access
--    on approval_status = 'approved' so pending users cannot read ERP tables.
CREATE OR REPLACE FUNCTION private.current_user_approval_status()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.approval_status
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
    LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION private.current_user_approval_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_approval_status() TO authenticated;

CREATE OR REPLACE FUNCTION private.current_user_institution_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.institution_id
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.approval_status = 'approved'
    LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION private.current_user_institution_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_institution_id() TO authenticated;

-- 5. Lock approval_status on self-updates in profiles_update_consolidated
DROP POLICY IF EXISTS profiles_update_consolidated ON public.profiles;
CREATE POLICY profiles_update_consolidated ON public.profiles
    FOR UPDATE TO authenticated
    USING (
        id = (SELECT auth.uid())
        OR (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id IS NOT NULL
            AND institution_id = (SELECT private.current_user_institution_id())
            AND role IN ('student', 'teacher', 'admin')
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            id = (SELECT auth.uid())
            AND role = (SELECT private.current_user_role())
            AND approval_status = (SELECT private.current_user_approval_status())
            AND institution_id IS NOT DISTINCT FROM (SELECT private.current_user_institution_id())
        )
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id IS NOT NULL
            AND institution_id = (SELECT private.current_user_institution_id())
            AND role IN ('student', 'teacher')
        )
    );

-- 6. RLS on public.join_requests (exactly 1 permissive policy per action)
DROP POLICY IF EXISTS join_requests_select ON public.join_requests;
CREATE POLICY join_requests_select ON public.join_requests
    FOR SELECT TO authenticated
    USING (
        user_id = (SELECT auth.uid())
        OR (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
        OR (
            (SELECT private.current_user_role()) = 'teacher'
            AND role = 'student'
            AND institution_id = (SELECT private.current_user_institution_id())
            AND (
                target_teacher_id = (SELECT auth.uid())
                OR target_teacher_id IS NULL
            )
        )
    );

DROP POLICY IF EXISTS join_requests_insert_own ON public.join_requests;
CREATE POLICY join_requests_insert_own ON public.join_requests
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND status = 'pending'
        AND role IN ('teacher', 'student')
    );

DROP POLICY IF EXISTS join_requests_super_admin_update ON public.join_requests;
CREATE POLICY join_requests_super_admin_update ON public.join_requests
    FOR UPDATE TO authenticated
    USING ((SELECT private.is_super_admin()))
    WITH CHECK ((SELECT private.is_super_admin()));

DROP POLICY IF EXISTS join_requests_super_admin_delete ON public.join_requests;
CREATE POLICY join_requests_super_admin_delete ON public.join_requests
    FOR DELETE TO authenticated
    USING ((SELECT private.is_super_admin()));

-- 7. Update handle_new_auth_user() to set approval_status='pending' and create
--    a join_requests row when a teacher or student selects an institution.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    requested_role TEXT;
    safe_role TEXT;
    raw_inst_id TEXT;
    valid_inst_id UUID;
    raw_teacher_id TEXT;
    valid_teacher_id UUID;
    initial_approval TEXT;
    clean_note TEXT;
BEGIN
    requested_role := lower(btrim(COALESCE(NEW.raw_user_meta_data ->> 'role', 'student')));
    safe_role := CASE
        WHEN requested_role IN ('student', 'teacher') THEN requested_role
        ELSE 'student'
    END;

    raw_inst_id := btrim(COALESCE(NEW.raw_user_meta_data ->> 'institution_id', ''));
    valid_inst_id := NULL;
    IF raw_inst_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        SELECT i.id INTO valid_inst_id
        FROM public.institutions i
        WHERE i.id = raw_inst_id::uuid AND i.is_active = TRUE
        LIMIT 1;
    END IF;

    -- Joining an institution requires approval before accessing tenant data
    initial_approval := CASE
        WHEN valid_inst_id IS NOT NULL THEN 'pending'
        ELSE 'approved'
    END;

    INSERT INTO public.profiles (
        id,
        institution_id,
        email,
        full_name,
        role,
        approval_status,
        id_number,
        department
    )
    VALUES (
        NEW.id,
        valid_inst_id,
        COALESCE(NEW.email, ''),
        COALESCE(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
        safe_role,
        initial_approval,
        NULLIF(btrim(NEW.raw_user_meta_data ->> 'id_number'), ''),
        NULLIF(btrim(NEW.raw_user_meta_data ->> 'department'), '')
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
        id_number = COALESCE(EXCLUDED.id_number, public.profiles.id_number),
        department = COALESCE(EXCLUDED.department, public.profiles.department),
        institution_id = COALESCE(public.profiles.institution_id, EXCLUDED.institution_id),
        updated_at = NOW();

    IF valid_inst_id IS NOT NULL THEN
        valid_teacher_id := NULL;
        IF safe_role = 'student' THEN
            raw_teacher_id := btrim(COALESCE(NEW.raw_user_meta_data ->> 'target_teacher_id', ''));
            IF raw_teacher_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
                SELECT p.id INTO valid_teacher_id
                FROM public.profiles p
                WHERE p.id = raw_teacher_id::uuid
                  AND p.institution_id = valid_inst_id
                  AND p.role = 'teacher'
                  AND p.approval_status = 'approved'
                LIMIT 1;
            END IF;
        END IF;

        clean_note := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'join_note', '')), '');

        INSERT INTO public.join_requests (
            user_id,
            institution_id,
            role,
            target_teacher_id,
            status,
            note
        )
        VALUES (
            NEW.id,
            valid_inst_id,
            safe_role,
            valid_teacher_id,
            'pending',
            clean_note
        )
        ON CONFLICT (user_id, institution_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- 8. Public-safe RPC for Student Sign Up teacher picker (only approved teachers;
--    never exposes emails, IDs, or pending/rejected accounts).
CREATE OR REPLACE FUNCTION public.list_signup_teachers(p_institution_id UUID)
RETURNS TABLE (
    id UUID,
    full_name TEXT,
    department TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.id, p.full_name, p.department
    FROM public.profiles p
    WHERE p.institution_id = p_institution_id
      AND p.role = 'teacher'
      AND p.approval_status = 'approved'
    ORDER BY p.full_name ASC;
$$;

REVOKE EXECUTE ON FUNCTION public.list_signup_teachers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_signup_teachers(UUID) TO anon, authenticated;

-- 9. Atomic RPC to approve or reject a join request.
--    - super_admin: any request
--    - approved admin: any teacher or student request in their own institution
--    - approved teacher: student requests in their own institution assigned to
--      them (or unassigned / open requests)
--    - On approval, updates profiles.approval_status='approved' AND registers
--      the user inside public.teachers or public.students for ERP rosters.
CREATE OR REPLACE FUNCTION public.review_join_request(
    p_request_id UUID,
    p_decision TEXT,
    p_rejection_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
    request_id UUID,
    status TEXT,
    reviewed_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID;
    v_caller_role TEXT;
    v_caller_inst UUID;
    v_caller_approval TEXT;
    v_req RECORD;
    v_profile RECORD;
    v_decision TEXT;
    v_now TIMESTAMPTZ := NOW();
    v_first_name TEXT;
    v_last_name TEXT;
BEGIN
    v_uid := (SELECT auth.uid());
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
    END IF;

    v_decision := lower(btrim(COALESCE(p_decision, '')));
    IF v_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected.' USING ERRCODE = '22023';
    END IF;

    SELECT p.role, p.institution_id, p.approval_status
    INTO v_caller_role, v_caller_inst, v_caller_approval
    FROM public.profiles p
    WHERE p.id = v_uid
    LIMIT 1;

    IF v_caller_role IS NULL THEN
        RAISE EXCEPTION 'Caller profile not found.' USING ERRCODE = '42501';
    END IF;

    SELECT jr.*
    INTO v_req
    FROM public.join_requests jr
    WHERE jr.id = p_request_id
    FOR UPDATE;

    IF v_req.id IS NULL THEN
        RAISE EXCEPTION 'Join request not found.' USING ERRCODE = 'P0002';
    END IF;

    IF v_caller_role = 'super_admin' THEN
        NULL;
    ELSIF v_caller_role = 'admin'
          AND v_caller_approval = 'approved'
          AND v_caller_inst = v_req.institution_id THEN
        NULL;
    ELSIF v_caller_role = 'teacher'
          AND v_caller_approval = 'approved'
          AND v_caller_inst = v_req.institution_id
          AND v_req.role = 'student'
          AND (v_req.target_teacher_id = v_uid OR v_req.target_teacher_id IS NULL) THEN
        NULL;
    ELSE
        RAISE EXCEPTION 'You are not authorized to review this request.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.join_requests
    SET status = v_decision,
        reviewed_by = v_uid,
        reviewed_at = v_now,
        rejection_reason = CASE
            WHEN v_decision = 'rejected' THEN NULLIF(btrim(COALESCE(p_rejection_reason, '')), '')
            ELSE NULL
        END,
        updated_at = v_now
    WHERE id = v_req.id;

    UPDATE public.profiles
    SET approval_status = v_decision,
        updated_at = v_now
    WHERE id = v_req.user_id
      AND role IN ('teacher', 'student');

    IF v_decision = 'approved' THEN
        SELECT p.id, p.full_name, p.email, p.id_number, p.department
        INTO v_profile
        FROM public.profiles p
        WHERE p.id = v_req.user_id;

        v_first_name := COALESCE(NULLIF(split_part(btrim(COALESCE(v_profile.full_name, '')), ' ', 1), ''), 'Member');
        v_last_name := COALESCE(NULLIF(btrim(substring(btrim(COALESCE(v_profile.full_name, '')) FROM length(v_first_name) + 1)), ''), '-');

        IF v_req.role = 'teacher' THEN
            INSERT INTO public.teachers (
                id, institution_id, user_id, first_name, last_name, email, employee_id, department
            )
            VALUES (
                'tch-' || replace(v_req.user_id::text, '-', ''),
                v_req.institution_id,
                v_req.user_id,
                v_first_name,
                v_last_name,
                v_profile.email,
                v_profile.id_number,
                v_profile.department
            )
            ON CONFLICT (user_id) DO NOTHING;
        ELSIF v_req.role = 'student' THEN
            INSERT INTO public.students (
                id, institution_id, user_id, first_name, last_name, email, roll_number, department
            )
            VALUES (
                'stu-' || replace(v_req.user_id::text, '-', ''),
                v_req.institution_id,
                v_req.user_id,
                v_first_name,
                v_last_name,
                v_profile.email,
                v_profile.id_number,
                v_profile.department
            )
            ON CONFLICT (user_id) DO NOTHING;
        END IF;
    END IF;

    RETURN QUERY SELECT v_req.id, v_decision, v_now;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.review_join_request(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_join_request(UUID, TEXT, TEXT) TO authenticated;

ANALYZE;
