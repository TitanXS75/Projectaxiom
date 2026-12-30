-- ============================================================================
-- 009: Revoke Public RPC Execute on Trigger Functions
-- Topic: Security Hardening (Supabase Security Advisor Fix)
-- Run order: 9 of 9 (requires 001)
-- ============================================================================

-- Trigger functions should never be directly callable via PostgREST RPC.
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable'
    ) THEN
        EXECUTE 'REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
    END IF;
END $$;
