-- ============================================================================
-- 008: Super Admin Allowlist (Verified Email Promotion)
-- Topic: Platform Owner (/meadmin) Bootstrapping
-- Run order: 8 of 8 (requires 001 through 007)
-- Security: Stored in non-exposed `private` schema with RLS enabled and zero
--           anon/authenticated grants. Promotes ONLY after email confirmation
--           (auth.users.email_confirmed_at IS NOT NULL).
-- ============================================================================

CREATE TABLE IF NOT EXISTS private.super_admin_allowlist (
    email TEXT PRIMARY KEY,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT super_admin_allowlist_email_lower CHECK (email = lower(btrim(email)) AND email <> '')
);

ALTER TABLE private.super_admin_allowlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.super_admin_allowlist FROM PUBLIC, anon, authenticated;

INSERT INTO private.super_admin_allowlist (email)
VALUES
    ('sarthak.sontakke05@gmail.com'),
    ('rohitsable504@gmail.com')
ON CONFLICT (email) DO NOTHING;

-- Promote only verified auth.users whose email is in private.super_admin_allowlist
CREATE OR REPLACE FUNCTION private.sync_allowlisted_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.email_confirmed_at IS NOT NULL AND EXISTS (
        SELECT 1
        FROM private.super_admin_allowlist a
        WHERE a.email = lower(btrim(COALESCE(NEW.email, '')))
    ) THEN
        UPDATE public.profiles
        SET role = 'super_admin',
            updated_at = NOW()
        WHERE id = NEW.id
          AND role <> 'super_admin';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.sync_allowlisted_super_admin() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_allowlisted_super_admin ON auth.users;
CREATE TRIGGER on_auth_user_allowlisted_super_admin
    AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
    FOR EACH ROW EXECUTE FUNCTION private.sync_allowlisted_super_admin();

-- Promote any already-existing confirmed accounts immediately
UPDATE public.profiles p
SET role = 'super_admin',
    updated_at = NOW()
FROM auth.users u
JOIN private.super_admin_allowlist a
  ON a.email = lower(btrim(COALESCE(u.email, '')))
WHERE p.id = u.id
  AND u.email_confirmed_at IS NOT NULL
  AND p.role <> 'super_admin';

-- To add more super_admins later:
-- INSERT INTO private.super_admin_allowlist (email) VALUES ('new-owner@domain.edu') ON CONFLICT DO NOTHING;
