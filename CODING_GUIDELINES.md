# CODING GUIDELINES (locked)

> These are **fixed architectural decisions and conventions**. They do not change as work
> proceeds. New features fit *within* this architecture; if a change genuinely requires
> breaking one of these rules, that is a deliberate decision to call out explicitly with the
> user — not something to do silently. The living, detailed picture is in
> [ARCHITECTURE.md](ARCHITECTURE.md); the per-prompt workflow is in [BOTS.md](BOTS.md).

---

## A. Locked architecture

1. **One app, one Supabase project.** Next.js App Router + TypeScript on Vercel; Supabase
   Postgres behind it.
2. **Server-only DB access via the service-role client** ([src/lib/supabase/admin.ts](src/lib/supabase/admin.ts)).
   The service-role key never reaches the browser. There is no anon/browser Supabase client.
3. **RLS stays enabled** on every table; the app relies on the service role bypassing it,
   not on policies. Admin reads go through server routes that enforce auth + role.
4. **`consent_events` is append-only and immutable** — enforced by a DB trigger for every
   role. Corrections are new rows. Never add UPDATE/DELETE paths to it.
5. **Multi-statement consent writes go through SQL RPCs**, never multiple round-trips from
   the route, so they stay atomic.
6. **E.164 with leading `+` is the canonical phone form** (`src/lib/phone.ts`). One
   normalizer for both ingest and the status tool.
7. **Auth is nickname + password (argon2id) only.** No email, no OAuth/Google. Sessions are
   signed JWTs in an httpOnly, Secure, SameSite=Lax cookie.
8. **Secrets (passwords, API tokens) are hashed at rest and shown in plaintext exactly
   once.** Tokens: sha256. Passwords: argon2id.
9. **The status-update tool is UPDATE-ONLY.** It never inserts new numbers.
10. **OpenAPI (`src/lib/openapi.ts`) is the single source of API truth**, served at
    `/api/openapi.json` and rendered at `/api-docs`.

---

## B. Conventions

- **Paths:** import via the `@/*` alias (→ `src/*`).
- **Validation:** every API boundary parses input with a Zod schema in `src/lib/validation/`.
- **Timestamps:** `timestamptz` UTC in the DB; serialize RFC 3339.
- **API responses:** success returns the payload; failures return
  `{ success: false, error: { code, message } }` via `fail()` / `errorResponse()`
  ([src/lib/http.ts](src/lib/http.ts)).
- **Route handlers:** `export const runtime = "nodejs"`; wrap the body in `try/catch` and
  return `errorResponse(e)`.
- **Auth in routes:** call `requireUser()` / `requireSuperAdmin()` from
  [src/lib/auth/require.ts](src/lib/auth/require.ts) first.
- **Server-captured fields** (IP, user-agent, timestamps) are taken from the request, never
  trusted from the client body.
- **Shared filter predicate:** list, count, and export use `subscriber-query.ts` — do not
  re-implement filtering.
- **Migrations:** append-only, idempotent, numbered (`NNNN_name.sql`). Never edit an applied
  migration — add a new one. Record it in [MIGRATIONS.md](MIGRATIONS.md).
- **UI:** client pages call the API via `src/lib/api.ts`; reusable primitives in
  `src/components/ui.tsx`. Fetch-on-mount uses the `.then` pattern (never a synchronous
  `setState` inside `useEffect`, per `react-hooks/set-state-in-effect`).
- **Comments** explain *why*, at the altitude of the surrounding code. Match existing style.

---

## C. Quality gates (must pass before any change is "done")

`npm run verify` = **lint → typecheck → tests**, and for structural changes also
`npm run build`. Zero lint warnings, zero type errors, all tests green. New functionality
ships **with tests** in the same change. See [BOTS.md](BOTS.md) for the full procedure.

---

## D. Definition of done for a change

- [ ] Code follows A + B above.
- [ ] Tests added/updated; `npm run verify` passes (build too if structural).
- [ ] OpenAPI updated if routes changed (guarded by `openapi.test.ts`).
- [ ] DB change → new numbered migration + [MIGRATIONS.md](MIGRATIONS.md) entry.
- [ ] [ARCHITECTURE.md](ARCHITECTURE.md) updated (incl. change-log + verified line).
- [ ] Committed with a clear message.
