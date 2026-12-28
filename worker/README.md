# Ambientar media worker on the dedicated i7

Run this worker only on the i7 production machine. It polls Ambientar over HTTPS, renders locally and uploads results. The website never opens a connection to the PC. Do not run media generation on the Ryzen.

## Setup on the i7

1. Open PowerShell in the Ambientar repository and run `node worker/setup.mjs --i7`. This binds the worker configuration to this computer's hostname. Register the printed SQL hash in Client Dashboards. Keep the token file private.
2. Run `powershell -ExecutionPolicy Bypass -File worker\start.ps1`. Leave the window open.

Requires Node 24, ffmpeg/ffprobe on PATH, and the local Off Grid AI installation. Default location is `F:\OFFGRID_AI`. Set `OFFGRID_DIR` to override. The text worker selects a Qwen GGUF from the models folder. Set `AMBIENTAR_LLM_MODEL` to the exact model path to override. The llama.cpp server defaults to `llama-cuda/llama-server.exe` and CPU layers; set `AMBIENTAR_LLM_GPU_LAYERS` for GPU offload when available. Narration uses Kokoro `ef_dora` with Latin American pronunciation (`worker/voz.py`), run by the Python in `OFFGRID_DIR/post/venv`; the model files are read from `C:\MediaWorker\tts\models\kokoro` (`KOKORO_DIR` overrides).

Photo enhancement uses the existing i7 Bridge queue when available. If unavailable, the worker uses local FFmpeg scaling. The worker reports its hostname in the heartbeat. Multiple website workers can run on the same i7 with separate credentials and queues. Keep client data and credentials separate.

## Maqueta de ecoturismo

A `reel` job with `input.template = "ambientar-aip-v1"` renders the animated site study in `worker/maquetas` (selva or playa, 42 s, 1080 x 1920) instead of using uploaded photos. It uses CPU rendering, `libx264`, the `ass` filter and, for optional narration, the same voice as the other videos. Music (`fondo.m4a`) and Montserrat (OFL) are included. Geometry and cameras are in `model.mjs`, small labels in `titulos.mjs`, default texts in `selva.json` and `playa.json`.

Update the i7 worker before (or together with) the website: an older worker fails these jobs with "El pedido no tiene fotos ni videos".

Local check, with no real Buffer and no publication: `set NEXT_DIST_DIR=.next-build && npx next build`, then `node scripts/verify-maqueta.mjs`.
