# Completion matrix (2026-12-17). "Local" = verified on this computer; live behaviour needs the activation steps in AMBIENTAR_HANDOFF.md.
| Requirement | Status |
|---|---|
| Auth, owner approval, persistence, CRM, agenda | WORKING AND VERIFIED local; live sign-in not exercised |
| Website inquiry form to CRM | VERIFIED local; hidden live until migration 0004 |
| Dashboard to local worker and back (queue, progress, retry, lease, duplicates) | VERIFIED local with real worker; live needs 0004 + worker token |
| i7 GPU | VERIFIED: one real ai_upscale job per test run, via the Bridge |
| Vertical video, carousel, before/after, subtitles, narration, music, cover, 9:16 | VERIFIED local (ffprobe + frames). 4:5 carousel verified; 1:1 and 16:9 implemented, not run |
| Captions ES/EN per platform | VERIFIED local with the local model (about 4 min for four) |
| Campaign calendar ideas, scripts | IMPLEMENTED BUT UNVERIFIED (same code path as captions) |
| Buffer: Instagram feed setting, carousel, reel, story, Facebook, TikTok, YouTube | SIMULATED ONLY (mocked) / never run against real Buffer |
| Delivery check, link, metrics, cancel | SIMULATED ONLY; GraphQL input names taken partly from docs, needs real verification |
| Reschedule | Cancel then schedule again |
| Edit media inside a generated piece (trim, reorder after render) | MISSING: re-request with other files/order |
| Licensed stock music | MISSING: only the procedural original track |
| Arbitrary animated templates beyond zoom/fade | MISSING |
| Analytics reach/impressions | Only what Buffer returns per post; otherwise not shown |
| Campaign attribution | Basic: ?c= on the website link is saved with the inquiry |
| Brand fonts in videos | NOT USED: repo fonts are "Fontspring DEMO" (also used on the public site: licence them) |
| Tutorial, practice, HTML guide, PDF, WhatsApp text | Updated; screenshots are local with mocked Buffer |
| Codex consultation/interview work | NOT FOUND |
| Cecilia's Buffer/Instagram/TikTok | EXTERNAL AUTHORIZATION REQUIRED |
