# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = [
#   "faster-whisper>=1.1.1",
#   "kokoro-onnx>=0.4.9",
#   "fastapi>=0.115",
#   "uvicorn>=0.32",
#   "python-multipart>=0.0.18",
#   "nvidia-cublas-cu12>=12.4,<13; sys_platform == 'win32' or sys_platform == 'linux'",
#   "nvidia-cudnn-cu12>=9.1,<10; sys_platform == 'win32' or sys_platform == 'linux'",
# ]
# ///
"""
Voz local do Jasmim, no formato da API da OpenAI:

- Ouvidos: Whisper (faster-whisper) em /v1/audio/transcriptions. GPU NVIDIA em int8_float16 (~1,5 GB
  de VRAM com o large-v3-turbo), ou CPU.
- Voz: Kokoro-82M (kokoro-onnx) em /v1/audio/speech, na CPU, para deixar a GPU livre para o Ollama.

    uv run resources/voice-server.py                  # Whisper (GPU se houver)
    uv run resources/voice-server.py --tts            # Whisper + Kokoro
    uv run resources/voice-server.py --tts --no-stt   # só o Kokoro
    uv run resources/voice-server.py --cpu --model small --port 8765

--model aceita os nomes do faster-whisper (small, large-v3…) ou um repositório do Hugging Face
convertido para CTranslate2 (ex.: dropbox-dash/faster-whisper-large-v3-turbo).
O primeiro uso baixa o Python, as bibliotecas (~1,5 GB com as do CUDA), o Whisper (~1,6 GB) e o
Kokoro (~340 MB).
"""

import argparse
import glob
import io
import os
import site
import sys
import threading
import time
import urllib.request
import wave
from pathlib import Path

GPU_MODEL = "dropbox-dash/faster-whisper-large-v3-turbo"
KOKORO_FILES = {
    "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
    "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
}
# Vozes em português do Kokoro v1.0 (p = português; f/m = feminina/masculina).
KOKORO_PT = ["pf_dora", "pm_alex", "pm_santa"]


def log(msg: str) -> None:
    print(f"[voz] {msg}", flush=True)


def add_cuda_dlls() -> None:
    """As DLLs do CUDA vêm nos pacotes nvidia-* do pip; o Windows só as acha se estiverem no PATH."""
    roots = site.getsitepackages() + [site.getusersitepackages()]
    for root in roots:
        for d in glob.glob(os.path.join(root, "nvidia", "*", "bin")) + glob.glob(os.path.join(root, "nvidia", "*", "lib")):
            os.environ["PATH"] = d + os.pathsep + os.environ.get("PATH", "")
            if hasattr(os, "add_dll_directory"):
                try:
                    os.add_dll_directory(d)
                except OSError:
                    pass


def decode(data: bytes):
    """
    webm/opus (barra), m4a (iPhone), mp3, wav → 16 kHz mono float32. Feito aqui porque o decode do
    faster-whisper usa um parâmetro que o PyAV 16 removeu.
    """
    import av
    import numpy as np

    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    chunks = []
    with av.open(io.BytesIO(data), mode="r") as container:
        for frame in container.decode(audio=0):
            chunks += [f.to_ndarray() for f in resampler.resample(frame)]
        chunks += [f.to_ndarray() for f in resampler.resample(None)]
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks, axis=1).reshape(-1).astype(np.float32) / 32768.0


def load_whisper(args):
    add_cuda_dlls()
    from faster_whisper import WhisperModel  # depois do PATH, para achar as DLLs

    if not args.cpu:
        try:
            # O mesmo Whisper large-v3-turbo que a Groq usa, convertido para o faster-whisper.
            # int8_float16: pesos em int8, contas em fp16. Metade da VRAM, quase a mesma precisão.
            name = args.model or GPU_MODEL
            log(f"carregando {name} na GPU…")
            model = WhisperModel(name, device="cuda", compute_type="int8_float16")
            import numpy as np

            # Aquece os kernels do CUDA: a primeira fala de verdade já sai rápida.
            list(model.transcribe(np.zeros(16000, dtype=np.float32), language="pt")[0])
            return model, name, "cuda"
        except Exception as e:  # sem GPU, driver velho, DLL faltando
            log(f"GPU indisponível ({e}); usando CPU")
    name = args.model or "small"
    log(f"carregando {name} na CPU…")
    model = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=max(2, (os.cpu_count() or 4) - 2))
    return model, name, "cpu"


def kokoro_dir() -> Path:
    base = os.environ.get("LOCALAPPDATA") or os.path.join(Path.home(), ".cache")
    d = Path(base) / "jasmim" / "kokoro"
    d.mkdir(parents=True, exist_ok=True)
    return d


