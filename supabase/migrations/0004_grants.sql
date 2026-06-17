-- ============================================================================
-- Ensure the server's `service_role` has full access to the app's objects.
-- `service_role` is the trusted, server-only role (it bypasses RLS and never
-- reaches the browser), so the app relies on it for all reads/writes. On some
-- projects new tables aren't auto-granted to it → "42501 permission denied".
-- These grants are idempotent and safe to re-run.
--
-- Immutability of consent_events is still enforced by the trigger in 0002 (a
-- grant does not override a BEFORE UPDATE/DELETE trigger), so append-only holds.
-- ============================================================================

grant usage on schema public to service_role;

grant all privileges on all tables    in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute        on all functions in schema public to service_role;

-- Future objects created by the migrator role inherit the same grants.
alter default privileges in schema public grant all     on tables    to service_role;
alter default privileges in schema public grant all     on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
