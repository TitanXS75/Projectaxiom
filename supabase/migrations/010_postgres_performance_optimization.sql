-- ============================================================================
-- 010: Postgres Performance Optimization (Indexes & Consolidated RLS Policies)
-- Topic: Missing FK indexes, hot-path composite/partial indexes, single
--        permissive policy per role/action (eliminates 22 redundant policy lints)
-- Run order: 10 of 10 (requires 001 through 009)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. MISSING FOREIGN KEY INDEXES (Supabase Lint: 0001_unindexed_foreign_keys)
--    Speeds up JOINs and prevents full table scans / lock amplification on
--    ON DELETE CASCADE / ON DELETE SET NULL.
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_attendances_section_id
    ON public.attendances (section_id);
CREATE INDEX IF NOT EXISTS idx_cta_section_id
    ON public.course_teacher_assignments (section_id);
CREATE INDEX IF NOT EXISTS idx_cta_semester_id
    ON public.course_teacher_assignments (semester_id);
CREATE INDEX IF NOT EXISTS idx_exams_class_id
    ON public.exams (class_id);
CREATE INDEX IF NOT EXISTS idx_institution_invites_invited_by
    ON public.institution_invites (invited_by);
CREATE INDEX IF NOT EXISTS idx_institutions_created_by
    ON public.institutions (created_by);
CREATE INDEX IF NOT EXISTS idx_routines_class_id
    ON public.routines (class_id);
CREATE INDEX IF NOT EXISTS idx_routines_section_id
    ON public.routines (section_id);
CREATE INDEX IF NOT EXISTS idx_sar_section_id
    ON public.student_academic_records (section_id);
CREATE INDEX IF NOT EXISTS idx_students_section_id
    ON public.students (section_id);

-- ----------------------------------------------------------------------------
-- 2. HOT-PATH COMPOSITE & PARTIAL INDEXES (matching actual app queries)
-- ----------------------------------------------------------------------------
-- /meadmin dashboard: institutions ordered newest first
CREATE INDEX IF NOT EXISTS idx_institutions_created_at_desc
    ON public.institutions (created_at DESC);

-- /meadmin dashboard: latest invite lookup per institution
CREATE INDEX IF NOT EXISTS idx_institution_invites_inst_created_desc
    ON public.institution_invites (institution_id, created_at DESC);

-- /meadmin dashboard: enrolled teachers & students roster (partial index)
CREATE INDEX IF NOT EXISTS idx_profiles_members_created_desc
    ON public.profiles (created_at DESC)
    WHERE role IN ('teacher', 'student') AND institution_id IS NOT NULL;

-- ERP views: ordered tenant queries
CREATE INDEX IF NOT EXISTS idx_sessions_institution_start_desc
    ON public.academic_sessions (institution_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_classes_institution_numeric_asc
    ON public.school_classes (institution_id, numeric_name ASC);
CREATE INDEX IF NOT EXISTS idx_teachers_institution_first_name_asc
    ON public.teachers (institution_id, first_name ASC);

-- ----------------------------------------------------------------------------
-- 3. CONSOLIDATE RLS POLICIES (eliminates 0006_multiple_permissive_policies)
--    Replaces FOR ALL policies that overlapped with FOR SELECT/INSERT/UPDATE
--    so every table has at most ONE permissive policy per role and action.
-- ----------------------------------------------------------------------------

-- 3a. Pure tenant-scoped catalog tables (admin/super_admin write)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'academic_sessions',
        'semesters',
        'school_classes',
        'sections',
        'courses',
        'grading_rules',
        'routines',
        'events',
        'course_teacher_assignments'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_admin_manage_tenant ON public.%I', tbl, tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I_admin_insert ON public.%I', tbl, tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I_admin_update ON public.%I', tbl, tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I_admin_delete ON public.%I', tbl, tbl);

        EXECUTE format(
            'CREATE POLICY %I_admin_insert ON public.%I FOR INSERT TO authenticated '
            'WITH CHECK ((SELECT private.is_super_admin()) OR ((SELECT private.current_user_role()) = ''admin'' AND institution_id = (SELECT private.current_user_institution_id())))',
            tbl, tbl
        );
        EXECUTE format(
            'CREATE POLICY %I_admin_update ON public.%I FOR UPDATE TO authenticated '
            'USING ((SELECT private.is_super_admin()) OR ((SELECT private.current_user_role()) = ''admin'' AND institution_id = (SELECT private.current_user_institution_id()))) '
            'WITH CHECK ((SELECT private.is_super_admin()) OR ((SELECT private.current_user_role()) = ''admin'' AND institution_id = (SELECT private.current_user_institution_id())))',
            tbl, tbl
        );
        EXECUTE format(
            'CREATE POLICY %I_admin_delete ON public.%I FOR DELETE TO authenticated '
            'USING ((SELECT private.is_super_admin()) OR ((SELECT private.current_user_role()) = ''admin'' AND institution_id = (SELECT private.current_user_institution_id())))',
            tbl, tbl
        );
    END LOOP;
