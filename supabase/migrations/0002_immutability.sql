-- ============================================================================
-- SPEC 03 §2.4 / §8 — consent_events is the legal audit record: append-only.
-- Enforce immutability at the DB level for EVERY role (including the service
-- role the app uses) via a trigger, and revoke UPDATE/DELETE from the client
-- roles. Corrections are new INSERTs, never edits.
-- ============================================================================

create or replace function prevent_consent_event_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'consent_events is append-only — % is not permitted', tg_op
    using errcode = 'restrict_violation';
end;
$$;

drop trigger if exists consent_events_block_update on consent_events;
create trigger consent_events_block_update
  before update on consent_events
  for each row execute function prevent_consent_event_mutation();

drop trigger if exists consent_events_block_delete on consent_events;
create trigger consent_events_block_delete
  before delete on consent_events
  for each row execute function prevent_consent_event_mutation();

revoke update, delete on consent_events from anon, authenticated;
