from __future__ import annotations

from pathlib import Path
from typing import Any, Callable

import numpy as np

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

# Analysis windows after each onset.
_BODY_WINDOW_MS = 110.0
_TRANSIENT_WINDOW_MS = 35.0
# Merge multi-band onset peaks within this gap (seconds).
_ONSET_MERGE_S = 0.028
# Softmax temperature for template scoring (lower = sharper).
_SCORE_TEMP = 0.55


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


def _band_energy(spec: np.ndarray, freqs: np.ndarray, lo: float, hi: float) -> float:
    mask = (freqs >= lo) & (freqs < hi)
    total = float(spec.sum()) + 1e-12
    return float(spec[mask].sum() / total)


def extract_onset_features(y_slice: np.ndarray, sr: int) -> dict[str, float]:
    """
    Rich short-window features for drum-piece scoring.

    Goes beyond PR #6 band-energy ratios: peak frequency, rolloff, ZCR,
    transient-vs-body contrast, and low-band tonality (helps floor tom vs kick).
    """
    n = int(y_slice.size)
    empty = {
        "sub": 0.0,
        "low": 0.0,
        "mid_low": 0.0,
        "mid": 0.0,
        "high": 0.0,
        "air": 0.0,
        "centroid": 2000.0,
        "rolloff": 4000.0,
        "flatness": 0.5,
        "zcr": 0.2,
        "peak_hz": 1000.0,
        "low_tonality": 0.0,
        "attack_ratio": 0.5,
        "bass": 0.0,
        "tom_body": 0.0,
        "metallic": 0.0,
        "snare_body": 0.0,
        "rms": 0.0,
    }
    if n < 8:
        return empty

    y = y_slice.astype(np.float64)
    # Transient head vs residual body
    n_fast = max(8, int(min(n, (_TRANSIENT_WINDOW_MS / 1000.0) * sr)))
    head = y[:n_fast]
    body = y[n_fast:] if n > n_fast else y

    window = np.hanning(n)
    spec = np.abs(np.fft.rfft(y * window))
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    total = float(spec.sum()) + 1e-12
    power = spec * spec
    power_sum = float(power.sum()) + 1e-12
    log_mean = float(np.mean(np.log(power + 1e-12)))
    flatness = float(np.exp(log_mean) / (power_sum / len(power)))
    centroid = float((freqs * spec).sum() / total)

    # Spectral rolloff at 85%
    cump = np.cumsum(power)
    rolloff_idx = int(np.searchsorted(cump, 0.85 * cump[-1]))
    rolloff = float(freqs[min(rolloff_idx, len(freqs) - 1)])

    peak_idx = int(np.argmax(spec[1:]) + 1) if spec.size > 1 else 0
    peak_hz = float(freqs[peak_idx])

    # Zero-crossing rate (hats/snares higher than kick/tom)
    zcr = float(np.mean(np.abs(np.diff(np.signbit(y).astype(np.float64)))))

    # Low-band tonality: concentration of energy near the spectral peak below 250 Hz.
    # Ignore when the low band itself is weak (hats would otherwise look "tonal").
    low_mask = freqs < 250.0
    low_frac = float(spec[low_mask].sum() / total) if low_mask.any() else 0.0
    if low_mask.any() and low_frac >= 0.12:
        low_spec = spec[low_mask]
        low_peak = float(low_spec.max())
        low_tonality = float(low_peak / (float(low_spec.sum()) / max(1, low_spec.size) + 1e-12))
        low_tonality = float(np.tanh(low_tonality / 8.0))
    else:
        low_tonality = 0.0

    head_rms = float(np.sqrt(np.mean(head**2))) + 1e-12
    body_rms = float(np.sqrt(np.mean(body**2))) + 1e-12
    attack_ratio = float(head_rms / (head_rms + body_rms))

    sub = _band_energy(spec, freqs, 20, 80)
    low = _band_energy(spec, freqs, 80, 180)
    mid_low = _band_energy(spec, freqs, 180, 450)
    mid = _band_energy(spec, freqs, 450, 1800)
    high = _band_energy(spec, freqs, 1800, 6500)
    air = _band_energy(spec, freqs, 6500, min(sr / 2.0, 16000))
    rms = float(np.sqrt(np.mean(y**2)))

    return {
        "sub": sub,
        "low": low,
        "mid_low": mid_low,
        "mid": mid,
        "high": high,
        "air": air,
        "centroid": centroid,
        "rolloff": rolloff,
        "flatness": flatness,
        "zcr": zcr,
        "peak_hz": peak_hz,
        "low_tonality": low_tonality,
        "attack_ratio": attack_ratio,
        "bass": sub + low,
        "tom_body": low + mid_low,
        "metallic": high + air,
        "snare_body": mid_low + mid,
        "rms": rms,
    }


