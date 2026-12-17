# Ambientar media worker (runs on the Ryzen; the i7 is used through the existing Bridge queue)
Outbound only: it asks https://ambientarpanama.com for jobs. No port is opened.

One-time setup, after migration 0004 is applied:
1. `node worker/setup.mjs` writes `%USERPROFILE%\.ambientar-worker.json` with a new random token and prints one SQL line (only the token's hash).
2. Run that SQL line in the Supabase SQL editor of the "Client Dashboards" project.
3. `powershell -ExecutionPolicy Bypass -File worker\start.ps1` (leave it running). Test once with `node worker/worker.mjs --once`.

Needs on this computer: ffmpeg, Node 24, F:\OFFGRID_AI (voice, music, llama.cpp model), E:\PROJECTS\Media_Automation (i7 queue).
Speed seen 2026-12-17: 14 s video about 6 s to render; photo enhancement on the i7 about 25 s; four captions about 4 minutes.
