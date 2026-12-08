"""
Drum transcription with a pretrained ADT model (ADTOF, PyTorch port) + beat-grid alignment.

Pipeline (drums stem from Demucs):
  1. ADTOF Frame_RNN -> onset times for 5 classes: kick, snare, toms, hi-hat, cymbals.
     Simultaneous hits stay simultaneous. A second, lower threshold on hat/cymbal
     only proposes extra onsets; they are kept when the audio has a real cymbal
     (see adt_postprocess).
  2. librosa beat tracking on the drums stem, then a constant-tempo fit. The
     frontend clock is constant-tempo, so snap uses that pulse — not a local
     double-time blip.
  3. Downbeat = the beat phase (of 4) where kick lands on 1/3 and snare on 2/4.
     Four-on-the-floor ties are broken by the phrase start.
  4. The frontend assumes beat 0 == audio t=0, so stems are padded with silence so
     the first downbeat lands on a bar line.
  5. Each hit is snapped to the nearest 16th when it is close enough that an
     eighth-note triplet would not move, then converted to {bar, t}.

Same signature and score contract as transcribe.transcribe_drums. Falls back to the
heuristic transcriber if adtof-pytorch is not installed.
"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from typing import Any, Callable

import numpy as np

from .adt_postprocess import notes_from_hits

Progress = Callable[[str, float], None]

# ADTOF LABELS_5 (GM pitches) -> trainer piece ids. Tom and cymbal are refined later.
_ADT_MAP = {35: "kick", 38: "snare", 47: "tom_mid", 42: "hihat_closed", 49: "crash"}
# Order matches LABELS_5 / FRAME_RNN_THRESHOLDS: kick, snare, tom, hat, cymbal.
# Hat 0.22 and cymbal 0.30 miss a chick or a crash buried under a floor tom.
# The sensitive pass only *proposes* those; postprocess drops them without bright sustain.
_SENSITIVE_THRESHOLDS = (0.99, 0.99, 0.99, 0.12, 0.18)


def adtof_available() -> bool:
    try:
        import adtof_pytorch  # noqa: F401
        return True
    except Exception:
        return False


def _peaks_to_hits(peaks: dict) -> dict[str, list[float]]:
    hits: dict[str, list[float]] = {}
    for pitch, times in peaks.items():
        name = _ADT_MAP.get(int(pitch))
        if name is None:
            continue
        hits.setdefault(name, []).extend(float(t) for t in times)
    for key in hits:
        hits[key].sort()
    return hits


def _adtof_hits(drums_wav: Path) -> tuple[dict[str, list[float]], dict[str, list[float]]]:
    import torch
    from adtof_pytorch import (
        calculate_n_bins,
        create_frame_rnn_model,
        get_default_weights_path,
        load_audio_for_model,
        load_pytorch_weights,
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
    primary = PeakPicker(thresholds=FRAME_RNN_THRESHOLDS, fps=100).pick(pred, labels=LABELS_5)[0]
    sensitive = PeakPicker(thresholds=_SENSITIVE_THRESHOLDS, fps=100).pick(pred, labels=LABELS_5)[0]
    return _peaks_to_hits(primary), _peaks_to_hits(sensitive)


def _track_beats(y: np.ndarray, sr: int, bpm_hint: float):
    import librosa

    env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=256)
    _tempo, beats = librosa.beat.beat_track(
        onset_envelope=env,
        sr=sr,
        hop_length=256,
        start_bpm=float(bpm_hint or 120.0),
        units="time",
    )
    return np.asarray(beats, dtype=float).reshape(-1)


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
        return transcribe_drums(
            drums_wav,
            bpm,
            job_id,
            title,
            progress,
            stem_files=stem_files,
            backing_name=backing_name,
        )

    import librosa

    progress("transcribe", 0.76)
    if not drums_wav.exists():
        raise RuntimeError("drums stem missing — cannot transcribe without Demucs drums.wav")

    hits, candidates = _adtof_hits(drums_wav)
    progress("transcribe", 0.84)

    y, sr = librosa.load(str(drums_wav), sr=22050, mono=True)
    y = np.asarray(y, dtype=np.float64)
    try:
        raw_beats = _track_beats(y, sr, bpm)
    except Exception:
        raw_beats = np.array([])

    notes, meta = notes_from_hits(
        hits,
        y,
        sr,
        bpm_hint=bpm,
        raw_beats=raw_beats,
        candidate_metal=candidates,
    )
    if not notes:
        notes = [
            {"bar": 0, "t": float(b), "piece": pc, "vel": 110}
            for b, pc in enumerate(("kick", "snare", "kick", "snare"))
        ]

    files = dict(stem_files or {})
    files.setdefault("backing", drums_wav.parent / backing_name)
    files.setdefault("drums", drums_wav)
    _pad_audio(files, float(meta.get("audioPadSec") or 0.0))
    progress("transcribe", 0.92)

    bar_count = max(n["bar"] for n in notes) + 1
    period = 60.0 / float(meta["bpm"]) if meta.get("bpm") else 0.5
    beat_times = []
    origin_pad = float(meta.get("audioPadSec") or 0.0)
    # Beat times in the *padded* audio, for a future tempo map. The fitted
    # origin in the unpadded file is firstDownbeat - phase * period.
    phase = int(meta.get("downbeatPhase") or 0)
    first_down = float(meta.get("firstDownbeatSec") or 0.0)
    origin = first_down - phase * period
    duration = float(y.size) / float(sr) + origin_pad
    t = origin + origin_pad
    while t < duration + period:
        if t >= -1e-6:
            beat_times.append(round(float(t), 3))
        t += period

    return {
        "version": 1,
        "title": title,
        "bpm": meta["bpm"],
        "timeSignature": [4, 4],
        "audio": _audio_urls(job_id, files),
        "sections": [
            {
                "id": "full",
                "name": "Transcrição",
                "startBar": 0,
                "barCount": bar_count,
                "kind": "other",
            }
        ],
        "notes": notes,
        "analysis": {
            "engine": "adtof",
            "postprocess": "hps-tom+metal-recover+kick-recover+triplet-safe-snap",
            "audioPadSec": meta["audioPadSec"],
            "firstDownbeatSec": meta["firstDownbeatSec"],
            "beatDriftMedianSec": meta["beatDriftMedianSec"],
            "snapToleranceSec": meta["snapToleranceSec"],
            "downbeatPhase": meta["downbeatPhase"],
            "tomVetoed": meta["tomVetoed"],
            "recoveredKicks": meta["recoveredKicks"],
            "recoveredMetal": meta["recoveredMetal"],
            "metalCandidatesKept": meta["metalCandidatesKept"],
            "beatTimes": beat_times,
        },
    }
