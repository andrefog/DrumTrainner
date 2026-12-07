from __future__ import annotations

import importlib.util
import shutil


def has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def has_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None


def detect() -> dict[str, bool]:
    return {
        "demucs": has_module("demucs"),
        "yt_dlp": has_module("yt_dlp"),
        "librosa": has_module("librosa"),
        "torch": has_module("torch"),
        "ffmpeg": has_ffmpeg(),
        "fixture": True,
    }


def missing_for_url() -> list[str]:
    """Human-readable tool gaps that block real YouTube processing."""
    caps = detect()
    missing: list[str] = []
    if not caps["yt_dlp"]:
        missing.append("yt-dlp")
    if not caps["ffmpeg"]:
        missing.append("ffmpeg")
    if not caps["demucs"]:
        missing.append("Demucs")
    return missing


def explain_pipeline_error(exc: BaseException) -> str:
    """Map low-level exceptions to short PT-BR-friendly technical reasons (English keys)."""
    text = str(exc)
    lower = text.lower()
    if isinstance(exc, FileNotFoundError) or "winerror 2" in lower or "errno 2" in lower:
        if "ffmpeg" in lower or "winerror 2" in lower or "no such file" in lower:
            return "ffmpeg_missing"
    if "ffmpeg" in lower:
        return "ffmpeg_missing"
    if "yt-dlp" in lower or "youtubedl" in lower or "youtube" in lower:
        return "ytdlp_error"
    if "demucs" in lower:
        return "demucs_missing"
    if "librosa" in lower:
        return "librosa_missing"
    return "pipeline_error"
