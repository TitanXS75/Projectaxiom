-- ============================================================================
-- 011: Drop Redundant Single-Column Indexes
-- Topic: Index Hygiene (covered by leftmost prefix of composite indexes in 010)
-- Run order: 11 of 11 (requires 010)
-- ============================================================================

DROP INDEX IF EXISTS public.idx_institution_invites_institution_id;
DROP INDEX IF EXISTS public.idx_sessions_institution_id;
DROP INDEX IF EXISTS public.idx_classes_institution_id;
DROP INDEX IF EXISTS public.idx_teachers_institution_id;
