# Cecilia's dashboard: milestone notes and account connections

Branch: `feature/cecilia-dashboard`. Local only. Run: `npm run dev -- -p 3100`, open http://localhost:3100/dashboard (needs `AMBIENTAR_DASHBOARD=on` in `.env.local`; the public site never sets it, so `/dashboard` and `/api/dashboard/*` answer 404 there).

## What was reused from Tony's project (E:\THE_TONY_PROJECT\web)
Copied and adapted into `lib/connect/` (Tony's code is Next 16 + Supabase; Ambientar is Next 14 with no database):
- `oauth.ts` (signed state, PKCE, code exchange, refresh, revoke, scope verification, page choice), `publishers.ts`, `inbound.ts`, `platforms.ts`, `email-oauth.ts` (AES-256-GCM, Gmail send-only flow).
- UI patterns from `SocialAccountsPanel.tsx`, `inbox.tsx`, `crm.tsx`: re-written for Ambientar branding, Spanish labels and localStorage (Tony's components are bound to Supabase and 4 languages).

## Which providers work in Tony's implementation
Honest status from Tony's own docs (`SOCIAL_FOUNDATION.md`): his flows are built and unit-tested against FAKE platform responses; no real account has ever been connected. So "works" means: code paths and safety checks tested offline.
| Provider | Tony | Ambientar |
|---|---|---|
| Facebook Page | OAuth + page choice + text/video publish | OAuth + page choice (kept), photo publish added, Messenger inbound via webhook, send added |
| Instagram | Instagram Login OAuth, Reel publish, comment/DM webhooks | OAuth kept, photo publish added (Reels kept), DM webhook, send added |
| TikTok | OAuth + video publish (private until audit) | OAuth kept; video only, so disabled for image posts |
| YouTube | OAuth + resumable upload (private until audit) | OAuth kept; video only, so disabled for image posts |
| Gmail | Send-only OAuth | Kept; send-only (replies go out, nothing comes in) |
| WhatsApp | Env credentials + read-only check; no OAuth/Embedded Signup | Same: "Conectar" verifies server credentials; webhook parser added |

## Adapted for Ambientar
- Own env/config and storage (file store `.data/`, git-ignored, tokens encrypted; dev key auto-generated; production requires `INTEGRATION_ENC_KEY`).
- Publishing and messaging are separate permission sets: "Conectar" asks only publishing scopes, "Activar mensajes" is a second authorization. Each account shows both capabilities.
- Demo accounts: when a provider is not configured, "Conectar (demostración)" runs a clearly labelled simulated consent screen. Demo accounts never call a platform; publishing to them is simulated.
- Planner: pick destinations per post, approval required (edits withdraw approval), publish route re-checks approval, connection and permission per target.
- Safety switches: `AMBIENTAR_LIVE_PUBLISH=on` and `AMBIENTAR_LIVE_SEND=on` are required for any real post or message. Both are off.

## Verified locally
Type check, lint, production build; walkthrough in Chrome (persists across reload); demo OAuth incl. page choice and messaging upgrade; real OAuth start with fake credentials (correct provider URLs, signed state, cookie), tampered callback rejected; signed webhook accepted, unsigned rejected; 404 gate when dashboard flag is off; tokens stored encrypted.
NOT verified: any real platform call (no credentials exist).

## What remains for each real account
Common: Ambientar needs an owner login on the dashboard (none yet), a persistent database for connections/inbox (file store does not persist on Vercel), a public https domain for redirects/webhooks, and a decision on whether to deploy the dashboard at all. Then set `AMBIENTAR_SITE_URL`, `INTEGRATION_ENC_KEY` (32-byte base64), register `<site>/api/dashboard/accounts/<provider>/callback` in each console.
- Facebook + Instagram (Meta): Meta developer app in Ambientar's business portfolio (`META_APP_ID`, `META_APP_SECRET`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`), Instagram professional account linked, webhook to `<site>/api/webhooks/meta` with `META_VERIFY_TOKEN`; app review for publish and messaging permissions, then `SOCIAL_REVIEW_APPROVED=facebook,instagram`. Posts need a public https image URL.
- WhatsApp: WhatsApp Business Platform number via Meta (`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`), webhook subscription, approved templates outside 24 h.
- Gmail: Google Cloud OAuth client (`EMAIL_OAUTH_CLIENT_ID/SECRET`), optional `AMBIENTAR_GMAIL_ADDRESS`. Send-only.
- TikTok (`TIKTOK_CLIENT_KEY/SECRET`) and YouTube (`YOUTUBE_OAUTH_CLIENT_ID/SECRET`): developer apps plus audit; they need video content, which the planner does not produce yet.
