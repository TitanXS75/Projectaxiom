# Supabase Multi-Tenant ERP Migrations

The ERP and `/meadmin` platform database schema is split by topic in execution order under `supabase/migrations/`.

## Run Order

Execute these files in order in the Supabase SQL Editor (or with `supabase db push`):

| Order | File | Topic | Contents |
| :---: | :--- | :--- | :--- |
| 1 | `001_extensions_and_auth_profiles.sql` | Auth, Institutions, Invites & Helpers | `pgcrypto`, non-exposed `private` schema helpers, `institutions`, `institution_invites`, `profiles` (`student`/`teacher`/`admin`/`super_admin`), safe `handle_new_auth_user()` trigger, `list_signup_institutions()` and `get_institution_invite()` RPCs |
| 2 | `002_academic_structure.sql` | Academic Structure | Tenant-scoped `academic_sessions`, `semesters`, `school_classes`, `sections`, `courses` with date/value checks |
| 3 | `003_people_and_enrollments.sql` | People & Enrollments | Tenant-scoped `teachers`, `students`, `student_academic_records`, `course_teacher_assignments` |
| 4 | `004_attendance_exams_timetable.sql` | Operations & Assessments | Tenant-scoped `attendances`, `exams`, `exam_marks`, `grading_rules`, `routines` |
| 5 | `005_notices_and_events.sql` | Communications | Tenant-scoped `notices`, `events` |
| 6 | `006_indexes.sql` | Performance Indexes | Foreign-key, tenant (`institution_id`), partial active, and composite RLS indexes |
| 7 | `007_rls_policies.sql` | Security / RLS & Summary View | `ENABLE ROW LEVEL SECURITY`, `(SELECT auth.uid())` `initPlan` policies, tenant isolation, `super_admin` access, and `security_invoker` `institution_member_summary` view |
| 8 | `008_super_admin_allowlist.sql` | Super Admin Bootstrap | Non-exposed `private.super_admin_allowlist` table + verified-email promotion trigger for platform owners |
| 9 | `009_revoke_trigger_rpc_execute.sql` | Security Hardening | Revokes direct `anon`/`authenticated` RPC execution on trigger functions |
| 10 | `010_postgres_performance_optimization.sql` | Performance & RLS Tuning | Adds 10 missing FK indexes, 6 hot-path composite/partial indexes, and consolidates RLS to one permissive policy per role/action |
| 11 | `011_drop_redundant_indexes.sql` | Index Hygiene | Drops 4 single-column indexes fully covered by the leftmost prefix of composite indexes from `010` |
| 12 | `012_join_requests_approval.sql` | Join Requests & Approvals | Adds `profiles.approval_status`, `public.join_requests`, `list_signup_teachers()`, and atomic `review_join_request()` RPC (teachers approved by admin; students approved by joined teacher or admin) |

## Create Platform Owner (`super_admin`)

Self-signup never grants `admin` or `super_admin`. Verified emails listed in `private.super_admin_allowlist` (`sarthak.sontakke05@gmail.com` and `rohitsable504@gmail.com`) are automatically promoted once `email_confirmed_at` is set.

To add more platform owners later, run this in the Supabase SQL Editor:

```sql
INSERT INTO private.super_admin_allowlist (email)
VALUES ('new-owner@domain.edu')
ON CONFLICT (email) DO NOTHING;

-- If already signed up and email-confirmed:
UPDATE public.profiles
SET role = 'super_admin'
WHERE lower(email) = 'new-owner@domain.edu';
```

## Environment Setup

1. Keep your **publishable key** (`sb_publishable_...`) in `apps/web/.env` as `VITE_SUPABASE_ANON_KEY`.
2. Keep your **secret key** (`sb_secret_...`) strictly in root `.env` as `SUPABASE_SERVICE_ROLE_KEY` (never in `VITE_*` variables).
3. Add `VITE_SUPABASE_URL="https://your-project-ref.supabase.co"` when ready to go live. Leave it blank to stay in 100% offline local mode.
