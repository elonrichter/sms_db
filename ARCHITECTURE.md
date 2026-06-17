# ARCHITECTURE

> **Living document.** It MUST reflect the current state of the system and be updated in the
> same change as any structural change (new route, table, migration, lib module, or
> dependency). The fixed rules that must *not* drift live in [CODING_GUIDELINES.md](CODING_GUIDELINES.md);
> the per-prompt operating procedure lives in [BOTS.md](BOTS.md).
>
> Last verified: build ✅ · lint ✅ · typecheck ✅ · tests ✅ (42)

---

## 1. Purpose

A single Next.js (App Router) + Supabase Postgres app that:

1. **Ingests opt-ins** from ~50 brand forms via a token-authenticated API and stores each
   with full, immutable consent proof.
2. Provides an **internal admin web UI** — nickname/password auth, super-admin user & token
   management, a filtered/sorted subscriber table, streaming CSV export, and an
   **update-only** status tool for carrier-feedback / opt-out lists.

Implements `03-SPEC-aggregator-app.md`. Deploys to **Vercel** against **one Supabase project**.

---

## 2. Stack

| Concern | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript | Vercel-native |
| DB | Supabase Postgres | service-role on server only; RLS enabled |
| Validation | Zod | every API boundary (`src/lib/validation`) |
| Passwords | argon2id via `hash-wasm` | pure WASM, no native build |
| Sessions | signed JWT via `jose` | httpOnly cookie, edge-verifiable |
| Phone | custom E.164 normalizer | `src/lib/phone.ts` |
| Styling | Tailwind CSS v4 | `src/app/globals.css` |
| API docs | OpenAPI 3.0 + Swagger UI | `/api/openapi.json`, `/api-docs` |
| Tests | Vitest | `src/__tests__`, node env |

---

## 3. Layout

```
src/
  app/
    layout.tsx, page.tsx, globals.css      # root shell, "/" → /admin/subscribers
    login/page.tsx                         # nickname/password login
    api-docs/page.tsx                      # Swagger UI (CDN, scoped CSP)
    admin/
      layout.tsx                           # server: getCurrentUser() gate + <AdminNav>
      page.tsx                             # → /admin/subscribers
      subscribers/page.tsx                 # table: filters, sort, paging, export modal
      status-update/page.tsx               # preview → commit tool
      brands|tokens|users/page.tsx         # super-admin management
    v1/subscriptions/route.ts              # INGEST (bearer token) — public path /v1/subscriptions
    api/
      openapi.json/route.ts                # serves the spec
      health/route.ts                      # Supabase connectivity probe
      admin/
        auth/{login,logout,me}/route.ts
        bootstrap/route.ts                 # one-time first super-admin
        users/route.ts, users/[id]/route.ts
        brands/route.ts
        tokens/route.ts, tokens/[id]/route.ts
        subscribers/route.ts, subscribers/export/route.ts
        status-update/{preview,commit}/route.ts
  components/                              # AdminNav, Modal, SecretModal, ui.tsx
  lib/
    supabase/admin.ts                      # service-role client (server only)
    auth/{jwt,session,password,require}.ts # jwt(edge) ↔ session(cookies) ↔ guards
    validation/{ingest,admin}.ts           # Zod schemas
    phone.ts, tokens.ts, csv.ts, rate-limit.ts, audit.ts,
    http.ts, status-update.ts, subscriber-query.ts, openapi.ts, types.ts, utils.ts, api.ts
  middleware.ts                            # gate /admin/* (verify JWT) → /login
supabase/migrations/                       # 0001_init, 0002_immutability, 0003_rpcs
src/__tests__/                             # vitest suites
```

---

## 4. Data model (Postgres)

Enums: `subscriber_status`, `consent_event_type`, `consent_source`, `app_role`.

| Table | Role |
| --- | --- |
| `brands` | brand registry (slug unique) |
| `subscribers` | current state; **status is the only mutable field**; unique `(brand_id, phone_e164)`; CHECK `^\+[1-9]\d{6,14}$` |
| `consent_events` | **immutable, append-only** proof log (the legal record, retain ≥ 6y) |
| `app_users` | admin accounts (nickname + argon2id hash) |
| `api_tokens` | per-brand tokens (sha256 hash + prefix) |
| `status_update_batches` | audit of each status-update commit |
| `audit_log` | admin logins, token/user mgmt, exports |

**Consent is brand-specific:** the same phone can independently opt into multiple brands.

### Invariants enforced in the DB (not just app code)
- `consent_events` UPDATE/DELETE blocked by a trigger for **every** role (`0002`).
- RLS enabled on all tables; anon/authenticated have no policies → read nothing. The
  service role bypasses RLS and is the only DB principal the app uses.
- Atomicity via RPCs (`0003`): `ingest_subscription`, `status_update_preview`,
  `status_update_commit` each run as one transaction, so subscriber state + proof event +
  `last_consent_event_id` never drift.

---

## 5. Key flows

**Ingest** (`POST /v1/subscriptions`): bearer token → sha256 lookup in `api_tokens` →
brand derived from token (client `brand_slug` is advisory) → Zod validate → reject if
`consent_marketing !== true` → re-normalize phone server-side → capture IP/UA/timestamp →
`ingest_subscription` RPC (upsert + immutable event + link) → `Idempotency-Key` replays
prior result.

**Admin auth**: `login` verifies argon2id → signs JWT → httpOnly cookie. `middleware.ts`
verifies the JWT for `/admin/*`; the server `admin/layout.tsx` + every API route re-check
the DB (`is_active`, role) so a disabled account is rejected despite a valid cookie.

**Subscribers + export**: `parseFilters`/`applyFilters` (`subscriber-query.ts`) are shared
by the list, the count, and the export so the three never diverge. Export streams a CSV in
keyset batches (never materializing the full set).

**Status update**: paste/file → `collectNumbers` (normalize + dedupe) → `preview` (dry-run,
no writes) → `commit` (UPDATE-ONLY; matched flip with a proof event, unknown numbers
reported excluded and never inserted) → `status_update_batches` audit row.

---

## 6. API documentation

`src/lib/openapi.ts` is the **single source of truth** for the HTTP surface, served at
`/api/openapi.json` and rendered at `/api-docs`. `openapi.test.ts` fails the build if any
`route.ts` is not documented.

---

## 7. Environment

`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`,
`ADMIN_BOOTSTRAP_SECRET`. See [.env.example](.env.example) and [README.md](README.md).

---

## 8. Change log

- **2026-06-17** — Initial implementation of SPEC 03 (schema, ingest, admin API + UI,
  streaming export, update-only status tool). Added Vitest suite (42 tests), OpenAPI spec +
  Swagger UI, and the governance docs (this file, CODING_GUIDELINES, CLAUDE, BOTS,
  MIGRATIONS).
- **2026-06-17** — Bootstrap endpoint now reports the real failure cause (missing Supabase
  env vs. migrations not applied vs. DB error) instead of a generic 500, since it is
  secret-guarded. Added `supabaseEnvStatus()` + test (44 tests total).
- **2026-06-17** — Added `/api/health` connectivity probe, `scripts/make-admin.mjs` (create
  super-admin via SQL), and migration `0004_grants.sql` granting `service_role` full access
  to public objects (fixes `42501 permission denied` on projects where new tables aren't
  auto-granted to it).
- **2026-06-17** — Moved the ingest route from `/api/v1/subscriptions` to **`/v1/subscriptions`**
  to match SPEC 01 (the form posts to `${AGGREGATOR_API_URL}/v1/subscriptions`). The old path
  404'd, which the form surfaced as a generic 422.
