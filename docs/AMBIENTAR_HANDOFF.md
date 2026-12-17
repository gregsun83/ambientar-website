# Ambientar handoff (read first on resume), 2026-12-17
Code for the studio, four-channel publishing, delivery checks, calendar, inquiries and tutorial is committed and deployed to main.
## Activation (needs Greg)
1. Supabase "Client Dashboards": run db/migrations/0004_ambientar_studio.sql (0003 not required).
2. Ryzen: `node worker/setup.mjs`, run the printed SQL line, then `powershell -ExecutionPolicy Bypass -File worker\start.ps1`.
3. Optional autostart at logon (not created).
4. Cecilia: reconnect Buffer with posts:read; add TikTok in Buffer.
5. One real scheduled test post with Cecilia, then "Comprobar estado" and cancel/verify. Fix any GraphQL name mismatch found.
## Then
Verify campaign generation, 1:1 and 16:9 video, live phone test. See COMPLETION and ACCEPTANCE for gaps.
Checks: NEXT_DIST_DIR=.next-build npx next build; node scripts/verify-{studio,adoption,regressions,postgres}.mjs

Live check 2026-12-17: ba05252 is the Ready production deployment; /dashboard/estudio 307 (sign-in), /api/inquiry ready:false (form hidden until 0004), worker API answers studio_not_installed.
