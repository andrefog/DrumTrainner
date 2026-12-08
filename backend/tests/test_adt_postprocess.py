"""ADTOF post-processing: tom pitch, missing hat/kick, triplet snap, de-dupe.

Synthetic drums only — the VM has no GPU and does not run the ADTOF weights.
Each test feeds the hit lists ADTOF would emit when it is wrong in the way
Seven Nation Army showed (hat missing, floor tom read as a higher tom, kick
gone once the snare enters) plus audio that still contains the real drums.
"""
from __future__ import annotations

import importlib.util
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.pipeline.adt_postprocess import (  # noqa: E402
    downbeat_phase,
    notes_from_hits,
    regularize_beats,
    snap_time,
    snap_tolerance,
)

SR = 22050
BPM = 120.0
PERIOD = 60.0 / BPM  # 0.5 s


def _tone(freq: float, ms: float, amp: float, decay: float) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    t = np.arange(n) / SR
    return (amp * np.exp(-decay * t) * np.sin(2 * np.pi * freq * t)).astype(np.float64)


def _noise(ms: float, lo: float, hi: float, amp: float, decay: float, seed: int) -> np.ndarray:
    n = int(SR * ms / 1000.0)
    rng = np.random.default_rng(seed)
    spec = np.fft.rfft(rng.standard_normal(n))
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    spec[(freqs < lo) | (freqs >= hi)] *= 0.02
    y = np.fft.irfft(spec, n=n)
    env = np.exp(-decay * np.arange(n) / SR)
    return (amp * y * env).astype(np.float64)


def _mix(*parts: np.ndarray) -> np.ndarray:
    n = max(len(p) for p in parts)
    y = np.zeros(n, dtype=np.float64)
    for p in parts:
        y[: p.size] += p
    return y


def _place(buf: np.ndarray, sample: np.ndarray, t: float) -> None:
    i0 = int(t * SR)
    i1 = min(buf.size, i0 + sample.size)
    if i1 > i0:
        buf[i0:i1] += sample[: i1 - i0]


def _floor(weak_fundamental: bool = False) -> np.ndarray:
    fund = 0.28 if weak_fundamental else 0.9
    partial = 1.0 if weak_fundamental else 0.55
    return _mix(
        _tone(100.0, 160, fund, 5.5),
        _tone(200.0, 160, partial, 7.0),
        _tone(300.0, 140, 0.25, 9.0),
        _noise(6, 2000, 12000, 0.45, 90, seed=3),
        _tone(58.0, 40, 0.18, 20.0),
    )


def _kick() -> np.ndarray:
    return _mix(_tone(48.0, 110, 1.0, 12.0), _tone(90.0, 50, 0.2, 18.0))


def _hat() -> np.ndarray:
    return _noise(50, 7000, 14000, 0.55, 26, seed=1)


def _crash() -> np.ndarray:
    return _noise(420, 5000, 14000, 0.9, 5.5, seed=5)


def _snare() -> np.ndarray:
    return _mix(_noise(160, 180, 7000, 0.85, 12, seed=2), _tone(190.0, 160, 0.4, 9.0))


def _buf(seconds: float) -> np.ndarray:
    return np.zeros(int(seconds * SR), dtype=np.float64)


def _normalize(y: np.ndarray) -> np.ndarray:
    peak = float(np.max(np.abs(y))) + 1e-9
    return (y / peak * 0.85).astype(np.float64)


def _at(notes, bar, t, piece, tol=0.03) -> bool:
    return any(
        n["bar"] == bar and n["piece"] == piece and abs(n["t"] - t) <= tol for n in notes
    )


def _pieces_at(notes, bar, t, tol=0.03) -> set[str]:
    return {n["piece"] for n in notes if n["bar"] == bar and abs(n["t"] - t) <= tol}


def test_snap_tolerance_leaves_eighth_triplets():
    tol = snap_tolerance(PERIOD)
    gap = PERIOD / 12.0  # eighth triplet vs nearest 16th, in seconds
    assert tol < gap
    assert tol < 0.07  # the old fixed window
    origin = 0.0
    for k in (1, 2):
        triplet = k * PERIOD / 3.0
        assert snap_time(triplet, origin, PERIOD) == triplet
        nearest_16 = round(triplet / (PERIOD / 4.0)) * (PERIOD / 4.0)
        assert abs(triplet - nearest_16) > tol


def test_sloppy_sixteenth_still_snaps():
    late = 0.025  # 25 ms, inside the new window at 120 BPM, off a 16th
    assert abs(snap_time(late, 0.0, PERIOD) - 0.0) < 1e-9


def test_double_time_blip_does_not_rewrite_the_pulse():
    base = np.arange(0.0, 10.0, PERIOD)
    extra = np.array([4.25, 4.75, 5.25, 5.75])
    raw = np.sort(np.concatenate([base, extra]))
    _grid, period, _drift, origin = regularize_beats(raw, 10.0, BPM)
    assert 0.45 < period < 0.55
    assert abs(snap_time(4.5, origin, period) - 4.5) < 1e-3
    triplet = 4.0 + PERIOD / 3.0
    assert snap_time(triplet, origin, period) == triplet


