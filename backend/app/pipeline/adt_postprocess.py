"""
Post-process ADTOF onsets into the trainer's piece IDs and bar grid.

ADTOF (5 classes) already allows simultaneous hits — kick + snare + hat can all
fire. The mistakes on sparse rock grooves come from what we do *after* that:

- Tom pitch was the loudest FFT bin from the stick attack. A floor tom whose
  second harmonic is stronger than the fundamental, or a floor tom stacked with
  the snare, was labeled Tom M / Tom A. Harmonic-product pitch on the body,
  plus a veto when the "tom" is just the snare shell, fixes that.
- Hi-hat / crash often stay under ADTOF's thresholds when a loud tom or snare
  shares the frame. A bright, sustained high band (not the 5 ms stick click)
  puts the missing cymbal back. The same test rejects snare wires and tom clicks.
- Kick can drop out once the snare enters. A sub-bass onset with a fast decay
  and no kick already nearby is restored.
- Snapping to a 16th with a fixed 70 ms window pulls eighth-note triplets onto
  the 16th grid (at 120 BPM the triplet sits only ~42 ms from the nearest 16th)
  and then the de-dupe deletes one of the hits. The window now stays inside
  that gap, and de-dupe never merges different pieces.
- Beat tracking sometimes inserts a double-time blip when the snare enters.
  Snapping inside that short interval, then dividing by the global tempo,
  piles different hits onto one grid point. We snap to a single fitted pulse.
"""
from __future__ import annotations

from typing import Any

import numpy as np

