# BOTS — automated operating procedure

This file defines how an AI/automation agent (Claude Code or any contributor bot) must work
in this repo. [CLAUDE.md](CLAUDE.md) points here; the rules below are mandatory and run on
**every** prompt that changes code. The fixed architecture is in
[CODING_GUIDELINES.md](CODING_GUIDELINES.md); the living design in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## The per-prompt loop

Run this for any prompt that touches code, schema, or config:

1. **Plan** within the locked architecture (CODING_GUIDELINES §A). Do not redesign it.
2. **Implement** the change.
3. **Tests:** add/update tests for the new or changed behavior. New functionality is not
   "done" without tests. Pure logic → unit tests in `src/__tests__`.
4. **OpenAPI:** if any route changed, update `src/lib/openapi.ts`. (`openapi.test.ts` fails
   otherwise.)
5. **Migrations:** if the DB changed, add a new numbered, idempotent migration under
   `supabase/migrations/` and record it in [MIGRATIONS.md](MIGRATIONS.md). Never edit an
   applied migration.
6. **Auto-check:** run `npm run verify` (lint → typecheck → tests). For structural changes
   (routes/pages/config/deps) also run `npm run build`. Fix until green — do not finish red.
7. **Docs:** update [ARCHITECTURE.md](ARCHITECTURE.md) (layout/flows + the change-log entry +
   the "Last verified" line).
8. **Commit:** one focused commit with a clear message describing what and why.

A `Stop` hook (configured in `.claude/settings.json` → `scripts/verify-hook.sh`) re-runs
`npm run verify` when the agent finishes and pushes back failures, as a backstop to step 6.

---

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | run the app locally |
| `npm run build` | production build (also full typecheck) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest once |
| `npm run test:watch` | Vitest watch |
| `npm run verify` | lint → typecheck → tests (the gate) |

---

## Database & migrations

- Migrations are append-only and **idempotent** (guards: `create … if not exists`, enum DO
  blocks, `create or replace function`). They can be re-run safely.
- Apply with `supabase db push` or by pasting each file into the Supabase SQL editor **in
  numeric order**.
- Every migration has a row in [MIGRATIONS.md](MIGRATIONS.md): number, purpose, applied?
- The legal log `consent_events` is immutable at the DB level — schema changes must preserve
  that (no UPDATE/DELETE grants/paths).

---

## Running the app (verification of behavior)

When a change affects runtime behavior, verify beyond unit tests:

1. `npm run build` must succeed.
2. `npm run dev`, then exercise the affected route/page (or `curl` the API). The ingest API
   and admin APIs need the Supabase env vars set; without a DB you can still confirm 401/422
   paths and that pages render.
3. Note any manual verification in the commit / ARCHITECTURE change-log.

---

## API documentation (Swagger)

- Spec: `src/lib/openapi.ts` → served at `/api/openapi.json`.
- Human UI: `/api-docs` (Swagger UI). Keep both working; document **every** route, request,
  and response there as it is added.

---

## Commit conventions

- Imperative subject, short body explaining *why* when non-obvious.
- One logical change per commit. Keep `npm run verify` green at every commit.
