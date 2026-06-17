-- ============================================================================
-- SPEC 03 §2 — core schema: enums, tables, indexes, RLS.
-- Append-only / idempotent: safe to run repeatedly.
-- ============================================================================

-- ── 2.1 Enums ───────────────────────────────────────────────────────────────
do $$ begin
  if not exists (select 1 from pg_type where typname = 'subscriber_status') then
    create type subscriber_status as enum ('opted_in','opted_out','pending','cleaned');
  end if;
  if not exists (select 1 from pg_type where typname = 'consent_event_type') then
    create type consent_event_type as enum ('opt_in','opt_out','double_opt_in','status_update');
  end if;
  if not exists (select 1 from pg_type where typname = 'consent_source') then
    create type consent_source as enum ('web_form','manual_update','feedback_import','double_opt_in');
  end if;
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type app_role as enum ('super_admin','user');
  end if;
end $$;

-- ── 2.5 app_users (created first: referenced by other tables) ─────────────────
create table if not exists app_users (
  id            uuid primary key default gen_random_uuid(),
  nickname      text unique not null,
  password_hash text not null,                       -- argon2id (PHC encoded)
  role          app_role not null default 'user',
  is_active     boolean not null default true,
  created_by    uuid references app_users(id),
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

-- ── 2.2 brands ───────────────────────────────────────────────────────────────
create table if not exists brands (
  id           uuid primary key default gen_random_uuid(),
  slug         text unique not null,
  name         text not null,
  domain       text,
  subdomain    text,
  vertical     text,
  compliance_notes text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- ── 2.3 subscribers (current state; status is the only mutable field) ─────────
create table if not exists subscribers (
  id                uuid primary key default gen_random_uuid(),
  brand_id          uuid not null references brands(id),
  phone_e164        text not null,
  first_name        text,
  last_name         text,
  country           text not null default 'US',
  status            subscriber_status not null default 'opted_in',
  source            consent_source not null default 'web_form',
  opted_in_at       timestamptz,
  opted_out_at      timestamptz,
  status_updated_at timestamptz not null default now(),
  last_consent_event_id uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint subscribers_brand_phone_uniq unique (brand_id, phone_e164),
  constraint subscribers_phone_e164_chk check (phone_e164 ~ '^\+[1-9]\d{6,14}$')
);
create index if not exists subscribers_brand_status_idx on subscribers (brand_id, status);
create index if not exists subscribers_status_updated_idx on subscribers (status_updated_at desc);
create index if not exists subscribers_phone_idx on subscribers (phone_e164);
create index if not exists subscribers_created_idx on subscribers (created_at desc);

-- ── 2.4 consent_events (immutable, append-only proof log) ─────────────────────
create table if not exists consent_events (
  id                   uuid primary key default gen_random_uuid(),
  subscriber_id        uuid not null references subscribers(id),
  brand_id             uuid not null references brands(id),
  phone_e164           text not null,
  event_type           consent_event_type not null,
  consent_terms        boolean,
  consent_marketing    boolean,
  consent_text_version text,
  consent_text_snapshot text,
  ip_address           inet,
  user_agent           text,
  form_url             text,
  occurred_at          timestamptz not null default now(),
  source               consent_source not null,
  recorded_by          uuid references app_users(id),  -- null for self-service
  idempotency_key      text,
  metadata             jsonb not null default '{}'
);
create index if not exists consent_events_sub_time_idx on consent_events (subscriber_id, occurred_at desc);
create index if not exists consent_events_brand_type_idx on consent_events (brand_id, event_type);
create unique index if not exists consent_events_idem_uniq on consent_events (idempotency_key) where idempotency_key is not null;

-- ── 2.6 api_tokens (per-brand form tokens, hashed) ────────────────────────────
create table if not exists api_tokens (
  id          uuid primary key default gen_random_uuid(),
  brand_id    uuid not null references brands(id),
  label       text,
  token_hash  text not null,            -- sha256 of plaintext (hex)
  token_prefix text not null,           -- leading chars for display
  is_active   boolean not null default true,
  created_by  uuid references app_users(id),
  created_at  timestamptz not null default now(),
  last_used_at timestamptz
);
create unique index if not exists api_tokens_hash_uniq on api_tokens (token_hash);
create index if not exists api_tokens_brand_idx on api_tokens (brand_id);

-- ── 2.7 status_update_batches (audit for the update tool) ─────────────────────
create table if not exists status_update_batches (
  id            uuid primary key default gen_random_uuid(),
  performed_by  uuid not null references app_users(id),
  target_status subscriber_status not null,
  source        consent_source not null,
  brand_id      uuid references brands(id),
  total_input   int not null,
  matched       int not null,
  excluded      int not null,
  created_at    timestamptz not null default now()
);

-- ── audit_log (§8 — admin logins, token/user mgmt, exports) ───────────────────
create table if not exists audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references app_users(id),
  action      text not null,
  target_type text,
  target_id   text,
  details     jsonb not null default '{}',
  ip_address  inet,
  created_at  timestamptz not null default now()
);
create index if not exists audit_log_created_idx on audit_log (created_at desc);

-- ── RLS — lock every table to the service-role server (anon/authenticated get
--    no policies, so they read nothing; the service role bypasses RLS). ─────────
alter table app_users            enable row level security;
alter table brands               enable row level security;
alter table subscribers          enable row level security;
alter table consent_events       enable row level security;
alter table api_tokens           enable row level security;
alter table status_update_batches enable row level security;
alter table audit_log            enable row level security;
