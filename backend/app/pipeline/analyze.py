from __future__ import annotations

from typing import Callable


Progress = Callable[[str, float], None]


def estimate_bpm(audio_path, progress: Progress) -> float:
    progress("bpm", 0.65)
    try:
        import librosa
        import numpy as np
    except ImportError:
        progress("bpm", 0.7)
        return 120.0

    y, sr = librosa.load(str(audio_path), sr=22050, mono=True)
    if y.size == 0:
        return 120.0
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
    # librosa may return ndarray
    if hasattr(tempo, "__len__"):
        tempo = float(np.asarray(tempo).reshape(-1)[0])
    else:
        tempo = float(tempo)
    if not tempo or tempo < 40 or tempo > 220:
        tempo = 120.0
    progress("bpm", 0.72)
    return round(tempo, 2)
