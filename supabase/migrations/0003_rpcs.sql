-- ============================================================================
-- SPEC 03 §3 / §7 — transactional RPCs. Each runs as ONE atomic transaction so
-- a subscriber row, its immutable consent_events proof, and last_consent_event_id
-- can never drift apart. Called only server-side via the service role.
-- ============================================================================

-- ── §3 Ingest: upsert subscriber + append immutable opt-in proof ──────────────
create or replace function ingest_subscription(
  p_brand_id              uuid,
  p_phone                 text,
  p_first_name            text,
  p_last_name             text,
  p_country               text,
  p_consent_terms         boolean,
  p_consent_marketing     boolean,
  p_consent_text_version  text,
  p_consent_text_snapshot text,
  p_ip                    inet,
  p_user_agent            text,
  p_form_url              text,
  p_idempotency_key       text
) returns jsonb
language plpgsql
as $$
declare
  v_existing consent_events%rowtype;
  v_sub      subscribers%rowtype;
  v_event_id uuid;
  v_duplicate boolean := false;
  v_re_optin  boolean := false;
begin
  -- Idempotency: if this key was already recorded, replay the prior result.
  if p_idempotency_key is not null then
    select * into v_existing from consent_events where idempotency_key = p_idempotency_key limit 1;
    if found then
      select * into v_sub from subscribers where id = v_existing.subscriber_id;
      return jsonb_build_object(
        'subscriber_id', v_existing.subscriber_id,
        'status', v_sub.status,
        'duplicate', true,
        're_optin', false,
        'event_id', v_existing.id,
        'idempotent_replay', true
      );
    end if;
  end if;

  select * into v_sub from subscribers
    where brand_id = p_brand_id and phone_e164 = p_phone
    for update;

  if not found then
    insert into subscribers (brand_id, phone_e164, first_name, last_name, country,
                             status, source, opted_in_at, status_updated_at)
    values (p_brand_id, p_phone, p_first_name, p_last_name, coalesce(nullif(p_country,''),'US'),
            'opted_in', 'web_form', now(), now())
    returning * into v_sub;
  elsif v_sub.status = 'opted_in' then
    -- Duplicate active opt-in: refresh proof, keep status, update names if present.
    v_duplicate := true;
    update subscribers set
      first_name = coalesce(p_first_name, first_name),
      last_name  = coalesce(p_last_name, last_name),
      updated_at = now()
    where id = v_sub.id
    returning * into v_sub;
  else
    -- Was opted_out/pending/cleaned: a fresh affirmative consent IS a new PEWC.
    v_re_optin := (v_sub.status = 'opted_out');
    update subscribers set
      status = 'opted_in',
      source = 'web_form',
      first_name = coalesce(p_first_name, first_name),
      last_name  = coalesce(p_last_name, last_name),
      opted_in_at = now(),
      status_updated_at = now(),
      updated_at = now()
    where id = v_sub.id
    returning * into v_sub;
  end if;

  insert into consent_events (
    subscriber_id, brand_id, phone_e164, event_type,
    consent_terms, consent_marketing, consent_text_version, consent_text_snapshot,
    ip_address, user_agent, form_url, source, recorded_by, idempotency_key
  ) values (
    v_sub.id, p_brand_id, p_phone, 'opt_in',
    p_consent_terms, p_consent_marketing, p_consent_text_version, p_consent_text_snapshot,
    p_ip, p_user_agent, p_form_url, 'web_form', null, p_idempotency_key
  ) returning id into v_event_id;

  update subscribers set last_consent_event_id = v_event_id, updated_at = now() where id = v_sub.id;

  return jsonb_build_object(
    'subscriber_id', v_sub.id,
    'status', v_sub.status,
    'duplicate', v_duplicate,
    're_optin', v_re_optin,
    'event_id', v_event_id,
    'idempotent_replay', false
  );
end;
$$;

-- ── §7.3 Status update — dry-run preview (no writes) ──────────────────────────
-- p_phones must already be normalized + de-duplicated by the caller.
create or replace function status_update_preview(
  p_phones   text[],
  p_brand_id uuid
) returns jsonb
language plpgsql
as $$
declare
  v_total int := coalesce(array_length(p_phones, 1), 0);
  v_matched_phones text[];
  v_matched int;
begin
  select array_agg(distinct phone_e164) into v_matched_phones
  from subscribers
  where phone_e164 = any(p_phones)
    and (p_brand_id is null or brand_id = p_brand_id);

  v_matched := coalesce(array_length(v_matched_phones, 1), 0);

  return jsonb_build_object(
    'total_input', v_total,
    'matched', v_matched,
    'excluded', v_total - v_matched,
    'matched_phones', coalesce(to_jsonb(v_matched_phones), '[]'::jsonb)
  );
end;
$$;

-- ── §7.2 Status update — commit (UPDATE-ONLY: never inserts new numbers) ───────
create or replace function status_update_commit(
  p_performed_by uuid,
  p_target       subscriber_status,
  p_source       consent_source,
  p_brand_id     uuid,
  p_phones       text[],
  p_total_input  int
) returns jsonb
language plpgsql
as $$
declare
  v_batch_id uuid;
  v_event_type consent_event_type;
  v_matched_ids uuid[];
  v_matched_phones text[];
  v_matched int;
begin
  v_event_type := case when p_target = 'opted_out' then 'opt_out'::consent_event_type
                       else 'status_update'::consent_event_type end;

  select array_agg(id), array_agg(phone_e164)
    into v_matched_ids, v_matched_phones
  from subscribers
  where phone_e164 = any(p_phones)
    and (p_brand_id is null or brand_id = p_brand_id);

  v_matched := coalesce(array_length(v_matched_ids, 1), 0);

  if v_matched > 0 then
    -- One immutable proof event per matched subscriber.
    insert into consent_events (subscriber_id, brand_id, phone_e164, event_type, source, recorded_by)
    select s.id, s.brand_id, s.phone_e164, v_event_type, p_source, p_performed_by
    from subscribers s
    where s.id = any(v_matched_ids);

    -- Flip current state + point last_consent_event_id at the freshly inserted event.
    update subscribers s set
      status = p_target,
      source = p_source,
      status_updated_at = now(),
      opted_out_at = case when p_target = 'opted_out' then now() else s.opted_out_at end,
      updated_at = now(),
      last_consent_event_id = ce.id
    from (
      select distinct on (subscriber_id) subscriber_id, id
      from consent_events
      where subscriber_id = any(v_matched_ids)
      order by subscriber_id, occurred_at desc, id desc
    ) ce
    where s.id = ce.subscriber_id;
  end if;

  insert into status_update_batches
    (performed_by, target_status, source, brand_id, total_input, matched, excluded)
  values
    (p_performed_by, p_target, p_source, p_brand_id, p_total_input, v_matched, p_total_input - v_matched)
  returning id into v_batch_id;

  return jsonb_build_object(
    'matched', v_matched,
    'excluded', p_total_input - v_matched,
    'batch_id', v_batch_id,
    'matched_phones', coalesce(to_jsonb(v_matched_phones), '[]'::jsonb)
  );
end;
$$;

-- These functions mutate consent data; only the server (service role) may run them.
revoke execute on function ingest_subscription(uuid,text,text,text,text,boolean,boolean,text,text,inet,text,text,text) from anon, authenticated;
revoke execute on function status_update_preview(text[],uuid) from anon, authenticated;
revoke execute on function status_update_commit(uuid,subscriber_status,consent_source,uuid,text[],int) from anon, authenticated;
