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

# Analysis window after each onset (ms). Short enough to avoid neighbors, long enough for kick body.
_ONSET_WINDOW_MS = 80.0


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


def _band_features(y_slice, sr: int) -> dict[str, float]:
    """Relative energy in drum-relevant bands + spectral centroid (Hz)."""
    import numpy as np

    n = int(y_slice.size)
    if n < 8:
        return {
            "sub": 0.0,
            "low": 0.0,
            "mid_low": 0.0,
            "mid": 0.0,
            "high": 0.0,
            "air": 0.0,
            "centroid": 2000.0,
            "flatness": 0.5,
            "rms": 0.0,
        }

    # Hann to reduce spectral leakage on short windows
    window = np.hanning(n)
    spec = np.abs(np.fft.rfft(y_slice * window))
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    total = float(spec.sum()) + 1e-12

    def band(lo: float, hi: float) -> float:
        mask = (freqs >= lo) & (freqs < hi)
        return float(spec[mask].sum() / total)

    power = spec * spec
    power_sum = float(power.sum()) + 1e-12
    log_mean = float(np.mean(np.log(power + 1e-12)))
    flatness = float(np.exp(log_mean) / (power_sum / len(power)))
    centroid = float((freqs * spec).sum() / total)
    rms = float(np.sqrt(np.mean(y_slice.astype(np.float64) ** 2)))

    return {
        "sub": band(20, 90),  # kick fundamental
        "low": band(90, 200),  # kick / floor tom body
        "mid_low": band(200, 450),  # floor / mid tom, snare body
        "mid": band(450, 1800),  # high tom / snare
        "high": band(1800, 6500),  # snare crack / hat body
        "air": band(6500, min(sr / 2.0, 16000)),  # hats / cymbals
        "centroid": centroid,
        "flatness": flatness,
        "rms": rms,
    }


def classify_onset_features(feat: dict[str, float]) -> str:
    """
    Map band features → canonical piece IDs.

    Tuned for Demucs *drums* stems (not full mix). Prefers kick / floor tom /
    closed hat over ride/snare when low-band or air-band evidence is strong —
    typical rock grooves (e.g. kick+tom+hat pedal) were previously mis-labeled
    as chimbal/caixa/ride by centroid-only heuristics.
    """
    sub = feat["sub"]
    low = feat["low"]
    mid_low = feat["mid_low"]
    mid = feat["mid"]
    high = feat["high"]
    air = feat["air"]
    centroid = feat["centroid"]
    flatness = feat["flatness"]

    bass = sub + low
    tom_body = low + mid_low
    metallic = high + air

    # Kick: strong sub / low, little air
    if bass >= 0.38 and air < 0.22 and centroid < 900:
        return "kick"
    if sub >= 0.28 and low + mid_low >= 0.2 and air < 0.18:
        return "kick"

    # Snare before hat when a mid body is present (avoids labeling snare crack as chimbal)
    snare_body = mid_low + mid
    if snare_body >= 0.28 and high + air >= 0.22 and bass < 0.28 and air < 0.55:
        if centroid < 4500 or snare_body >= 0.35:
            return "snare"

    # Closed hat / pedal chick: broadband high + air, little sub/body
    if air >= 0.28 and bass < 0.22 and snare_body < 0.28 and flatness > 0.08:
        if air >= 0.42 and high >= 0.2:
            return "hihat_open"
        return "hihat_closed"
    if air >= 0.22 and centroid > 4500 and bass < 0.18 and snare_body < 0.22:
        return "hihat_closed"

    # Floor tom: low/mid-low resonance, not as sub-heavy as kick, little metallic air
    if tom_body >= 0.4 and sub < 0.32 and air < 0.2 and centroid < 1200:
        if mid_low >= low and mid < 0.35:
            return "tom_floor"
        if mid >= mid_low and centroid > 700:
            return "tom_mid"
        return "tom_floor"

    # Mid / high toms
    if mid_low + mid >= 0.45 and air < 0.22 and bass < 0.35:
        if centroid < 900:
            return "tom_mid"
        return "tom_high"

    # Snare: mid body + crack (high), moderate air, not pure hat
    if mid + high >= 0.4 and air < 0.45 and bass < 0.3:
        return "snare"
    if 900 <= centroid <= 3500 and high >= 0.2 and air < 0.4:
        return "snare"

    # Crash vs ride (use sparingly — Demucs drums often confuse these)
    if air >= 0.35 and flatness > 0.12 and bass < 0.15:
        if centroid > 5000:
            return "crash"
        return "ride"

    # Soft priors for ambiguous rock stems: prefer kick / floor / closed hat
    if bass >= 0.3:
        return "kick"
    if tom_body >= 0.32 and air < 0.25:
        return "tom_floor"
    if metallic >= 0.35 and bass < 0.25:
        return "hihat_closed"
    if mid + high >= 0.3:
        return "snare"
    return "kick"