def load_kokoro():
    from kokoro_onnx import Kokoro

    d = kokoro_dir()
    for fname, url in KOKORO_FILES.items():
        dest = d / fname
        if dest.exists() and dest.stat().st_size > 0:
            continue
        log(f"baixando {fname}…")
        tmp = dest.with_suffix(dest.suffix + ".part")
        urllib.request.urlretrieve(url, tmp)
        tmp.replace(dest)
    log("carregando Kokoro na CPU…")
    k = Kokoro(str(d / "kokoro-v1.0.onnx"), str(d / "voices-v1.0.bin"))
    k.create("Oi.", voice=KOKORO_PT[0], speed=1.0, lang="pt-br")  # aquece
    return k


def to_wav(samples, rate: int) -> bytes:
    import numpy as np

    pcm = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


def main() -> None:
    p = argparse.ArgumentParser(description="Voz local do Jasmim (Whisper + Kokoro)")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--model", default="", help="Whisper: nome ou repositório do Hugging Face (padrão: large-v3-turbo na GPU, small na CPU)")
    p.add_argument("--cpu", action="store_true", help="Whisper: não tenta a GPU")
    p.add_argument("--no-stt", action="store_true", help="não carrega o Whisper")
    p.add_argument("--tts", action="store_true", help="carrega o Kokoro (voz)")
    args = p.parse_args()

    whisper, name, device = (None, "", "")
    if not args.no_stt:
        whisper, name, device = load_whisper(args)
        log(f"modelo {name} pronto ({device})")
    kokoro = None
    if args.tts:
        try:
            kokoro = load_kokoro()
            log("Kokoro pronto (CPU)")
        except Exception as e:
            log(f"Kokoro indisponível: {e}")

    from contextlib import asynccontextmanager

    from fastapi import Body, FastAPI, File, Form, UploadFile
    from fastapi.responses import JSONResponse, PlainTextResponse, Response
    import uvicorn

    # Só avisa depois que a porta abriu: o Jasmim considera o servidor pronto ao ler esta linha.
    @asynccontextmanager
    async def lifespan(_app):
        log(f"ouvindo em http://{args.host}:{args.port}/v1")
        yield

    app = FastAPI(title="Jasmim Voz", lifespan=lifespan)
    stt_lock = threading.Lock()  # um modelo só: uma transcrição por vez
    tts_lock = threading.Lock()

    @app.get("/health")
    def health():
        return {"ok": True, "model": name, "device": device, "tts": kokoro is not None}

    @app.get("/v1/models")
    def models():
        data = [{"id": name, "object": "model", "owned_by": "local"}] if whisper else []
        if kokoro:
            data.append({"id": "kokoro", "object": "model", "owned_by": "local"})
        return {"object": "list", "data": data}

    @app.post("/v1/audio/transcriptions")
    def transcriptions(
        file: UploadFile = File(...),
        model_: str = Form("", alias="model"),  # ignorado: usa o modelo carregado
        language: str = Form("pt"),
        prompt: str = Form(""),
        response_format: str = Form("json"),
        temperature: float = Form(0.0),
    ):
        if whisper is None:
            return JSONResponse({"error": {"message": "Whisper desligado neste servidor"}}, status_code=503)
        data = file.file.read()
        if not data:
            return JSONResponse({"error": {"message": "áudio vazio"}}, status_code=400)
        t0 = time.perf_counter()
        try:
            audio = decode(data)
        except Exception as e:
            return JSONResponse({"error": {"message": f"não consegui ler o áudio: {e}"}}, status_code=400)
        if audio.size < 1600:  # menos de 0,1 s
            return {"text": "", "language": language, "duration": audio.size / 16000}
        with stt_lock:
            segments, info = whisper.transcribe(
                audio,
                language=(language or None),
                initial_prompt=(prompt or None),
                temperature=temperature or 0.0,
                beam_size=5,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 500},
                condition_on_previous_text=False,
            )
            text = " ".join(s.text.strip() for s in segments).strip()
        log(f"ouviu {info.duration:.1f}s em {time.perf_counter() - t0:.2f}s: {text[:80]!r}")
        if response_format == "text":
            return PlainTextResponse(text)
        return {"text": text, "language": info.language, "duration": info.duration}

    @app.post("/v1/audio/speech")
    def speech(body: dict = Body(...)):
        if kokoro is None:
            return JSONResponse({"error": {"message": "Kokoro desligado neste servidor"}}, status_code=503)
        text = str(body.get("input", "")).strip()[:2000]
        if not text:
            return JSONResponse({"error": {"message": "texto vazio"}}, status_code=400)
        voice = str(body.get("voice") or KOKORO_PT[0])
        speed = min(2.0, max(0.5, float(body.get("speed") or 1.0)))
        lang = "pt-br" if voice[:1] == "p" else "en-us"
        t0 = time.perf_counter()
        with tts_lock:
            samples, rate = kokoro.create(text, voice=voice, speed=speed, lang=lang)
        log(f"falou {len(samples) / rate:.1f}s em {time.perf_counter() - t0:.2f}s")
        return Response(to_wav(samples, rate), media_type="audio/wav")

    uvicorn.run(app, host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    sys.exit(main())
