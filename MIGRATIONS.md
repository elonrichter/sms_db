# MIGRATIONS LEDGER

Append-only, idempotent SQL in [`supabase/migrations/`](supabase/migrations/). Apply in
numeric order with `supabase db push` or the Supabase SQL editor. **Never edit an applied
migration — add a new numbered one.** Record every migration here.

| # | File | Purpose | Idempotent | Applied (env / date) |
| --- | --- | --- | --- | --- |
| 0001 | `0001_init.sql` | Enums, all tables (brands, subscribers, consent_events, app_users, api_tokens, status_update_batches, audit_log), indexes, RLS enabled | ✅ | _pending_ |
| 0002 | `0002_immutability.sql` | Trigger blocking UPDATE/DELETE on `consent_events` (all roles); revoke UPDATE/DELETE from anon/authenticated | ✅ | _pending_ |
| 0003 | `0003_rpcs.sql` | RPCs `ingest_subscription`, `status_update_preview`, `status_update_commit`; revoke EXECUTE from anon/authenticated | ✅ | _pending_ |
| 0004 | `0004_grants.sql` | Grant `service_role` full access to public tables/sequences/functions (+ default privileges); fixes "42501 permission denied" | ✅ | _pending_ |

## How to add a migration
1. Create `supabase/migrations/NNNN_short_name.sql` (next number).
2. Make it idempotent: `create table if not exists`, enum `do $$ … $$` guards,
   `create or replace function`, `create index if not exists`, `drop trigger if exists` then
   `create trigger`.
3. Preserve the `consent_events` immutability invariant.
4. Add a row above and update the "Applied" column when you run it against an environment.
5. Run `npm run verify` and update [ARCHITECTURE.md](ARCHITECTURE.md).
