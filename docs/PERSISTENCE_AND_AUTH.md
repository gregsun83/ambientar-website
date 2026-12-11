# Persistence and owner sign-in (milestone notes)

## Where data lives now
| Data | Before (dfe46fa) | Now |
|---|---|---|
| Leads, activity, appointments, conversations, messages, posts, approvals, publish results, portfolio, seen-inbound keys | Browser localStorage (`ambientar.dashboard.v1`), per browser | SQLite `.data/ambientar.db`, tables in `lib/dash/db.ts`, server is authoritative |
| Account connections (encrypted tokens) | `.data/connections.json` | SQLite table `account_connections` (provider + workspace) |
| Inbound message queue | `.data/connections.json` | Removed: webhooks and the demo simulator write straight into the workspace |
| Encryption key (dev) | `.data/dev.key` | unchanged (git-ignored) |
| Workspace choice | n/a | cookie `amb_ws` (demo or real) |

Old browser-only demo data is not migrated (it was demo data); the demo workspace is seeded server-side. `.data/` is git-ignored.

## Demo vs real
Every row carries `workspace`. `demo` holds the fictional walkthrough, `real` starts empty and never receives demo data. Demo accounts exist only in demo, real connections only in real, real webhooks write only to real, "Restablecer demo" is refused outside demo.
**Limitation:** there is no login, so the workspace cookie is a selector, not an authorization. Any session that can reach the server can switch to either dataset. This is isolation of datasets, not of users.

## Postgres draft
`db/postgres-draft/0001_ambientar_core.sql` mirrors the schema with `agency_id`, RLS and an `ambientar_demo` agency. NOT applied anywhere.

## PROPOSED owner sign-in (nothing below is implemented; needs Greg's decision)
Reuse Tony's production pattern (Supabase Auth + `agency_members` + RLS) and his local passcode session for development.
- **Local/preview:** a single owner passcode in server env (`AMBIENTAR_OWNER_PASSCODE`), signed httpOnly session cookie (HMAC, 12 h), same as Tony's `tp_demo_session`. `/dashboard/login` page.
- **Hosted:** Supabase email magic link for Cecilia's address, provisioned with a script (Tony's `provision-staff.mjs`), membership in agency `ambientar`; RLS enforces access. Needs a Supabase project (free tier first), which Greg must approve.
- **Protected pages:** `/dashboard`, `/dashboard/bandeja`, `/dashboard/clientes`, `/dashboard/social`, `/dashboard/cuentas`, `/dashboard/cuentas/demo/*`. Redirect to `/dashboard/login` when no session.
- **Protected API:** `/api/dashboard/*` (state, accounts and all subroutes, inbox, publish) return 401 without a session.
- **Stays public/signed differently:** `/api/webhooks/meta` (HMAC signature, not a session); OAuth callbacks need the session plus the signed state.
- **Workspace rule after login:** the session decides the workspace (owner -> real; demo only via an explicit toggle), instead of a free cookie.
- **Sign-in for Cecilia:** open the dashboard URL, enter the passcode (local) or request a magic link to her email (hosted).
Approvals needed before building: passcode vs Supabase, Supabase project creation, any migration against a hosted database, production deployment.