def _classify_onset(y_slice, sr: int) -> str:
    """Heuristic piece guess from a short onset window (Phase 2 — not Phase 3 clustering)."""
    return classify_onset_features(_band_features(y_slice, sr))


def _audio_urls(job_id: str, stem_files: dict[str, Path] | None) -> dict[str, str | None]:
    """Build the score `audio` contract with per-stem URLs + drumless backing."""
    prefix = f"{STORAGE_URL_PREFIX}/{job_id}"
    audio: dict[str, str | None] = {
        "drums": None,
        "backing": None,
        "bass": None,
        "other": None,
        "vocals": None,
    }
    if not stem_files:
        return audio

    mapping = {
        "drums": "drums",
        "bass": "bass",
        "other": "other",
        "vocals": "vocals",
        "backing": "backing",
    }
    for key, stem_key in mapping.items():
        path = stem_files.get(stem_key)
        if path and path.exists():
            audio[key] = f"{prefix}/{path.name}"
    # Default drums URL if only the path name is known
    if audio["drums"] is None and "drums" in (stem_files or {}):
        audio["drums"] = f"{prefix}/drums.wav"
    if audio["backing"] is None:
        # Prefer drumless.mp3 name for contract stability
        audio["backing"] = f"{prefix}/drumless.mp3"
    return audio


def transcribe_drums(
    drums_wav: Path,
    bpm: float,
    job_id: str,
    title: str,
    progress: Progress,
    stem_files: dict[str, Path] | None = None,
    backing_name: str = "drumless.mp3",
) -> dict[str, Any]:
    """
    Onset-based drum transcription from the **drums stem only** → shared JSON score.
    Never pretends full-mix onsets are the song groove when stems exist.

    Limits (automatic transcription is approximate):
    - Piece labels come from short-window spectral bands, not a trained drum kit model.
    - Overlapping hits (kick+hat, tom+hat) usually collapse to one piece.
    - Hi-hat pedal vs stick, ghost snares, and cymbal identity are often wrong.
    - Timing is quantized to 16ths; expressive microtiming is lost.
    - Expect a practice sketch, not a publishable chart — edit notes when needed.
    """
    progress("transcribe", 0.78)
    try:
        import librosa
        import numpy as np
    except ImportError as exc:
        raise RuntimeError("librosa is required for transcription") from exc

    if not drums_wav.exists():
        raise RuntimeError("drums stem missing — cannot transcribe without Demucs drums.wav")

    y, sr = librosa.load(str(drums_wav), sr=22050, mono=True)
    duration = float(librosa.get_duration(y=y, sr=sr))
    onset_frames = librosa.onset.onset_detect(
        y=y,
        sr=sr,
        units="frames",
        backtrack=True,
        # Slightly less sensitive → fewer false hats on tom resonance
        delta=0.07,
    )
    onset_times = librosa.frames_to_time(onset_frames, sr=sr)

    win = int((_ONSET_WINDOW_MS / 1000.0) * sr)
    notes: list[dict[str, Any]] = []
    for t_sec in onset_times:
        if t_sec > duration:
            continue
        i0 = int(t_sec * sr)
        i1 = min(len(y), i0 + win)
        piece = _classify_onset(y[i0:i1], sr)
        bar, t = _quantize_beat(float(t_sec), bpm)
        # Rough velocity from window RMS
        rms = float(np.sqrt(np.mean(y[i0:i1] ** 2))) if i1 > i0 else 0.1
        vel = int(max(40, min(127, 40 + rms * 400)))
        notes.append({"bar": bar, "t": t, "piece": piece, "vel": vel})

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
        # Ensure the trainer always has something playable when the stem is near-silent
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

    files = dict(stem_files or {})
    if "backing" not in files:
        files["backing"] = drums_wav.parent / backing_name
    if "drums" not in files:
        files["drums"] = drums_wav

    score = {
        "version": 1,
        "title": title,
        "bpm": round(float(bpm), 2),
        "timeSignature": [4, 4],
        "audio": _audio_urls(job_id, files),
        "sections": sections,
        "notes": notes,
    }
    progress("transcribe", 0.92)
    return score
