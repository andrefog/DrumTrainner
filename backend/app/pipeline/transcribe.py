from __future__ import annotations

from pathlib import Path
from typing import Any, Callable

from ..config import STORAGE_URL_PREFIX


Progress = Callable[[str, float], None]

# Canonical piece IDs used by the trainer (see MIDI mapping skill).
PIECES = (
    "kick",
    "snare",
    "hihat_closed",
    "hihat_open",
    "tom_high",
    "ride",
    "tom_mid",
    "crash",
    "tom_floor",
)


def _quantize_beat(t_sec: float, bpm: float, beats_per_bar: int = 4) -> tuple[int, float]:
    beat_dur = 60.0 / bpm
    total_beats = t_sec / beat_dur
    bar = int(total_beats // beats_per_bar)
    t = total_beats - bar * beats_per_bar
    # Quantize to 16th notes
    sixteenth = 0.25
    t_q = round(t / sixteenth) * sixteenth
    if t_q >= beats_per_bar:
        bar += 1
        t_q = 0.0
    return bar, float(t_q)


def _classify_onset(y_slice, sr: int) -> str:
    """Heuristic piece guess from a short onset window (Phase 2 — not Phase 3 clustering)."""
    import numpy as np

    if y_slice.size < 8:
        return "snare"
    # Spectral centroid + low energy ratio
    freqs = np.fft.rfftfreq(y_slice.size, d=1.0 / sr)
    spec = np.abs(np.fft.rfft(y_slice))
    if spec.sum() <= 0:
        return "snare"
    centroid = float((freqs * spec).sum() / spec.sum())
    low = float(spec[freqs < 120].sum() / spec.sum())
    high = float(spec[freqs > 5000].sum() / spec.sum())
    if low > 0.45:
        return "kick"
    if high > 0.35 and centroid > 4000:
        return "hihat_closed"
    if centroid > 2500:
        return "ride"
    if centroid < 800:
        return "tom_floor"
    if centroid < 1400:
        return "tom_mid"
    return "snare"


def transcribe_drums(
    drums_wav: Path,
    bpm: float,
    job_id: str,
    title: str,
    progress: Progress,
    backing_name: str = "drumless.mp3",
) -> dict[str, Any]:
    """Onset-based drum transcription → shared JSON score contract (includes sections[])."""
    progress("transcribe", 0.78)
    try:
        import librosa
        import numpy as np
    except ImportError as exc:
        raise RuntimeError("librosa is required for transcription") from exc

    y, sr = librosa.load(str(drums_wav), sr=22050, mono=True)
    duration = float(librosa.get_duration(y=y, sr=sr))
    onset_frames = librosa.onset.onset_detect(y=y, sr=sr, units="frames", backtrack=True)
    onset_times = librosa.frames_to_time(onset_frames, sr=sr)

    notes: list[dict[str, Any]] = []
    for t_sec in onset_times:
        if t_sec > duration:
            continue
        i0 = int(t_sec * sr)
        i1 = min(len(y), i0 + int(0.04 * sr))
        piece = _classify_onset(y[i0:i1], sr)
        bar, t = _quantize_beat(float(t_sec), bpm)
        notes.append({"bar": bar, "t": t, "piece": piece, "vel": 100})

    # Deduplicate identical quantized events
    seen: set[tuple[int, float, str]] = set()
    unique: list[dict[str, Any]] = []
    for n in notes:
        key = (n["bar"], n["t"], n["piece"])
        if key in seen:
            continue
        seen.add(key)
        unique.append(n)
    notes = unique

    if not notes:
        # Ensure the trainer always has something playable
        notes = [
            {"bar": 0, "t": 0.0, "piece": "kick", "vel": 110},
            {"bar": 0, "t": 1.0, "piece": "snare", "vel": 110},
            {"bar": 0, "t": 2.0, "piece": "kick", "vel": 110},
            {"bar": 0, "t": 3.0, "piece": "snare", "vel": 110},
        ]

    max_bar = max(n["bar"] for n in notes)
    bar_count = max_bar + 1
    # Phase 2 provides sections[] for the contract; Phase 3 will refine clustering.
    sections = [
        {
            "id": "full",
            "name": "Transcrição",
            "startBar": 0,
            "barCount": bar_count,
            "kind": "other",
        }
    ]

    score = {
        "version": 1,
        "title": title,
        "bpm": bpm,
        "timeSignature": [4, 4],
        "audio": {
            "drums": f"{STORAGE_URL_PREFIX}/{job_id}/drums.wav",
            "backing": f"{STORAGE_URL_PREFIX}/{job_id}/{backing_name}",
        },
        "sections": sections,
        "notes": notes,
    }
    progress("transcribe", 0.92)
    return score