# Alias kept for tests / callers that used the PR #6 name.
def _band_features(y_slice, sr: int) -> dict[str, float]:
    return extract_onset_features(np.asarray(y_slice, dtype=np.float64), sr)


def _piece_scores(feat: dict[str, float]) -> dict[str, float]:
    """
    Soft template scores for each canonical piece.

    Designed so SNA-like floor-tom + hat-pedal energy does not collapse to
    snare/ride, and overlapping bass+air can yield multi-label notes.
    """
    sub = feat["sub"]
    low = feat["low"]
    mid_low = feat["mid_low"]
    mid = feat["mid"]
    high = feat["high"]
    air = feat["air"]
    centroid = feat["centroid"]
    rolloff = feat["rolloff"]
    flatness = feat["flatness"]
    zcr = feat["zcr"]
    peak = feat["peak_hz"]
    tonality = feat["low_tonality"]
    attack = feat["attack_ratio"]
    bass = feat["bass"]
    tom_body = feat["tom_body"]
    metallic = feat["metallic"]
    snare_body = feat["snare_body"]

    scores = {p: -8.0 for p in PIECES}

    # Kick: sub-dominant, short body, low peak, little air.
    # Pure sub tones are also "tonal" — do not penalize tonality when peak is kick-like.
    scores["kick"] = (
        3.6 * sub
        + 1.2 * low
        - 2.0 * mid
        - 2.4 * air
        - 1.2 * high
        + 0.9 * (1.0 - min(peak, 200.0) / 200.0)
        + 0.8 * attack
        - 0.8 * zcr
        - 0.4 * flatness
    )
    if peak < 80:
        scores["kick"] += 1.8
    if sub >= low and peak < 90:
        scores["kick"] += 1.4
        scores["kick"] -= 0.4 * tonality  # mild only
    else:
        scores["kick"] -= 1.6 * tonality
    if bass >= 0.4 and air < 0.15:
        scores["kick"] += 1.0

    # Floor tom: resonant low/mid-low, tonal peak ~80–160 Hz, little air
    scores["tom_floor"] = (
        0.6 * sub
        + 2.8 * low
        + 2.4 * mid_low
        - 1.6 * mid
        - 2.6 * air
        - 1.4 * high
        + 2.4 * tonality
        + 1.2 * (1.0 - abs(peak - 110.0) / 110.0 if peak < 250 else -1.0)
        - 0.9 * attack  # longer body than kick
        - 0.7 * zcr
        + 0.4 * (1.0 - min(centroid, 1500.0) / 1500.0)
    )
    if peak < 75 and sub >= low:
        scores["tom_floor"] -= 1.8  # kick territory
    if 80 <= peak <= 170 and air < 0.18:
        scores["tom_floor"] += 1.8
    if tonality >= 0.35 and low + mid_low >= 0.28 and air < 0.2 and peak >= 80:
        scores["tom_floor"] += 1.2

    # Mid / high toms
    scores["tom_mid"] = (
        0.4 * low
        + 2.0 * mid_low
        + 1.6 * mid
        - 1.8 * air
        - 1.0 * sub
        + 1.0 * tonality
        + 0.8 * (1.0 - abs(peak - 180.0) / 180.0 if peak < 400 else -0.5)
    )
    scores["tom_high"] = (
        1.4 * mid
        + 1.0 * mid_low
        + 0.6 * high
        - 1.6 * air
        - 1.4 * sub
        + 0.6 * (1.0 - abs(peak - 280.0) / 280.0 if peak < 600 else -0.5)
    )

    # Snare: mid body + crack, moderate air, not pure hat
    scores["snare"] = (
        1.8 * snare_body
        + 1.6 * high
        + 0.6 * air
        - 2.2 * sub
        - 1.0 * low
        + 0.8 * zcr
        + 0.5 * attack
        - 1.2 * tonality
    )
    if 900 <= centroid <= 4500 and air < 0.45:
        scores["snare"] += 0.8
    if air >= 0.5 and snare_body < 0.25:
        scores["snare"] -= 2.0  # pure hat territory

    # Closed hat / pedal chick
    scores["hihat_closed"] = (
        2.4 * air
        + 1.4 * high
        - 2.6 * bass
        - 1.8 * snare_body
        + 1.2 * flatness
        + 1.4 * zcr
        + 0.8 * (min(rolloff, 12000.0) / 12000.0)
        + 0.6 * attack
        - 1.0 * tonality
    )
    if air >= 0.28 and bass < 0.2 and snare_body < 0.3:
        scores["hihat_closed"] += 1.4
    if centroid > 4500 and bass < 0.18:
        scores["hihat_closed"] += 0.8

    # Open hat: needs sustained air — short pedal chicks stay closed
    scores["hihat_open"] = (
        2.0 * air
        + 1.0 * high
        - 2.8 * bass
        - 1.8 * snare_body
        + 1.0 * flatness
        + 0.6 * zcr
        - 1.2 * attack  # open hats ring; pedal/stick-closed are snappier
        - 1.0 * tonality
        - 0.8
    )
    if air >= 0.48 and high >= 0.2 and bass < 0.15 and attack < 0.55:
        scores["hihat_open"] += 1.2
    else:
        scores["hihat_open"] -= 0.8

    # Crash / ride — keep weak unless evidence is strong (Demucs often confuses these)
    scores["crash"] = (
        1.6 * air + 0.8 * high - 2.0 * bass - 1.2 * snare_body + 0.8 * flatness - 0.5
    )
    scores["ride"] = (
        1.2 * metallic + 0.6 * mid - 2.2 * bass - 1.0 * snare_body + 0.4 * flatness - 1.0
    )
    if air < 0.3:
        scores["crash"] -= 1.5
        scores["ride"] -= 1.5

    return scores


