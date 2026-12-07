from __future__ import annotations

import importlib.util
import os
import shutil
import urllib.error
import urllib.request


def has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def has_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None


def separation_service_url() -> str | None:
    url = (os.environ.get("SEPARATION_SERVICE_URL") or "").strip().rstrip("/")
    return url or None


def separation_service_reachable() -> bool:
    base = separation_service_url()
    if not base:
        return False
    try:
        with urllib.request.urlopen(f"{base}/health", timeout=2.0) as resp:
            return 200 <= resp.status < 300
    except (urllib.error.URLError, TimeoutError, ValueError):
        return False


def can_separate() -> bool:
    """True when real stem separation is possible (local Demucs or live service)."""
    return has_module("demucs") or separation_service_reachable()


def detect() -> dict[str, bool]:
    service = separation_service_reachable()
    return {
        "demucs": has_module("demucs"),
        "yt_dlp": has_module("yt_dlp"),
        "librosa": has_module("librosa"),
        "torch": has_module("torch"),
        "ffmpeg": has_ffmpeg(),
        "fixture": True,
        "separation_service": service,
        # Real YouTube/upload processing needs separation somehow
        "can_separate": has_module("demucs") or service,
    }


def missing_for_url() -> list[str]:
    """Human-readable tool gaps that block real YouTube/upload processing."""
    caps = detect()
    missing: list[str] = []
    if not caps["yt_dlp"]:
        missing.append("yt-dlp")
    if not caps["ffmpeg"]:
        missing.append("ffmpeg")
    if not caps["can_separate"]:
        missing.append("Demucs (local) ou serviço Docker de separação")
    if not caps["librosa"]:
        missing.append("librosa")
    return missing


def install_hint_pt() -> str:
    """PT-BR instructions when Processar URL cannot run real separation."""
    return (
        "Para processar URL/upload de verdade: "
        "(1) instale ffmpeg no PATH; "
        "(2) instale Demucs sem compilar Rust — no Windows use Python 3.11/3.12 + "
        "`uv tool install demucs` ou `pip install -r requirements-demucs.txt` "
        "(veja README); "
        "OU (3) suba o serviço Docker: `docker compose up demucs` e defina "
        "SEPARATION_SERVICE_URL=http://127.0.0.1:8091. "
        "Use o botão «Carregar fixture» só para o demo local — ele não é a música da URL."
    )


def explain_pipeline_error(exc: BaseException) -> str:
    """Map low-level exceptions to short reason keys."""
    text = str(exc)
    lower = text.lower()
    if isinstance(exc, FileNotFoundError) or "winerror 2" in lower or "errno 2" in lower:
        if "ffmpeg" in lower or "winerror 2" in lower or "no such file" in lower:
            return "ffmpeg_missing"
    if "ffmpeg" in lower:
        return "ffmpeg_missing"
    if "yt-dlp" in lower or "youtubedl" in lower or "youtube" in lower:
        return "ytdlp_error"
    if "demucs" in lower or "separation service" in lower:
        return "demucs_missing"
    if "librosa" in lower:
        return "librosa_missing"
    return "pipeline_error"