# Same-piece hits closer than this after snapping are one hit. Different pieces
# at the same instant (kick + floor + hat) are kept.
_DEDUPE_S = 0.025
# Cap on 16th-note snap error. The musical cap is tighter at slow tempos so a
# triplet (T/12 away from the nearest 16th) is left alone. 70 ms was wider
# than that gap from ~90 BPM upward.
_SNAP_CAP_S = 0.035
_CANONICAL = (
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


def snap_tolerance(period_s: float) -> float:
    """Largest snap that still leaves an on-grid eighth-note triplet unmoved."""
    if period_s <= 0:
        return _SNAP_CAP_S
    triplet_gap = period_s / 12.0
    return float(min(_SNAP_CAP_S, 0.80 * triplet_gap))


def snap_time(t: float, origin: float, period_s: float) -> float:
    """Snap `t` to the 16th grid of a constant pulse. Triplets stay put."""
    if period_s <= 0:
        return float(t)
    step = period_s / 4.0
    tol = snap_tolerance(period_s)
    k = round((t - origin) / step)
    q = origin + k * step
    if abs(q - t) <= tol:
        return float(q)
    return float(t)


def regularize_beats(
    raw_beats,
    duration: float,
    bpm_hint: float = 120.0,
) -> tuple[np.ndarray, float, float, float]:
    """
    Fit one constant pulse and extend it across the whole file.

    Short gaps (a double-time blip around a snare) are dropped before the fit
    so they cannot become the local snap grid. Returns
    (beat_times, period_seconds, median_residual_seconds, origin_seconds).
    """
    hint = float(bpm_hint) if bpm_hint and bpm_hint > 0 else 120.0
    fallback_t = 60.0 / hint
    raw = np.asarray(raw_beats, dtype=float).reshape(-1)
    raw = raw[np.isfinite(raw)]
    raw = np.unique(np.round(raw, 4))
    raw.sort()

    def _grid(origin: float, period: float) -> np.ndarray:
        origin = float(origin % period)
        n = int(np.ceil(max(0.0, duration - origin) / period)) + 2
        return origin + np.arange(max(n, 1)) * period

    if raw.size < 4 or duration <= 0:
        return _grid(0.0, fallback_t), fallback_t, 0.0, 0.0

    diffs = np.diff(raw)
    diffs = diffs[diffs > 1e-3]
    if diffs.size == 0:
        return _grid(0.0, fallback_t), fallback_t, 0.0, 0.0
    med = float(np.median(diffs))
    cleaned = [float(raw[0])]
    for t in raw[1:]:
        if t - cleaned[-1] < 0.62 * med:
            continue
        cleaned.append(float(t))
    beats = np.asarray(cleaned, dtype=float)
    if beats.size < 4:
        beats = raw
    step_med = float(np.median(np.diff(beats)))
    if step_med <= 1e-3:
        return _grid(0.0, fallback_t), fallback_t, 0.0, 0.0
    k = np.round((beats - beats[0]) / step_med)
    if np.unique(k).size < 2:
        period, intercept = step_med, float(beats[0])
    else:
        period, intercept = (float(v) for v in np.polyfit(k, beats, 1))
    if not np.isfinite(period) or period < 0.25 or period > 1.6:
        period, intercept = fallback_t, float(beats[0])
    resid = beats - (intercept + k * period)
    drift = float(np.median(np.abs(resid)))
    # intercept is the time of k == 0. Fold it into [0, period).
    origin = float(intercept - np.floor(intercept / period) * period)
    if origin < 0:
        origin += period
    return _grid(origin, period), float(period), drift, origin


def downbeat_phase(grid, hits: dict[str, list[float]], period_s: float) -> int:
    """
    Beat phase 0..3 whose downbeats best match kick on 1/3 and snare on 2/4.

    Kick-on-every-beat (no snare) ties all four phases, and a normal backbeat
    ties phase 0 with phase 2 because beats 1 and 3 are symmetric. A phrase
    start — the first kick/tom/snare, or the same after a gap of two beats —
    breaks that tie. Hats are not anchors: a pickup chick would rotate the chart.
    """
    grid = np.asarray(grid, dtype=float).reshape(-1)
    if grid.size == 0:
        return 0

    def near(times: list[float]) -> np.ndarray:
        if not times:
            return np.zeros(grid.size, dtype=bool)
        t = np.asarray(sorted(times), dtype=float)
        if t.size == 1:
            return np.abs(grid - t[0]) < 0.06
        idx = np.clip(np.searchsorted(t, grid), 1, t.size - 1)
        return np.minimum(np.abs(t[idx] - grid), np.abs(t[idx - 1] - grid)) < 0.06

    kick = near(list(hits.get("kick", [])))
    snare = near(list(hits.get("snare", [])))
    scores: list[float] = []
    idx = np.arange(grid.size)
    for p in range(4):
        pos = (idx - p) % 4
        on_down = (pos == 0) | (pos == 2)
        on_back = (pos == 1) | (pos == 3)
        scores.append(
            float(
                kick[on_down].sum()
                + snare[on_back].sum()
                - 0.5 * kick[on_back].sum()
                - 0.5 * snare[on_down].sum()
            )
        )
    ordered = sorted(scores, reverse=True)
    margin = ordered[0] - ordered[1]
    best = int(np.argmax(scores))
    if margin > max(2.0, 0.04 * grid.size):
        return best

    anchor_keys = ("kick", "snare", "tom_floor", "tom_mid", "tom_high")
    times = sorted(t for key in anchor_keys for t in hits.get(key, []))
    if not times:
        times = sorted(t for key, vals in hits.items() if key in _CANONICAL for t in vals)
    anchors: list[float] = []
    if times:
        anchors.append(times[0])
        gap = 2.0 * period_s if period_s > 0 else 1.0
        for prev, nxt in zip(times, times[1:]):
            if nxt - prev > gap:
                anchors.append(nxt)
    bonus = [0.0, 0.0, 0.0, 0.0]
    for a in anchors:
        i = int(np.argmin(np.abs(grid - a)))
        if abs(float(grid[i]) - a) > 0.07:
            continue
        for p in range(4):
            if (i - p) % 4 == 0:
                bonus[p] += 5.0
    return int(np.argmax([scores[p] + bonus[p] for p in range(4)]))


def _stft_band(
    y: np.ndarray,
    sr: int,
    lo: float,
    hi: float,
    n_fft: int,
    hop: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Band energy at frame centers.

    The signal is padded by half a window so a hit at t=0 is the center of the
    first frame (no tens-of-ms pre-ring from a whole-file brickwall, and no
    dead zone before the first full window).
    """
    if y.size < 32 or hi <= lo:
        return np.zeros(1), np.zeros(1)
    n_fft = min(n_fft, max(32, y.size | 1))
    hop = max(1, min(hop, n_fft // 2))
    pad = n_fft // 2
    yp = np.pad(y, (pad, pad))
    window = np.hanning(n_fft)
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    mask = (freqs >= lo) & (freqs < hi)
    if not np.any(mask) or yp.size < n_fft:
        return np.zeros(1), np.zeros(1)
    n = 1 + (yp.size - n_fft) // hop
    env = np.empty(n, dtype=np.float64)
    for start in range(0, n, 256):
        m = min(256, n - start)
        frames = np.empty((m, n_fft), dtype=np.float64)
        for i in range(m):
            a = (start + i) * hop
            frames[i] = yp[a : a + n_fft]
        spec = np.abs(np.fft.rfft(frames * window, axis=1))
        env[start : start + m] = np.sqrt(np.mean(spec[:, mask] ** 2, axis=1) + 1e-18)
    times = np.arange(n) * hop / float(sr)
    return times, env


def _env_span(times: np.ndarray, env: np.ndarray, t0: float, t1: float) -> float:
    if times.size == 0:
        return 0.0
    i0 = int(np.searchsorted(times, t0))
    i1 = int(np.searchsorted(times, t1))
    if i1 <= i0:
        i1 = min(int(times.size), max(i0 + 1, 1))
        i0 = max(0, i1 - 1)
    seg = env[i0:i1]
    if seg.size == 0:
        return 0.0
    return float(np.sqrt(np.mean(seg * seg) + 1e-18))


def _env_peaks(times: np.ndarray, env: np.ndarray, min_sep_s: float, rel: float) -> list[float]:
    if env.size < 2:
        return []
    med = float(np.median(env))
    p95 = float(np.percentile(env, 95))
    thresh = max(rel * med, 0.22 * p95, 1e-8)
    peaks: list[float] = []
    last = -1e9

    def _emit(i: int) -> None:
        nonlocal last
        t = float(times[i])
        if peaks and t - last < min_sep_s:
            return
        peaks.append(t)
        last = t

    if env[0] >= thresh and (env.size == 1 or env[0] >= env[1]):
        _emit(0)
    for i in range(1, env.size - 1):
        if env[i] >= thresh and env[i] >= env[i - 1] and env[i] >= env[i + 1]:
            _emit(i)
    return peaks


def _sub_balance(y: np.ndarray, sr: int, t: float) -> tuple[float, float]:
    """(sub/body, sub/total) on a short slice. Kills hat-only false kicks,
    where both bands are numerical dust and the ratio looks huge."""
    n = int(0.06 * sr)
    a = max(0, int(t * sr) - n // 5)
    seg = y[a : a + n]
    if seg.size < 32:
        return 0.0, 0.0
    if seg.size < n:
        seg = np.pad(seg, (0, n - seg.size))
    spec = np.abs(np.fft.rfft(seg * np.hanning(seg.size)))
    freqs = np.fft.rfftfreq(seg.size, d=1.0 / sr)

    def band(lo: float, hi: float) -> float:
        m = (freqs >= lo) & (freqs < hi)
        return float(spec[m].sum())

    sub = band(30.0, 70.0)
    body = band(85.0, 180.0)
    total = float(spec.sum()) + 1e-12
    return sub / (body + 1e-12), sub / total


def _near(t: float, times: list[float] | np.ndarray, tol: float) -> bool:
    if len(times) == 0:
        return False
    arr = times if isinstance(times, np.ndarray) else np.asarray(times, dtype=float)
    i = int(np.searchsorted(arr, t))
    for j in (i - 1, i):
        if 0 <= j < arr.size and abs(float(arr[j]) - t) <= tol:
            return True
    return False


def _tom_measure(y: np.ndarray, sr: int, t: float) -> tuple[float, float] | None:
    """Harmonic-product fundamental and peak-to-median ratio on the tom body.

    The window starts 16 ms after the attack so the stick click and the snare
    crack do not set the pitch. HPS reinforces the fundamental when a partial
    is louder — the failure mode of argmax(60–350 Hz).
    """
    a = int((t + 0.016) * sr)
    n = int(0.090 * sr)
    if a < 0 or a + n // 2 > y.size or n < 64:
        return None
    seg = y[a : a + n]
    if seg.size < n:
        seg = np.pad(seg, (0, n - seg.size))
    spec = np.abs(np.fft.rfft(seg * np.hanning(seg.size)))
    freqs = np.fft.rfftfreq(seg.size, d=1.0 / sr)
    logsp = np.log1p(spec)
    hps = logsp.copy()
    for h in (2, 3):
        dec = logsp[::h]
        m = min(hps.size, dec.size)
        hps[:m] += dec[:m]
    band = np.where((freqs >= 65.0) & (freqs <= 320.0))[0]
    if band.size == 0:
        return None
    sl = spec[band]
    pmr = float(sl.max() / (np.median(sl) + 1e-12))
    f0 = float(freqs[int(band[int(np.argmax(hps[band]))])])
    return f0, pmr


def _keep_tom(f0: float, pmr: float, near_snare: bool) -> bool:
    # Below ~80 Hz is kick territory (a kick false-positive on the tom class).
    if f0 < 78.0 or pmr < 6.0:
        return False
    if not near_snare:
        return True
    # Snare shell is a noisy peak around 160–220 Hz. A real floor tom under the
    # snare still shows a low fundamental; a real high tom is much more tonal
    # than the shell.
    if f0 < 155.0 and pmr >= 8.0:
        return True
    if pmr >= 25.0:
        return True
    return False


def _piece_for_pitch(f0: float) -> str:
    if f0 < 142.0:
        return "tom_floor"
    if f0 < 205.0:
        return "tom_mid"
    return "tom_high"


def _assign_tom_groups(pairs: list[tuple[float, float]]) -> dict[str, list[float]]:
    """Map (time, f0) to floor/mid/high.

    A pitch class needs three hits and a clear gap before it splits off, so one
    harmonic mis-read cannot become a stray Tom M. Anything farther than a
    minor seventh from the song's median tom and alone stays on its own pitch
    (a real high-tom accent).
    """
    out: dict[str, list[float]] = {"tom_floor": [], "tom_mid": [], "tom_high": []}
    if not pairs:
        return out
    median = float(np.median([f for _, f in pairs]))
    if median <= 1.0:
        for t, f0 in pairs:
            out[_piece_for_pitch(f0)].append(t)
        return out

    core: list[tuple[float, float]] = []
    other: list[tuple[float, float]] = []
    for t, f0 in pairs:
        ratio = f0 / median
        if 0.78 <= ratio <= 1.32:
            core.append((t, f0))
        else:
            other.append((t, f0))

    high = [(t, f) for t, f in other if f > median]
    low = [(t, f) for t, f in other if f <= median]
    folded_high: list[tuple[float, float]] = []
    kept_high: list[tuple[float, float]] = []
    if len(high) >= 3 and min(f for _, f in high) / median >= 1.38:
        kept_high = high
    else:
        for item in high:
            if item[1] / median < 1.75:
                folded_high.append(item)
            else:
                kept_high.append(item)
    folded_low: list[tuple[float, float]] = []
    kept_low: list[tuple[float, float]] = []
    if len(low) >= 3 and median / max(f for _, f in low) >= 1.38:
        kept_low = low
    else:
        for item in low:
            if median / item[1] < 1.75:
                folded_low.append(item)
            else:
                kept_low.append(item)

    groups: list[list[tuple[float, float]]] = []
    main = core + folded_high + folded_low
    if main:
        groups.append(main)
    if kept_high:
        groups.append(kept_high)
    if kept_low:
        groups.append(kept_low)
    for group in groups:
        piece = _piece_for_pitch(float(np.median([f for _, f in group])))
        for t, _f in group:
            out[piece].append(t)
    for key in out:
        out[key].sort()
    return out


def _split_toms(
    tom_times: list[float],
    y: np.ndarray,
    sr: int,
    snares: list[float],
) -> tuple[dict[str, list[float]], int]:
    sn = np.asarray(sorted(snares), dtype=float)
    pairs: list[tuple[float, float]] = []
    vetoed = 0
    for t in tom_times:
        measured = _tom_measure(y, sr, t)
        if measured is None:
            vetoed += 1
            continue
        f0, pmr = measured
        if not _keep_tom(f0, pmr, _near(t, sn, 0.045)):
            vetoed += 1
            continue
        pairs.append((t, f0))
    return _assign_tom_groups(pairs), vetoed


def _metal_kind(
    bright: tuple[np.ndarray, np.ndarray],
    mid: tuple[np.ndarray, np.ndarray],
    t: float,
) -> str | None:
    """'hihat_closed', 'crash', or None.

    A hat or crash is bright above 8 kHz next to the 250–2500 Hz band. Snare
    wires and tom stick-clicks are the other way around. A long bright tail is
    a crash; a short one is a closed hat or pedal chick.
    """
    late = _env_span(bright[0], bright[1], t - 0.01, t + 0.045)
    mid_r = _env_span(mid[0], mid[1], t - 0.01, t + 0.045)
    if late <= 1e-8 or late / (mid_r + 1e-12) < 0.16:
        return None
    sustain = _env_span(bright[0], bright[1], t + 0.08, t + 0.22)
    if sustain >= 0.35 * late:
        return "crash"
    return "hihat_closed"


def _assign_cymbals(
    times: list[float],
    bright: tuple[np.ndarray, np.ndarray],
    period_s: float,
) -> tuple[list[float], list[float]]:
    """Quarter-note (or wider) cymbals stay crash. Short, dense ones are ride.

    The old rule called anything within 1.05 beats of its neighbors a ride, so
    a crash on every beat — the usual rock chorus — became a ride.
    """
    crashes: list[float] = []
    rides: list[float] = []
    if not times:
        return crashes, rides
    ordered = sorted(times)
    dense_gap = 0.72 * period_s if period_s > 0 else 0.36
    for i, t in enumerate(ordered):
        neighbors = []
        if i:
            neighbors.append(abs(t - ordered[i - 1]))
        if i + 1 < len(ordered):
            neighbors.append(abs(ordered[i + 1] - t))
        nearest = min(neighbors) if neighbors else dense_gap + 1.0
        late = _env_span(bright[0], bright[1], t - 0.01, t + 0.045)
        sustain = _env_span(bright[0], bright[1], t + 0.08, t + 0.22)
        sus_ratio = sustain / late if late > 1e-8 else 0.0
        if nearest < dense_gap and sus_ratio < 0.35:
            rides.append(t)
        else:
            crashes.append(t)
    return crashes, rides


def _recover_kicks(
    y: np.ndarray,
    sr: int,
    existing: list[float],
    sub: tuple[np.ndarray, np.ndarray],
    body: tuple[np.ndarray, np.ndarray],
) -> tuple[list[float], int]:
    """Add kick onsets ADTOF missed.

    Needs a real 30–70 Hz share of the slice (not a hat's empty low end) and
    that band has to beat the floor-tom body. Quiet ghosts of a louder kick
    in the same stem are dropped.
    """
    found = _env_peaks(sub[0], sub[1], min_sep_s=0.09, rel=4.5)
    measured: list[tuple[float, float, float, float]] = []
    for t in found:
        sub_r = _env_span(sub[0], sub[1], t - 0.02, t + 0.05)
        body_r = _env_span(body[0], body[1], t - 0.02, t + 0.05)
        ratio, share = _sub_balance(y, sr, t)
        measured.append((t, sub_r, ratio, share))
    sub_max = max((row[1] for row in measured), default=0.0)
    out = sorted(existing)
    added = 0
    for t, sub_r, ratio, share in measured:
        if _near(t, out, 0.05):
            continue
        if sub_max <= 0 or sub_r < 0.45 * sub_max:
            continue
        # share is sub/total. A hat's low end is ~0; a kick under a crash is
        # only a few percent of the slice but still a real sub thump.
        if ratio < 0.95 or share < 0.025:
            continue
        out.append(t)
        added += 1
    out.sort()
    return out, added


def postprocess_hits(
    hits: dict[str, list[float]],
    y: np.ndarray,
    sr: int,
    period_s: float,
    candidate_metal: dict[str, list[float]] | None = None,
) -> tuple[dict[str, list[float]], dict[str, int]]:
    """
    Turn raw ADTOF hit times into canonical pieces.

    `hits` uses ADTOF's tom class under ``tom_mid`` (and may already contain
    kick / snare / hihat_closed / crash). ``candidate_metal`` holds extra hat
    and cymbal times from a lower peak-picker threshold; they are kept only
    when the audio actually has a cymbal.
    """
    y = np.asarray(y, dtype=np.float64)
    stats = {"tomVetoed": 0, "recoveredKicks": 0, "recoveredMetal": 0, "metalCandidatesKept": 0}

    def _sorted(key: str) -> list[float]:
        return sorted(float(t) for t in hits.get(key, []))

    snares = _sorted("snare")
    kicks = _sorted("kick")
    hats = _sorted("hihat_closed")
    opens = _sorted("hihat_open")
    cymbals = _sorted("crash")
    tom_times: list[float] = []
    for key in ("tom_mid", "tom_high", "tom_floor"):
        tom_times.extend(_sorted(key))
    tom_times.sort()

    toms, vetoed = _split_toms(tom_times, y, sr, snares)
    stats["tomVetoed"] = vetoed

    nyquist = sr / 2.0 - 50.0
    sub = _stft_band(y, sr, 30.0, 70.0, n_fft=2048, hop=128)
    body = _stft_band(y, sr, 85.0, 180.0, n_fft=2048, hop=128)
    bright = _stft_band(y, sr, 8000.0, min(14000.0, nyquist), n_fft=512, hop=128)
    mid = _stft_band(y, sr, 250.0, 2500.0, n_fft=1024, hop=128)

    kicks, n_kick = _recover_kicks(y, sr, kicks, sub, body)
    stats["recoveredKicks"] = n_kick

    trusted: list[float] = sorted(hats + opens + cymbals)

    def _consider(t: float, from_candidate: bool) -> None:
        if _near(t, trusted, 0.05):
            return
        kind = _metal_kind(bright, mid, t)
        if kind is None:
            return
        if kind == "hihat_closed":
            hats.append(t)
        else:
            cymbals.append(t)
        trusted.append(t)
        if from_candidate:
            stats["metalCandidatesKept"] += 1
        else:
            stats["recoveredMetal"] += 1

    if candidate_metal:
        extra = []
        for key in ("hihat_closed", "hihat_open", "crash", "ride"):
            extra.extend(float(t) for t in candidate_metal.get(key, []))
        for t in sorted(extra):
            _consider(t, True)

    for t in _env_peaks(bright[0], bright[1], min_sep_s=0.08, rel=4.5):
        _consider(t, False)

    crashes, rides = _assign_cymbals(cymbals, bright, period_s)
    result = {
        "kick": kicks,
        "snare": snares,
        "hihat_closed": sorted(hats),
        "hihat_open": opens,
        "tom_high": toms["tom_high"],
        "ride": rides,
        "tom_mid": toms["tom_mid"],
        "crash": crashes,
        "tom_floor": toms["tom_floor"],
    }
    return result, stats


def _materialize_notes(
    hits: dict[str, list[float]],
    y: np.ndarray,
    sr: int,
    origin: float,
    period_s: float,
    pad_s: float,
) -> list[dict[str, Any]]:
    if y.size == 0 or period_s <= 0:
        return []
    # Coarse RMS for velocity. One envelope for every piece at that instant is
    # enough — the frontend only uses vel as dynamics, not as a classifier.
    hop = 256
    n = max(1, y.size // hop)
    env = np.empty(n, dtype=np.float64)
    for i in range(n):
        seg = y[i * hop : (i + 1) * hop]
        env[i] = float(np.sqrt(np.mean(seg * seg) + 1e-12)) if seg.size else 0.0
    ref = float(np.percentile(env, 99)) + 1e-9

    drafted: list[tuple[str, float, float, int]] = []
    for piece in _CANONICAL:
        for t_sec in hits.get(piece, []):
            snapped = snap_time(float(t_sec), origin, period_s)
            drafted.append((piece, snapped, float(t_sec), 0))
    drafted.sort(key=lambda row: (row[0], row[1]))
    kept: list[tuple[str, float, float]] = []
    last: dict[str, float] = {}
    for piece, snapped, raw, _ in drafted:
        prev = last.get(piece)
        if prev is not None and abs(snapped - prev) <= _DEDUPE_S:
            continue
        last[piece] = snapped
        fr = min(n - 1, max(0, int(raw * sr / hop)))
        vel = int(np.clip(50 + 77 * env[fr : fr + 4].max() / ref, 40, 127))
        kept.append((piece, snapped, vel))

    notes: list[dict[str, Any]] = []
    for piece, snapped, vel in kept:
        beat = (snapped + pad_s) / period_s
        if beat < -0.02:
            continue
        if beat < 0:
            beat = 0.0
        bar = int(beat // 4)
        t = beat - bar * 4
        if t >= 3.999:
            bar += 1
            t = 0.0
        notes.append({"bar": bar, "t": round(float(t), 3), "piece": piece, "vel": vel})
    notes.sort(key=lambda n: (n["bar"], n["t"], n["piece"]))
    return notes


def notes_from_hits(
    hits: dict[str, list[float]],
    y: np.ndarray,
    sr: int,
    bpm_hint: float,
    raw_beats=None,
    candidate_metal: dict[str, list[float]] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Full grid + piece cleanup. No model call and no audio-file padding."""
    y = np.asarray(y, dtype=np.float64)
    duration = float(y.size) / float(sr) if sr else 0.0
    if raw_beats is None:
        grid, period, drift, origin = regularize_beats([], duration, bpm_hint)
    else:
        grid, period, drift, origin = regularize_beats(raw_beats, duration, bpm_hint)
    processed, stats = postprocess_hits(hits, y, sr, period, candidate_metal=candidate_metal)
    phase = downbeat_phase(grid, processed, period)
    first_down = float(origin + phase * period)
    bar_s = 4.0 * period
    pad = float((-first_down) % bar_s) if bar_s > 0 else 0.0
    notes = _materialize_notes(processed, y, sr, origin, period, pad)
    meta = {
        "bpm": round(60.0 / period, 2) if period > 0 else round(float(bpm_hint or 120.0), 2),
        "audioPadSec": round(pad, 4),
        "firstDownbeatSec": round(first_down, 4),
        "beatDriftMedianSec": round(drift, 4),
        "snapToleranceSec": round(snap_tolerance(period), 4),
        "downbeatPhase": phase,
        **stats,
    }
    return notes, meta