def test_downbeat_tie_follows_the_phrase_not_beat_three():
    period = PERIOD
    grid = np.arange(0.0, 8.0, period)
    # Standard backbeat: kick on 0 and 2, snare on 1 and 3, scores of phase 0
    # and phase 2 match. Phrase starts at t=0, so phase 0 wins.
    hits = {
        "kick": [float(t) for t in grid if int(round(t / period)) % 4 in (0, 2)],
        "snare": [float(t) for t in grid if int(round(t / period)) % 4 in (1, 3)],
    }
    assert downbeat_phase(grid, hits, period) == 0
    # Same pattern, but the first drum is two beats later — that kick is beat 1.
    shifted = {k: [t + 2 * period for t in v] for k, v in hits.items()}
    assert downbeat_phase(grid, shifted, period) == 2


def test_weak_fundamental_floor_tom_is_not_tom_high():
    """Old argmax(60–350 Hz) reads the 200 Hz partial and emits Tom A."""
    y = _buf(1.5)
    _place(y, _floor(weak_fundamental=True), 0.2)
    notes, _meta = notes_from_hits(
        {"tom_mid": [0.2]},
        _normalize(y),
        SR,
        BPM,
    )
    pieces = {n["piece"] for n in notes}
    assert "tom_floor" in pieces
    assert "tom_high" not in pieces
    assert "tom_mid" not in pieces


def test_intro_stack_recovers_hat_and_keeps_floor():
    """Four-on-the-floor kick + floor + hat. ADTOF returned only kick and tom."""
    beats = [i * PERIOD for i in range(8)]
    y = _buf(4.5)
    for t in beats:
        _place(y, _mix(_kick(), _floor(), _hat()), t)
    notes, meta = notes_from_hits(
        {"kick": list(beats), "tom_mid": list(beats)},
        _normalize(y),
        SR,
        BPM,
    )
    for i in range(8):
        bar, t = divmod(i, 4)
        got = _pieces_at(notes, bar, float(t))
        assert "kick" in got, got
        assert "tom_floor" in got, got
        assert "hihat_closed" in got or "crash" in got, got
        assert "tom_mid" not in got and "tom_high" not in got
    assert sum(n["piece"] == "kick" for n in notes) == 8
    assert meta["recoveredMetal"] >= 4


def test_hat_candidate_below_default_threshold_is_kept_when_bright():
    beats = [0.0, PERIOD, 2 * PERIOD, 3 * PERIOD]
    y = _buf(2.5)
    for t in beats:
        _place(y, _mix(_kick(), _floor(), _hat()), t)
    notes, meta = notes_from_hits(
        {"kick": list(beats), "tom_mid": list(beats)},
        _normalize(y),
        SR,
        BPM,
        candidate_metal={"hihat_closed": list(beats)},
    )
    assert all(_at(notes, 0, float(i), "hihat_closed") or _at(notes, 0, float(i), "crash") for i in range(4))
    assert meta["metalCandidatesKept"] >= 1 or meta["recoveredMetal"] >= 1


def test_snare_does_not_become_a_hat_or_a_tom():
    y = _buf(2.0)
    _place(y, _snare(), 0.3)
    notes, _meta = notes_from_hits(
        {"snare": [0.3], "tom_mid": [0.3]},
        _normalize(y),
        SR,
        BPM,
        candidate_metal={"hihat_closed": [0.3], "crash": [0.3]},
    )
    pieces = {n["piece"] for n in notes}
    assert "snare" in pieces
    assert "tom_high" not in pieces
    assert "tom_mid" not in pieces
    assert "tom_floor" not in pieces
    assert "hihat_closed" not in pieces
    assert "crash" not in pieces
    assert "kick" not in pieces


def test_snare_section_keeps_kick_and_floor_and_drops_false_tom():
    """Chorus shape: kick+floor on 1 and 3, snare on 2 and 4, crash on every beat.

    ADTOF input mimics the failure: no kick, tom on every beat (the snare hits
    included), no cymbal.
    """
    y = _buf(2.6)
    kick_floor = [0.0, 2 * PERIOD]
    snares = [PERIOD, 3 * PERIOD]
    crashes = [i * PERIOD for i in range(4)]
    for t in kick_floor:
        _place(y, _mix(_kick(), _floor()), t)
    for t in snares:
        _place(y, _snare(), t)
    for t in crashes:
        _place(y, _crash(), t)
    notes, meta = notes_from_hits(
        {"snare": list(snares), "tom_mid": list(crashes)},
        _normalize(y),
        SR,
        BPM,
    )
    for t in (0.0, 2.0):
        got = _pieces_at(notes, 0, t)
        assert "kick" in got, got
        assert "tom_floor" in got, got
        assert "tom_high" not in got and "tom_mid" not in got
        assert "crash" in got or "hihat_closed" in got, got
    for t in (1.0, 3.0):
        got = _pieces_at(notes, 0, t)
        assert "snare" in got, got
        assert "tom_high" not in got and "tom_mid" not in got and "tom_floor" not in got
        assert "crash" in got or "hihat_closed" in got, got
    kicks = [n for n in notes if n["piece"] == "kick"]
    assert len(kicks) == 2, kicks
    assert meta["recoveredKicks"] >= 1


