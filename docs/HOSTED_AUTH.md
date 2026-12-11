# Hosted sign-in and Postgres path (local, not deployed)

Status: implemented and tested locally. Nothing is created, applied or deployed in any cloud.

## Modes (server env only, never client-selectable)
- `AMBIENTAR_AUTH_MODE=open` (default): no login, local demo only, cookie selects dataset.
- `local`: SQLite membership, one-time link printed in the server console (set `AMBIENTAR_AUTH_DEV_LINKS=on` only in tests). Needs `AMBIENTAR_SESSION_SECRET` in production.
- `supabase`: Supabase magic link (`signInWithOtp`, `shouldCreateUser:false`) + `agency_members`. Needs `AMBIENTAR_DATA=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `INTEGRATION_ENC_KEY`.
- Owner: `ambientar.pty@gmail.com` (override `AMBIENTAR_OWNER_EMAIL`).

## Rules enforced
- Workspace is derived from verified session + membership; the `amb_ws` cookie can only ask for demo; `PUT real` returns 403.
- Pages (`/dashboard/*`), data APIs, publish, inbox and account routes require a session (401 / redirect to `/entrar`). Non-GET needs same-origin Origin.
- OAuth state is signed to the user and agency that started it; callbacks need a session.
- `/api/webhooks/meta` stays signature-authenticated and writes to the real agency without a session.
- `AMBIENTAR_LIVE_SEND` / `AMBIENTAR_LIVE_PUBLISH` stay off.

## Tests
`node scripts/verify-postgres.mjs` (PGlite, migration + RLS, 23 checks), `scripts/verify-auth.mjs` (53 checks against a local-mode server), `scripts/verify-persistence.mjs` (open-mode demo).
Only type-checked, never run against a live project: `lib/auth/supabase.ts`, `lib/dash/pg.ts`, the supabase branches of `/api/auth/request` and `/auth/confirm`.

## Next approval needed (nothing below has been done)
1. Create a Supabase project (free tier check first).
2. Apply `db/postgres-draft/0001_ambientar_core.sql` to it.
3. Provision ambientar.pty@gmail.com as a user and add `agency_members` rows for `ambientar` and `ambientar_demo`; configure Auth redirect URL `<site>/auth/confirm` and the magic-link email template to use `token_hash`.
4. Set env secrets on the host, then deploy.
