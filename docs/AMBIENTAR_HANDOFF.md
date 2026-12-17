# Ambientar handoff (read first on resume). Written 2026-12-17 when the usage limit was hit.
Request: "COMPLETE MEDIA AUTOMATION AND COMMERCIAL READINESS" (15 sections, listed in AMBIENTAR_COMPLETION.md). Greg: use unlazy; when finished the dashboard should be LIVE (deploy authorized).
Still ask first: paid APIs, credentials, firewall, production DB migrations, real social posts, messages, destructive actions.

## State
- origin/main = dca1a57, Vercel production deployment seen ~12 min old at check time (pushed outside this session). Branch release/cecilia-dashboard also at dca1a57.
- db/migrations/0003_ambientar_media.sql: applied in production? UNKNOWN. Without it photo upload fails live.
- No new application code since dca1a57. This session only added these docs.

## Next actions, in order
1. Check 0003 in Supabase "Client Dashboards"; if missing, ask Greg to approve applying it.
2. Design job queue: new migration (jobs + job media in Supabase), outbound-polling worker on Ryzen that relays to the Bridge queue for the i7. Reuse the atomic claim/lease pattern of E:\THE_TONY_PROJECT\web\studio\media-worker.mjs (code only, never Tony data or credentials).
3. Large video upload needs Supabase Storage signed uploads (Vercel body limit): security-relevant, include in the same approval.
4. Content UI (multi-upload, projects, campaign, reel, carousel), local LLM captions, calendar, Buffer multi-channel + status check, tutorial/guide update, acceptance tests, deploy.

## Facts found (2026-12-17)
Media Automation: E:\PROJECTS\Media_Automation (E:\Media_Automation is a junction), branch feat/media-automation-studio @ b2485b2.
- Bridge F:\Bridge\Media_Automation, schema media-automation.job/1; client src\bridge\jobs.mjs (submit, wait, fetchResult, heartbeat). Submit to handoff\jobs\pending; results finished\i7\<project>\<id>\completion.json.
- i7 heartbeat fresh, idle, 6144 MB VRAM, only 2308 free then; aiService "unreachable". Registry types: ai_image, ai_upscale, ai_video, ai_music, narration. Also used before (param shapes in jobs\done): property_video, carousel, script_plan.
- No Ryzen worker claims Bridge jobs. No autostart for Media Automation.
- Render: ffmpeg 8.1.1; Remotion 4.0.532 in remotion\; AI Studio Pro timeline renderer at 127.0.0.1:8800 (F:\OFFGRID_AI\studio\pro_render.py) handles photos+clips, any ratio. Untested here.
- LLM: F:\OFFGRID_AI\tools\Start-LocalLLM.ps1 -Profile auto -NoBrowser (port 18439), not running. Models are uncensored builds: human review required; Spanish untested.
- Spanish voice es_MX-claude-high (Apache-2.0). Music: only documented licence is F:\OFFGRID_AI\tools\audio_synth.py (procedural). Subtitles: faster-whisper.

Buffer (official docs): API publishes to Instagram, TikTok, YouTube, Facebook and more. Free plan: 3 channels, 10 scheduled per channel, 150 requests/15 min, 600/day.
- Upload direct: POST https://uploads.buffer.com/uploads (tus, assets:write) or /uploads/url. Images 40 MB, video 1 GB.
- Instagram metadata requires type (post|story|reel) and shouldShareToFeed: VERIFY the current schedule route, which sends only type "post". This may make real Instagram posts fail.
- Post query gives status, externalLink, sentAt, error (needs posts:read, a new key scope). deletePost, editPost, publishPostNow and Post.metrics exist.
- Not confirmed in docs: ShareMode enum (shareNow), carousel recipe.

Codex consultation/interview work: not yet located (searched ~/.codex and Documents\Codex briefly; see task output, unreviewed).
