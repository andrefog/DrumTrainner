from __future__ import annotations

import importlib.util


def has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def detect() -> dict[str, bool]:
    return {
        "demucs": has_module("demucs"),
        "yt_dlp": has_module("yt_dlp"),
        "librosa": has_module("librosa"),
        "torch": has_module("torch"),
        "fixture": True,
    }