def test_floor_under_snare_stays_floor():
    y = _buf(1.5)
    _place(y, _mix(_kick(), _floor(), _snare()), 0.2)
    notes, _meta = notes_from_hits(
        {"snare": [0.2], "tom_mid": [0.2]},
        _normalize(y),
        SR,
        BPM,
    )
    pieces = {n["piece"] for n in notes}
    assert "tom_floor" in pieces
    assert "snare" in pieces
    assert "kick" in pieces
    assert "tom_high" not in pieces


def test_simultaneous_pieces_are_not_deduped():
    times = [0.0, PERIOD, 2 * PERIOD]
    y = _buf(2.2)
    for t in times:
        _place(y, _mix(_kick(), _floor(weak_fundamental=True), _snare(), _crash()), t)
    notes, _meta = notes_from_hits(
        {
            "kick": list(times),
            "snare": list(times),
            "tom_mid": list(times),
            "crash": list(times),
        },
        _normalize(y),
        SR,
        BPM,
    )
    for i, _t in enumerate(times):
        got = _pieces_at(notes, 0, float(i))
        assert {"kick", "snare", "tom_floor"} <= got, got
        assert "crash" in got or "ride" in got or "hihat_closed" in got


def test_quarter_crashes_stay_crash_and_eighth_rides_stay_ride():
    y = _buf(4.2)
    quarters = [i * PERIOD for i in range(8)]
    for t in quarters:
        _place(y, _crash(), t)
    notes, _meta = notes_from_hits({"crash": quarters}, _normalize(y), SR, BPM)
    pieces = {n["piece"] for n in notes}
    assert "crash" in pieces
    assert "ride" not in pieces

    y2 = _buf(4.2)
    eighths = [i * (PERIOD / 2.0) for i in range(16)]
    ping = _noise(40, 6000, 14000, 0.5, 30, seed=9)
    for t in eighths:
        _place(y2, ping, t)
    notes2, _meta2 = notes_from_hits({"crash": eighths}, _normalize(y2), SR, BPM)
    pieces2 = {n["piece"] for n in notes2}
    assert "ride" in pieces2
    assert "crash" not in pieces2


def test_triplet_fill_is_not_quantized_to_sixteenths():
    # One beat of eighth-note triplets, as kick times ADTOF already found.
    times = [0.0, PERIOD / 3.0, 2.0 * PERIOD / 3.0]
    y = _buf(1.2)
    for t in times:
        _place(y, _kick(), t)
    notes, _meta = notes_from_hits({"kick": times}, _normalize(y), SR, BPM)
    kicks = sorted(n["t"] for n in notes if n["piece"] == "kick" and n["bar"] == 0)
    assert len(kicks) == 3, kicks
    assert abs(kicks[1] - 0.333) < 0.02
    assert abs(kicks[2] - 0.667) < 0.02
    for t in kicks[1:]:
        assert abs(t - round(t / 0.25) * 0.25) > 0.04


def test_isolated_mid_tom_outlier_does_not_spawn_tom_m():
    """Many real floor toms plus one partial that HPS might still read high."""
    times = [i * PERIOD for i in range(8)]
    y = _buf(4.5)
    for t in times:
        _place(y, _floor(weak_fundamental=False), t)
    # A single brighter partial, still a floor tom.
    _place(y, _floor(weak_fundamental=True), times[3])
    notes, _meta = notes_from_hits({"tom_mid": list(times)}, _normalize(y), SR, BPM)
    counts: dict[str, int] = defaultdict(int)
    for n in notes:
        counts[n["piece"]] += 1
    assert counts["tom_floor"] >= 6
    assert counts.get("tom_mid", 0) == 0
    assert counts.get("tom_high", 0) == 0


def test_score_grid_marks_triplets_off_the_sixteenth():
    path = ROOT / "scripts" / "print_score_grid.py"
    spec = importlib.util.spec_from_file_location("print_score_grid", path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    text = mod.format_score_grid(
        {
            "title": "Demo",
            "bpm": 120,
            "timeSignature": [4, 4],
            "analysis": {"engine": "adtof"},
            "notes": [
                {"bar": 0, "t": 0.0, "piece": "kick"},
                {"bar": 0, "t": 0.333, "piece": "snare"},
                {"bar": 0, "t": 1.0, "piece": "tom_floor"},
            ],
        },
        0,
        None,
    )
    assert "engine=adtof" in text
    assert "Kick" in text and "Surdo" in text
    assert "fora da grade" in text
    assert "Caixa t=0.333" in text
