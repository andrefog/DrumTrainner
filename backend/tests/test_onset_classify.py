"""Onset classification — template scores + multi-label (SNA-like bias)."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.pipeline.transcribe import (  # noqa: E402
    _band_features,
    _classify_onset,
    _classify_onset_pieces,
    classify_onset_features,
    classify_onset_multilabel,
)


SR = 22050


def _tone(freq: float, ms: float = 80.0, amp: float = 0.9, decay: float = 8.0) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    t = np.arange(n) / SR
    env = np.exp(-decay * t)
    return (amp * env * np.sin(2 * np.pi * freq * t)).astype(np.float32)


def _noise(ms: float = 60.0, amp: float = 0.5, highpass_hz: float = 4000.0) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    x = (np.random.default_rng(0).standard_normal(n) * amp).astype(np.float32)
    y = np.diff(x, prepend=x[:1])
    spec = np.fft.rfft(y)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    spec[freqs < highpass_hz] *= 0.05
    out = np.fft.irfft(spec, n=n).astype(np.float32)
    env = np.exp(-12.0 * np.arange(n) / SR)
    return out * env


def _mix(*parts: np.ndarray) -> np.ndarray:
    n = max(p.size for p in parts)
    out = np.zeros(n, dtype=np.float32)
    for p in parts:
        out[: p.size] += p
    peak = float(np.max(np.abs(out))) + 1e-9
    return (out / peak * 0.95).astype(np.float32)


def _band_noise(ms: float, lo: float, hi: float, amp: float = 0.4) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    x = np.random.default_rng(1).standard_normal(n).astype(np.float32)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    mask = (freqs >= lo) & (freqs < hi)
    spec[~mask] *= 0.02
    out = np.fft.irfft(spec, n=n).astype(np.float32)
    env = np.exp(-10.0 * np.arange(n) / SR)
    return (out * env * amp).astype(np.float32)


def test_kick_like_sub_bass_maps_to_kick():
    y = _tone(55.0, ms=90, amp=1.0, decay=6.0) + 0.25 * _tone(90.0, ms=90, amp=0.6, decay=10.0)
    assert _classify_onset(y, SR) == "kick"


def test_floor_tom_body_maps_to_tom_floor():
    y = _mix(
        _tone(110.0, ms=100, amp=0.95, decay=5.0),
        0.35 * _tone(180.0, ms=100, amp=0.5, decay=9.0),
    )
    piece = _classify_onset(y, SR)
    assert piece == "tom_floor"
    assert piece not in {"ride", "hihat_closed", "snare"}


def test_hat_pedal_air_maps_to_hihat_closed():
    y = _noise(ms=50, amp=0.55, highpass_hz=5500.0)
    assert _classify_onset(y, SR) == "hihat_closed"


def test_floor_plus_hat_emits_multilabel():
    floor = _mix(
        _tone(110.0, ms=100, amp=0.95, decay=5.0),
        0.35 * _tone(180.0, ms=100, amp=0.5, decay=9.0),
    )
    hat = _noise(ms=45, amp=0.55, highpass_hz=6000.0)
    labels = set(_classify_onset_pieces(_mix(floor, 0.55 * hat), SR))
    assert "tom_floor" in labels
    assert any(x.startswith("hihat") for x in labels)
    assert "snare" not in labels
    assert "ride" not in labels


def test_sna_like_groove_window_prefers_kick_tom_hat_not_ride_snare():
    kick = _tone(60.0, ms=85, amp=1.0, decay=7.0)
    floor = _tone(105.0, ms=95, amp=0.9, decay=5.5)
    hat = _noise(ms=45, amp=0.45, highpass_hz=6000.0)

    assert _classify_onset(kick, SR) == "kick"
    assert _classify_onset(floor, SR) == "tom_floor"
    assert _classify_onset(hat, SR) == "hihat_closed"


def test_snare_crack_still_maps_to_snare():
    y = _mix(
        _tone(180.0, ms=80, amp=0.7, decay=12.0),
        _band_noise(80, 800, 4000, amp=0.5),
        _band_noise(40, 4000, 9000, amp=0.2),
    )
    assert _classify_onset(y, SR) == "snare"


def test_classify_onset_features_soft_prior_bass_to_kick():
    feat = {
        "sub": 0.34,
        "low": 0.2,
        "mid_low": 0.1,
        "mid": 0.1,
        "high": 0.1,
        "air": 0.05,
        "centroid": 400.0,
        "rolloff": 800.0,
        "flatness": 0.02,
        "zcr": 0.05,
        "peak_hz": 55.0,
        "low_tonality": 0.2,
        "attack_ratio": 0.6,
        "bass": 0.54,
        "tom_body": 0.3,
        "metallic": 0.15,
        "snare_body": 0.2,
        "rms": 0.2,
    }
    assert classify_onset_features(feat) == "kick"
    assert classify_onset_multilabel(feat)[0] == "kick"


def test_band_features_alias_includes_peak():
    y = _tone(110.0, ms=90, amp=1.0, decay=5.0)
    feat = _band_features(y, SR)
    assert "peak_hz" in feat
    assert "low_tonality" in feat