END $$;

-- 3b. Notices (staff insert, admin update/delete)
DROP POLICY IF EXISTS notices_admin_manage_tenant ON public.notices;
DROP POLICY IF EXISTS notices_teacher_insert ON public.notices;
DROP POLICY IF EXISTS notices_staff_insert ON public.notices;
DROP POLICY IF EXISTS notices_admin_update ON public.notices;
DROP POLICY IF EXISTS notices_admin_delete ON public.notices;

CREATE POLICY notices_staff_insert ON public.notices
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('teacher', 'admin')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

CREATE POLICY notices_admin_update ON public.notices
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

CREATE POLICY notices_admin_delete ON public.notices
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

-- 3c. Exams (staff insert/update/delete; single select policy remains)
DROP POLICY IF EXISTS exams_admin_manage_tenant ON public.exams;
DROP POLICY IF EXISTS exams_teacher_manage ON public.exams;
DROP POLICY IF EXISTS exams_staff_insert ON public.exams;
DROP POLICY IF EXISTS exams_staff_update ON public.exams;
DROP POLICY IF EXISTS exams_staff_delete ON public.exams;

CREATE POLICY exams_staff_insert ON public.exams
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('teacher', 'admin')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

CREATE POLICY exams_staff_update ON public.exams
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('teacher', 'admin')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('teacher', 'admin')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

CREATE POLICY exams_staff_delete ON public.exams
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('teacher', 'admin')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

-- 3d. Teachers, Students, Student Academic Records (admin write split per action)
DROP POLICY IF EXISTS teachers_admin_write ON public.teachers;
CREATE POLICY teachers_admin_insert ON public.teachers
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY teachers_admin_update ON public.teachers
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY teachers_admin_delete ON public.teachers
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

DROP POLICY IF EXISTS students_admin_write ON public.students;
CREATE POLICY students_admin_insert ON public.students
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY students_admin_update ON public.students
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY students_admin_delete ON public.students
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

DROP POLICY IF EXISTS sar_admin_write ON public.student_academic_records;
CREATE POLICY sar_admin_insert ON public.student_academic_records
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY sar_admin_update ON public.student_academic_records
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY sar_admin_delete ON public.student_academic_records
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

-- 3e. Attendances & Exam Marks (staff write split per action)
DROP POLICY IF EXISTS attendances_staff_write ON public.attendances;
CREATE POLICY attendances_staff_insert ON public.attendances
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY attendances_staff_update ON public.attendances
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY attendances_staff_delete ON public.attendances
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

DROP POLICY IF EXISTS exam_marks_staff_write ON public.exam_marks;
CREATE POLICY exam_marks_staff_insert ON public.exam_marks
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY exam_marks_staff_update ON public.exam_marks
    FOR UPDATE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    )
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );
CREATE POLICY exam_marks_staff_delete ON public.exam_marks
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) IN ('admin', 'teacher')
            AND institution_id = (SELECT private.current_user_institution_id())
        )
    );

-- 3f. Profiles (single policy per action; self role/institution_id remain locked)
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_insert ON public.profiles;
DROP POLICY IF EXISTS profiles_update_consolidated ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_delete ON public.profiles;

CREATE POLICY profiles_admin_insert ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id IS NOT NULL
            AND institution_id = (SELECT private.current_user_institution_id())
            AND role IN ('student', 'teacher')
        )
    );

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
            AND institution_id IS NOT DISTINCT FROM (SELECT private.current_user_institution_id())
        )
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id IS NOT NULL
            AND institution_id = (SELECT private.current_user_institution_id())
            AND role IN ('student', 'teacher')
        )
    );

CREATE POLICY profiles_admin_delete ON public.profiles
    FOR DELETE TO authenticated
    USING (
        (SELECT private.is_super_admin())
        OR (
            (SELECT private.current_user_role()) = 'admin'
            AND institution_id IS NOT NULL
            AND institution_id = (SELECT private.current_user_institution_id())
            AND role IN ('student', 'teacher', 'admin')
        )
    );

-- Refresh planner statistics after creating indexes
ANALYZE;
