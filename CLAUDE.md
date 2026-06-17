# CLAUDE.md

Guidance for Claude Code (and any AI agent) working in this repository.

## Read these first
- **[BOTS.md](BOTS.md)** — the mandatory per-prompt operating procedure (plan → implement →
  test → verify → docs → commit). Follow it on every code-touching prompt.
- **[CODING_GUIDELINES.md](CODING_GUIDELINES.md)** — locked architecture + conventions. Do
  not redesign the architecture; build within it.
- **[ARCHITECTURE.md](ARCHITECTURE.md)** — living design + change log. Keep it current.
- **[MIGRATIONS.md](MIGRATIONS.md)** — migration ledger.
- **[README.md](README.md)** — setup & deploy.

## What this project is
A Next.js (App Router) + Supabase app that ingests brand-form opt-ins via a token API with
immutable consent proof, plus an internal admin UI (nickname/password auth, user/token
management, subscriber table, streaming CSV export, update-only status tool). See
`03-SPEC-aggregator-app.md`.

## Non-negotiables (full list in CODING_GUIDELINES.md §A)
- Service-role Supabase access is **server only**; never expose it to the browser.
- `consent_events` is **append-only / immutable**.
- Status-update tool is **update-only** (never inserts numbers).
- Auth is **nickname + password (argon2id)** only — no email/OAuth.
- Secrets shown **once**; hashed at rest.
- **OpenAPI (`src/lib/openapi.ts`) is the source of API truth** → `/api-docs`.

## Every prompt that changes code MUST end green
Run `npm run verify` (lint → typecheck → tests); add `npm run build` for structural changes.
Add tests for new behavior, update OpenAPI for route changes, add a numbered migration +
MIGRATIONS.md entry for DB changes, update ARCHITECTURE.md, then commit. A `Stop` hook
re-runs verify as a backstop.

## Commands
`npm run dev` · `npm run build` · `npm run verify` · `npm test` · `npm run lint` ·
`npm run typecheck`
