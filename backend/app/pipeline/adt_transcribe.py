"""
Drum transcription with a pretrained ADT model (ADTOF, PyTorch port) + beat-grid alignment.

Pipeline (drums stem from Demucs):
  1. ADTOF Frame_RNN -> onset times for 5 classes: kick, snare, toms, hi-hat, cymbals.
     Unlike the old one-label-per-onset heuristic, simultaneous hits (kick+hat) are kept.
  2. librosa beat tracking on the drums stem -> beat times; a robust linear fit gives
     a precise constant BPM (the frontend clock is constant-tempo).
  3. Downbeat = the beat phase (of 4) where kick lands on 1/3 and snare on 2/4.
  4. The frontend assumes beat 0 == audio t=0, so all stems are padded with silence so
     the first downbeat lands exactly on a bar line (no offset, clean bars).
  5. Each hit is snapped to the nearest 16th of the *locally tracked* beat (handles
     small tempo drift) and converted to global beats -> {bar, t}.

Same signature and score contract as transcribe.transcribe_drums. Falls back to the
heuristic transcriber if adtof-pytorch is not installed.
"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from typing import Any, Callable

Progress = Callable[[str, float], None]

# ADTOF LABELS_5 (GM pitches) -> trainer piece ids
_ADT_MAP = {35: "kick", 38: "snare", 47: "tom_mid", 42: "hihat_closed", 49: "crash"}
_SNAP_TOL_S = 0.07  # hits further than this from a 16th stay unquantized (triplets, flams)


def adtof_available() -> bool:
    try:
        import adtof_pytorch  # noqa: F401
        return True
    except Exception:
        return False


def _adtof_hits(drums_wav: Path) -> dict[str, list[float]]:
    import torch
    from adtof_pytorch import (
        calculate_n_bins, create_frame_rnn_model, get_default_weights_path,
        load_audio_for_model, load_pytorch_weights,
    )
    from adtof_pytorch.post_processing import FRAME_RNN_THRESHOLDS, LABELS_5, PeakPicker

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = create_frame_rnn_model(calculate_n_bins())
    model.eval()
    model = load_pytorch_weights(model, get_default_weights_path(), strict=False)
    model.to(device)
    x = load_audio_for_model(str(drums_wav)).to(device)
    with torch.no_grad():
        pred = model(x).cpu().numpy()
    peaks = PeakPicker(thresholds=FRAME_RNN_THRESHOLDS, fps=100).pick(pred, labels=LABELS_5)[0]
    hits: dict[str, list[float]] = {}
    for pitch, times in peaks.items():
        hits.setdefault(_ADT_MAP[int(pitch)], []).extend(float(t) for t in times)
    for k in hits:
        hits[k].sort()
    return hits


def _ride_vs_crash(cym: list[float], beat_s: float) -> dict[str, list[float]]:
    """Dense cymbal patterns (<= ~1 beat apart, several in a row) are ride, isolated ones crash."""
    out = {"crash": [], "ride": []}
    for i, t in enumerate(cym):
        near = sum(1 for u in cym[max(0, i - 3): i + 4] if u != t and abs(u - t) <= 1.05 * beat_s)
        out["ride" if near >= 2 else "crash"].append(t)
    return out


def _split_toms(toms: list[float], y, sr: int) -> dict[str, list[float]]:
    """ADTOF has one 'tom' class; split by the dominant low pitch (rough: floor <110Hz, mid <170Hz)."""
    import numpy as np

    out = {"tom_floor": [], "tom_mid": [], "tom_high": []}
    n = int(0.12 * sr)
    freqs = np.fft.rfftfreq(n, 1.0 / sr)
    band = (freqs >= 60) & (freqs <= 350)
    for t in toms:
        i0 = int(t * sr)
        seg = y[i0:i0 + n]
        if seg.size < n:
            out["tom_mid"].append(t)
            continue
        spec = np.abs(np.fft.rfft(seg * np.hanning(n)))
        f0 = float(freqs[band][np.argmax(spec[band])])
        out["tom_floor" if f0 < 110 else "tom_mid" if f0 < 170 else "tom_high"].append(t)
    return out


def _beat_grid(y, sr: int, bpm_hint: float):
    import librosa
    import numpy as np

    env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=256)
    _, beats = librosa.beat.beat_track(onset_envelope=env, sr=sr, hop_length=256,
                                       start_bpm=bpm_hint or 120.0, units="time")
    beats = np.asarray(beats, dtype=float)
    if beats.size < 8:
        T = 60.0 / (bpm_hint or 120.0)
        return np.arange(0, len(y) / sr + T, T), T, 0.0
    # Robust constant-tempo fit: period from median inter-beat interval, refined by least squares
    k = np.round((beats - beats[0]) / np.median(np.diff(beats)))
    T, a = np.polyfit(k, beats, 1)
    resid = beats - (a + k * T)
    return beats, float(T), float(np.median(np.abs(resid)))


def _choose_downbeat(beats, hits: dict[str, list[float]]) -> int:
    import numpy as np

    def near(times, ref):
        if not len(times):
            return np.zeros(len(ref), bool)
        t = np.asarray(times)
        idx = np.clip(np.searchsorted(t, ref), 1, len(t) - 1)
        return np.minimum(np.abs(t[idx] - ref), np.abs(t[idx - 1] - ref)) < 0.06

    kick, snare = near(hits.get("kick", []), beats), near(hits.get("snare", []), beats)
    best, best_score = 0, -1e9
    for p in range(4):
        pos = (np.arange(len(beats)) - p) % 4
        score = (kick[(pos == 0) | (pos == 2)].sum() + snare[(pos == 1) | (pos == 3)].sum()
                 - 0.5 * kick[(pos == 1) | (pos == 3)].sum() - 0.5 * snare[(pos == 0) | (pos == 2)].sum())
        if score > best_score:
            best, best_score = p, score
    return best


def _snap(t: float, beats) -> float:
    import numpy as np

    i = int(np.searchsorted(beats, t)) - 1
    if i < 0 or i >= len(beats) - 1:
        return t
    b0, b1 = beats[i], beats[i + 1]
    q = b0 + round((t - b0) / (b1 - b0) * 4) / 4 * (b1 - b0)
    return float(q) if abs(q - t) <= _SNAP_TOL_S else t


def _pad_audio(files: dict[str, Path], pad_s: float) -> None:
    """Prepend pad_s seconds of silence to every stem/backing file (in place)."""
    if pad_s < 0.001:
        return
    ms = int(round(pad_s * 1000))
    for p in {Path(v) for v in files.values() if v and Path(v).exists()}:
        tmp = p.with_name(p.stem + ".pad" + p.suffix)
        cmd = ["ffmpeg", "-y", "-i", str(p), "-af", f"adelay={ms}:all=1"]
        if p.suffix.lower() == ".mp3":
            cmd += ["-codec:a", "libmp3lame", "-q:a", "4"]
        subprocess.run(cmd + [str(tmp)], check=True, capture_output=True)
        shutil.move(str(tmp), str(p))


def transcribe_drums_adt(
    drums_wav: Path,
    bpm: float,
    job_id: str,
    title: str,
    progress: Progress,
    stem_files: dict[str, Path] | None = None,
    backing_name: str = "drumless.mp3",
) -> dict[str, Any]:
    from .transcribe import _audio_urls, transcribe_drums

    if not adtof_available():
        return transcribe_drums(drums_wav, bpm, job_id, title, progress,
                                stem_files=stem_files, backing_name=backing_name)

    import librosa
    import numpy as np

    progress("transcribe", 0.76)
    if not drums_wav.exists():
        raise RuntimeError("drums stem missing — cannot transcribe without Demucs drums.wav")

    hits = _adtof_hits(drums_wav)
    progress("transcribe", 0.84)

    y, sr = librosa.load(str(drums_wav), sr=22050, mono=True)
    beats, T, drift = _beat_grid(y, sr, bpm)
    hits.update(_ride_vs_crash(hits.pop("crash", []), T))
    hits.update(_split_toms(hits.pop("tom_mid", []), y, sr))

    p = _choose_downbeat(beats, hits)
    first_down = float(beats[p]) if len(beats) > p else 0.0
    bar_s = 4 * T
    pad = (-first_down) % bar_s  # shift audio so first downbeat sits on a bar line

    files = dict(stem_files or {})
    files.setdefault("backing", drums_wav.parent / backing_name)
    files.setdefault("drums", drums_wav)

    rms_env = librosa.feature.rms(y=y, hop_length=256)[0]
    rms_ref = float(np.percentile(rms_env, 99)) + 1e-9

    notes: list[dict[str, Any]] = []
    seen: set[tuple[str, int]] = set()
    for piece, times in hits.items():
        for t_sec in times:
            snapped = _snap(t_sec, beats)
            beat = (snapped + pad) / T
            key = (piece, int(round(beat * 48)))
            if key in seen:
                continue
            seen.add(key)
            bar = int(beat // 4)
            t = round(beat - bar * 4, 3)
            if t >= 3.999:
                bar, t = bar + 1, 0.0
            fr = min(len(rms_env) - 1, int(t_sec * sr / 256))
            vel = int(np.clip(50 + 77 * rms_env[fr: fr + 4].max() / rms_ref, 40, 127))
            notes.append({"bar": bar, "t": float(t), "piece": piece, "vel": vel})
    notes.sort(key=lambda n: (n["bar"], n["t"], n["piece"]))

    if not notes:
        notes = [{"bar": 0, "t": float(b), "piece": pc, "vel": 110}
                 for b, pc in enumerate(("kick", "snare", "kick", "snare"))]

    _pad_audio(files, pad)  # only after successful transcription
    progress("transcribe", 0.92)

    bar_count = max(n["bar"] for n in notes) + 1
    return {
        "version": 1,
        "title": title,
        "bpm": round(60.0 / T, 2),
        "timeSignature": [4, 4],
        "audio": _audio_urls(job_id, files),
        "sections": [{"id": "full", "name": "Transcrição", "startBar": 0,
                      "barCount": bar_count, "kind": "other"}],
        "notes": notes,
        # Extra (ignored by the current frontend): how the grid was built
        "analysis": {"engine": "adtof", "audioPadSec": round(pad, 4),
                     "firstDownbeatSec": round(first_down, 4),
                     "beatDriftMedianSec": round(drift, 4),
                     # Tracked beat times in the padded audio (seconds) — for a future tempo map
                     "beatTimes": [round(float(b) + pad, 3) for b in beats]},
    }