def _softmax_top(scores: dict[str, float], temp: float = _SCORE_TEMP) -> list[tuple[str, float]]:
    keys = list(scores.keys())
    raw = np.array([scores[k] for k in keys], dtype=np.float64)
    raw = raw - raw.max()
    ex = np.exp(raw / max(1e-6, temp))
    probs = ex / (ex.sum() + 1e-12)
    order = np.argsort(-probs)
    return [(keys[i], float(probs[i])) for i in order]


def classify_onset_features(feat: dict[str, float]) -> str:
    """Single-label map for callers that need one piece (tests / fallback)."""
    scores = _piece_scores(feat)
    ranked = _softmax_top(scores)
    return ranked[0][0]


def classify_onset_multilabel(feat: dict[str, float], max_labels: int = 2) -> list[str]:
    """
    Multi-label onset classification.

    Emits a second piece when bass-family and hat-family evidence co-occur
    (kick/tom + hat pedal), which single-label band heuristics dropped.
    """
    scores = _piece_scores(feat)
    ranked = _softmax_top(scores)
    top_piece, top_p = ranked[0]
    labels = [top_piece]

    bass_family = {"kick", "tom_floor", "tom_mid", "tom_high"}
    hat_family = {"hihat_closed", "hihat_open"}
    snare_family = {"snare"}
    cymbal_family = {"ride", "crash"}

    # Prefer floor tom over kick when tonality + peak say so, even if kick edged softmax
    if top_piece == "kick":
        floor_p = next(p for k, p in ranked if k == "tom_floor")
        if (
            feat["low_tonality"] >= 0.32
            and 70 <= feat["peak_hz"] <= 170
            and feat["air"] < 0.2
            and floor_p + 0.08 >= top_p * 0.55
        ):
            labels = ["tom_floor"]
            top_piece = "tom_floor"

    if max_labels < 2:
        return labels

    # Second label: complementary family with meaningful probability.
    # Thresholds are soft — Demucs tom+hat mixes often leave only ~0.15–0.25 on the weaker class.
    for piece, p in ranked[1:]:
        if p < 0.08:
            break
        if top_piece in bass_family and piece in hat_family and feat["metallic"] >= 0.14:
            labels.append(piece)
            break
        if top_piece in hat_family and piece in bass_family and (
            feat["bass"] >= 0.14 or feat["tom_body"] >= 0.16 or feat["low_tonality"] >= 0.3
        ):
            labels.append(piece)
            break
        if top_piece in bass_family and piece in snare_family and p >= 0.22:
            if feat["snare_body"] >= 0.3 and feat["high"] >= 0.18:
                labels.append(piece)
                break

    # Guard: never emit ride/crash as second label for rock-stem ambiguity
    labels = [x for x in labels if x not in cymbal_family or x == top_piece]
    # If top was a weak ride/crash, fall back to best non-cymbal
    if labels[0] in cymbal_family and ranked[0][1] < 0.45:
        for piece, p in ranked:
            if piece not in cymbal_family:
                labels = [piece]
                break

    # Deduplicate preserving order
    out: list[str] = []
    for x in labels:
        if x not in out:
            out.append(x)
    return out[:max_labels]


