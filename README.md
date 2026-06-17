# Aggregator & Admin Application (SPEC 03)

A single Next.js (App Router) + Supabase Postgres app that:

1. **Ingests opt-ins** from brand forms via a token-authenticated API, storing each with
   full, immutable consent proof.
2. Provides an **internal admin UI** — nickname/password auth, super-admin user & token
   management, a filtered/sorted subscriber table, streaming CSV export, and an
   **update-only** status tool for carrier feedback / opt-out lists.

Built to deploy on **Vercel** against **one Supabase project**.

---

## Stack

- Next.js (App Router) + TypeScript, deployable on Vercel.
- Supabase Postgres. Server-only access via the **service-role** key behind an auth/role
  fence; RLS enabled (the service role bypasses it, anon/authenticated read nothing).
- Zod validation at every API boundary (`src/lib/validation`).
- argon2id passwords (`hash-wasm`, pure WASM — no native build step).
- Signed httpOnly session cookie (`jose`).
- E.164 canonical phone (`src/lib/phone.ts`).

---

## 1. Configure environment

Copy `.env.example` → `.env.local` and fill in:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** service-role key (server only, bypasses RLS) |
| `SESSION_SECRET` | Long random string signing the session JWT (`openssl rand -base64 48`) |
| `ADMIN_BOOTSTRAP_SECRET` | One-time secret to create the first super-admin |

## 2. Apply database migrations

Append-only, idempotent SQL in `supabase/migrations/`. Run them in order against your
Supabase project — either with the Supabase CLI:

```bash
supabase db push
```

…or by pasting each file (`0001_init.sql`, `0002_immutability.sql`, `0003_rpcs.sql`) into
the Supabase SQL editor in order.

## 3. Run locally

```bash
npm install
npm run dev
```

## 4. Bootstrap the first super-admin

Because super-admins create all other users, seed the first one once (works only while
zero users exist):

```bash
curl -X POST http://localhost:3000/api/admin/bootstrap \
  -H "x-bootstrap-secret: $ADMIN_BOOTSTRAP_SECRET" \
  -H "content-type: application/json" \
  -d '{"nickname":"owner"}'
```

The response returns the generated password **once**. Log in at `/login`, then rotate or
remove `ADMIN_BOOTSTRAP_SECRET`.

### Alternative: create the super-admin via SQL (no HTTP)

If the HTTP bootstrap is inconvenient (e.g. the deployment's Supabase env isn't wired up
yet), create the admin directly in the Supabase SQL editor. A helper computes the argon2id
hash locally and prints a ready `INSERT`:

```bash
node scripts/make-admin.mjs owner            # generates a password, or
node scripts/make-admin.mjs owner 'my-pass'  # use your own
```

Paste the printed SQL into the SQL editor **of the same Supabase project your app points
at**, run it, then log in at `/login` with the nickname + password shown. (The app still
needs `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` set correctly for that same
project, or login can't read the row.)

## 5. Per-brand setup

1. **Brands** tab → add each brand.
2. **Tokens** tab → generate a token for the brand. The plaintext (`tok_live_…`) is shown
   once — paste it into that brand form's `AGGREGATOR_API_TOKEN` env (SPEC 01).

## 6. Deploy to Vercel

Import the repo in Vercel (framework auto-detected as Next.js). Add the four env vars from
step 1 to the Vercel project. Apply the migrations to the same Supabase project. Deploy.

---

## Ingest API

`POST /v1/subscriptions` — `Authorization: Bearer <brand token>`

```jsonc
{
  "phone_e164": "+15551234567",
  "first_name": "Jane",
  "last_name": "Doe",
  "country": "US",
  "consent_terms": true,
  "consent_marketing": true,           // required; 422 if not true
  "consent_text_version": "v1",
  "consent_text_snapshot": "By submitting you agree…",
  "form_url": "https://brand.example/optin"
}
```

- Brand is **derived from the token** (a mismatched `brand_slug` in the body is logged, not
  trusted). IP + timestamp captured server-side.
- Send an `Idempotency-Key` header to make retries safe (replays the prior result, no
  duplicate event).
- `200`: `{ success, subscriber_id, status, duplicate, re_optin }`
- Errors: `401` bad/inactive token · `422` validation / missing marketing consent · `429`
  rate limit · `500`.

---

## Admin API surface

```
POST /api/admin/auth/login | logout            session
GET  /api/admin/auth/me
POST /api/admin/bootstrap                       one-time first super-admin
GET/POST        /api/admin/users                super-admin
PATCH           /api/admin/users/[id]           disable/enable, reset password
GET/POST        /api/admin/brands               list (any) / create (super-admin)
GET/POST        /api/admin/tokens               super-admin
PATCH/DELETE    /api/admin/tokens/[id]          revoke / reactivate
GET  /api/admin/subscribers                     filters, sort, pagination
GET  /api/admin/subscribers/export              streamed CSV (same filters)
POST /api/admin/status-update/preview           dry-run
POST /api/admin/status-update/commit            update-only apply
```

---

## Compliance notes

- `consent_events` is the legal audit record: **append-only**, enforced by a DB trigger
  that blocks UPDATE/DELETE for every role (corrections are new inserts). Retain ≥ 6 years.
- Passwords and tokens are hashed at rest; plaintext is shown exactly once.
- The status-update tool is **update-only** — it flips existing numbers and reports
  unknown numbers as excluded; it never inserts new numbers.
