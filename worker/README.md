# Ambientar media worker on the dedicated i7

Run this worker only on the i7 production machine. It polls Ambientar over HTTPS, renders locally and uploads results. The website never opens a connection to the PC. Do not run media generation on the Ryzen.

## Setup on the i7

1. Open PowerShell in the Ambientar repository and run `node worker/setup.mjs --i7`. This binds the worker configuration to this computer's hostname. Register the printed SQL hash in Client Dashboards. Keep the token file private.
2. Run `powershell -ExecutionPolicy Bypass -File worker\start.ps1`. Leave the window open.

Requires Node 24, ffmpeg/ffprobe on PATH, and the local Off Grid AI installation. Default location is `F:\OFFGRID_AI`. Set `OFFGRID_DIR` to override. The text worker selects a Qwen GGUF from the models folder. Set `AMBIENTAR_LLM_MODEL` to the exact model path to override. The llama.cpp server defaults to `llama-cuda/llama-server.exe` and CPU layers; set `AMBIENTAR_LLM_GPU_LAYERS` for GPU offload when available. Narration uses the local Piper installation.

Photo enhancement uses the existing i7 Bridge queue when available. If unavailable, the worker uses local FFmpeg scaling. The worker reports its hostname in the heartbeat. Multiple website workers can run on the same i7 with separate credentials and queues. Keep client data and credentials separate.
