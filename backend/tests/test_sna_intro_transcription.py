"""
Regression: Seven Nation Army–like intro (floor tom + hat pedal).

Builds a synthetic drums-stem WAV approximating the opening groove André
expects (surdo + chimbal pé), then asserts transcription is not
snare/ride-dominated the way Melodics showed Kick+Caixa after PR #6.
"""

from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.pipeline.transcribe import transcribe_drums  # noqa: E402

SR = 22050
BPM = 124.0
# SNA-like syncopation within a 4/4 bar (beat positions).
FLOOR_BEATS = (0.0, 0.75, 1.5, 2.0, 2.75)
HAT_BEATS = (0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5)
BARS = 4


def _tone(freq: float, ms: float, amp: float, decay: float, rng: np.random.Generator) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    t = np.arange(n) / SR
    # Slight detune / noise to avoid pure-sine FFT bins looking unrealistically clean
    wobble = 1.0 + 0.01 * rng.standard_normal()
    env = np.exp(-decay * t)
    body = amp * env * np.sin(2 * np.pi * freq * wobble * t)
    click = 0.15 * amp * env * rng.standard_normal(n)
    return (body + click).astype(np.float64)


def _hat_pedal(ms: float, amp: float, rng: np.random.Generator) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    x = rng.standard_normal(n) * amp
    # Short chick: emphasize highs
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    spec[freqs < 4500] *= 0.04
    spec[freqs > 12000] *= 0.5
    out = np.fft.irfft(spec, n=n)
    env = np.exp(-18.0 * np.arange(n) / SR)
    return (out * env).astype(np.float64)


def synthesize_sna_intro_drums(path: Path) -> Path:
    """Write a short mono WAV: floor-tom riff + closed-hat pedal, no snare."""
    rng = np.random.default_rng(7)
    beat = 60.0 / BPM
    dur = BARS * 4 * beat + 0.5
    n = int(dur * SR)
    y = np.zeros(n, dtype=np.float64)

    def place(sample: np.ndarray, t_sec: float) -> None:
        i0 = int(t_sec * SR)
        i1 = min(n, i0 + sample.size)
        y[i0:i1] += sample[: i1 - i0]

    for bar in range(BARS):
        bar_t = bar * 4 * beat
        for b in FLOOR_BEATS:
            a = _tone(108.0, ms=120, amp=0.95, decay=5.2, rng=rng)
            body = _tone(175.0, ms=120, amp=0.55, decay=8.0, rng=rng)
            place(a + 0.3 * body, bar_t + b * beat)
        for b in HAT_BEATS:
            place(_hat_pedal(ms=40, amp=0.42, rng=rng), bar_t + b * beat)

    peak = float(np.max(np.abs(y))) + 1e-9
    y = (y / peak * 0.9).astype(np.float32)
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), y, SR)
    return path


def test_sna_intro_transcription_not_snare_ride_dominated(tmp_path: Path):
    wav = synthesize_sna_intro_drums(tmp_path / "sna_intro_drums.wav")
    score = transcribe_drums(
        drums_wav=wav,
        bpm=BPM,
        job_id="test-sna",
        title="SNA intro fixture",
        progress=lambda *_: None,
    )

    # Focus on the opening (first 2 bars) — where André saw Kick+Caixa only.
    intro = [n for n in score["notes"] if n["bar"] < 2]
    assert intro, "expected onset notes in the SNA intro"

    counts = Counter(n["piece"] for n in intro)
    total = sum(counts.values())
    snare_ride = counts.get("snare", 0) + counts.get("ride", 0)
    floor = counts.get("tom_floor", 0)
    hats = counts.get("hihat_closed", 0) + counts.get("hihat_open", 0)
    kick = counts.get("kick", 0)

    # Must surface floor tom and/or hat pedal — not a Kick+Caixa-only Melodics view.
    assert floor >= 2, f"expected multiple floor-tom hits, got {counts}"
    assert hats >= 2, f"expected hat-pedal hits, got {counts}"
    assert snare_ride / total <= 0.25, f"snare/ride dominated intro: {counts}"
    # Kick may appear (sub bleed) but must not dominate over floor tom
    assert kick <= floor + 2, f"kick over-dominant vs floor tom: {counts}"
    assert score.get("meta", {}).get("transcription") == "provisional"


def test_sna_intro_fixture_file_roundtrip(tmp_path: Path):
    """Keep a checked-in helper path pattern: generator writes readable WAV."""
    out = synthesize_sna_intro_drums(tmp_path / "drums.wav")
    data, sr = sf.read(str(out))
    assert sr == SR
    assert data.ndim == 1
    assert len(data) > SR  # >1s
