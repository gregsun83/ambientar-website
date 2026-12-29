"""Usage: voz.py <out.wav> <text>. Ambientar's Spanish narrator: Kokoro em_santa at 1.08 speed with Latin American pronunciation, local CPU, no network."""
import os
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

out, text = sys.argv[1], sys.argv[2]
models = os.environ.get("KOKORO_DIR", r"C:\MediaWorker\tts\models\kokoro")
voice = Kokoro(os.path.join(models, "kokoro-v1.0.onnx"), os.path.join(models, "voices-v1.0.bin"))
samples, rate = voice.create(text, voice="em_santa", speed=1.08, lang="es-419")
sf.write(out, samples, rate)