def _classify_onset(y_slice, sr: int) -> str:
    """Single-label heuristic (compat). Prefer classify_onset_multilabel in the pipeline."""
    return classify_onset_features(extract_onset_features(np.asarray(y_slice, dtype=np.float64), sr))


def _classify_onset_pieces(y_slice, sr: int) -> list[str]:
    return classify_onset_multilabel(
        extract_onset_features(np.asarray(y_slice, dtype=np.float64), sr)
    )


def _bandpass_time(y: np.ndarray, sr: int, lo: float, hi: float) -> np.ndarray:
    """FFT brick-wall bandpass for multi-band onset envelopes (no SciPy required)."""
    n = y.size
    spec = np.fft.rfft(y)
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    mask = (freqs >= lo) & (freqs < hi)
    filtered = np.zeros_like(spec)
    filtered[mask] = spec[mask]
    return np.fft.irfft(filtered, n=n).astype(np.float64)


def detect_multiband_onsets(y: np.ndarray, sr: int) -> list[tuple[float, set[str]]]:
    """
    Detect onsets in low / mid / high bands, then merge nearby peaks.

    Returns (time_sec, active_bands) where bands ⊆ {low, mid, high}.
    Multi-band firing is a strong prior for multi-label (e.g. tom + hat).
    """
    import librosa

    bands = {
        "low": (20.0, 220.0),
        "mid": (220.0, 2500.0),
        "high": (2500.0, min(sr / 2.0 - 1.0, 12000.0)),
    }
    per_band: dict[str, np.ndarray] = {}
    for name, (lo, hi) in bands.items():
        y_b = _bandpass_time(y, sr, lo, hi)
        # Envelope onset strength → frames
        frames = librosa.onset.onset_detect(
            y=y_b.astype(np.float32),
            sr=sr,
            units="time",
            backtrack=True,
            delta=0.06 if name != "high" else 0.05,
            wait=2,
        )
        per_band[name] = np.asarray(frames, dtype=np.float64)

    # Also run broadband as a safety net for isolated hits
    broad = librosa.onset.onset_detect(
        y=y.astype(np.float32),
        sr=sr,
        units="time",
        backtrack=True,
        delta=0.07,
    )
    events: list[tuple[float, set[str]]] = []
    for t in broad:
        events.append((float(t), set()))
    for name, times in per_band.items():
        for t in times:
            events.append((float(t), {name}))

    if not events:
        return []

    events.sort(key=lambda x: x[0])
    merged: list[tuple[float, set[str]]] = []
    cur_t, cur_bands = events[0]
    for t, bands_set in events[1:]:
        if t - cur_t <= _ONSET_MERGE_S:
            cur_t = 0.6 * cur_t + 0.4 * t
            cur_bands |= bands_set
        else:
            merged.append((cur_t, cur_bands))
            cur_t, cur_bands = t, set(bands_set)
    merged.append((cur_t, cur_bands))
    return merged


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
    if audio["drums"] is None and "drums" in (stem_files or {}):
        audio["drums"] = f"{prefix}/drums.wav"
    if audio["backing"] is None:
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
    Multi-band / multi-label drum transcription from the **drums stem only**.

    Limits (automatic transcription remains approximate):
    - Soft template scores + multi-band onsets, not a trained kit model (ADTOF-class).
    - Overlapping hits can emit two pieces; three-way stacks are still under-detected.
    - Hi-hat pedal vs stick and cymbal identity remain hard on Demucs stems.
    - Timing is quantized to 16ths; expressive microtiming is lost.
    - Treat the chart as a practice sketch — the stem mixer is the reliable reference.
    """
    progress("transcribe", 0.78)
    try:
        import librosa
    except ImportError as exc:
        raise RuntimeError("librosa is required for transcription") from exc

    if not drums_wav.exists():
        raise RuntimeError("drums stem missing — cannot transcribe without Demucs drums.wav")

    y, sr = librosa.load(str(drums_wav), sr=22050, mono=True)
    y = np.asarray(y, dtype=np.float64)
    duration = float(librosa.get_duration(y=y, sr=sr))
    onset_events = detect_multiband_onsets(y, sr)

    win = int((_BODY_WINDOW_MS / 1000.0) * sr)
    notes: list[dict[str, Any]] = []
    for t_sec, bands in onset_events:
        if t_sec > duration:
            continue
        i0 = int(t_sec * sr)
        i1 = min(len(y), i0 + win)
        if i1 <= i0:
            continue
        feat = extract_onset_features(y[i0:i1], sr)
        # Band activity prior: high-band-only → bias toward hats
        if bands == {"high"} and feat["bass"] < 0.25:
            feat = dict(feat)
            feat["air"] = min(1.0, feat["air"] + 0.12)
            feat["metallic"] = min(1.0, feat["metallic"] + 0.1)
        if bands == {"low"} and feat["air"] < 0.2:
            feat = dict(feat)
            feat["air"] = max(0.0, feat["air"] - 0.05)

        pieces = classify_onset_multilabel(feat)
        # If both low+high bands fired, ensure a hat label when air is present
        if "low" in bands and "high" in bands and feat["metallic"] >= 0.16:
            if not any(p.startswith("hihat") for p in pieces):
                hat = "hihat_open" if feat["air"] >= 0.4 else "hihat_closed"
                if len(pieces) < 2:
                    pieces.append(hat)
                elif pieces[-1] not in {"snare", "kick", "tom_floor"}:
                    pieces[-1] = hat

        rms = float(np.sqrt(np.mean(y[i0:i1] ** 2)))
        vel = int(max(40, min(127, 40 + rms * 400)))
        bar, t = _quantize_beat(float(t_sec), bpm)
        for piece in pieces:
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
        notes = [
            {"bar": 0, "t": 0.0, "piece": "kick", "vel": 110},
            {"bar": 0, "t": 1.0, "piece": "snare", "vel": 110},
            {"bar": 0, "t": 2.0, "piece": "kick", "vel": 110},
            {"bar": 0, "t": 3.0, "piece": "snare", "vel": 110},
        ]

    max_bar = max(n["bar"] for n in notes)
    bar_count = max_bar + 1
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
        "meta": {
            "transcription": "provisional",
            "transcriptionNotePtBr": (
                "Transcrição automática provisória — use o mixer de stems como referência confiável."
            ),
        },
    }
    progress("transcribe", 0.92)
    return score
