from __future__ import annotations

import json
import shutil
import wave
from pathlib import Path
from typing import Any, Callable

from ..config import FIXTURES_ROOT, STORAGE_URL_PREFIX


Progress = Callable[[str, float], None]


def _write_silent_wav(path: Path, seconds: float = 2.0, sr: int = 22050) -> None:
    n = int(seconds * sr)
    with wave.open(str(path), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(b"\x00\x00" * n)


def build_sample_score(title: str = "Fixture: Groove Demo") -> dict[str, Any]:
    """Hand-authored score matching the shared JSON contract (no Demucs needed)."""

    def n(bar: int, t: float, piece: str, vel: int = 100) -> dict[str, Any]:
        return {"bar": bar, "t": t, "piece": piece, "vel": vel}

    def groove(bar: int) -> list[dict[str, Any]]:
        notes = [n(bar, i * 0.5, "hihat_closed", 90 if i % 2 == 0 else 70) for i in range(8)]
        notes += [n(bar, 0, "kick", 110), n(bar, 2, "kick", 105)]
        notes += [n(bar, 1, "snare", 112), n(bar, 3, "snare", 112)]
        return notes

    def fill(bar: int) -> list[dict[str, Any]]:
        return [
            n(bar, 0, "snare", 100),
            n(bar, 0.5, "tom_high", 105),
            n(bar, 1, "tom_mid", 108),
            n(bar, 1.5, "tom_floor", 110),
            n(bar, 2, "snare", 112),
            n(bar, 2.5, "tom_high", 100),
            n(bar, 3, "tom_floor", 115),
            n(bar, 3.5, "crash", 120),
            n(bar, 3.5, "kick", 120),
        ]

    return {
        "version": 1,
        "title": title,
        "bpm": 108,
        "timeSignature": [4, 4],
        "audio": {
            "drums": None,
            "backing": None,
            "bass": None,
            "other": None,
            "vocals": None,
        },
        "sections": [
            {"id": "verse", "name": "Groove Verso", "startBar": 0, "barCount": 3, "kind": "groove"},
            {"id": "fill", "name": "Virada", "startBar": 3, "barCount": 1, "kind": "fill"},
        ],
        "notes": [*groove(0), *groove(1), *groove(2), *fill(3)],
    }


def ensure_repo_fixture_files() -> Path:
    """Persist a copy under backend/fixtures/ for inspection / offline demos."""
    score_path = FIXTURES_ROOT / "sample_score.json"
    drums = FIXTURES_ROOT / "drums.wav"
    backing = FIXTURES_ROOT / "drumless.wav"
    if not score_path.exists():
        score = build_sample_score()
        score_path.write_text(json.dumps(score, indent=2), encoding="utf-8")
    if not drums.exists():
        _write_silent_wav(drums, seconds=2.0)
    if not backing.exists():
        _write_silent_wav(backing, seconds=2.0)
    return score_path


def materialize_fixture_job(job_dir: Path, job_id: str, title: str | None, progress: Progress) -> dict[str, Any]:
    progress("fixture", 0.1)
    ensure_repo_fixture_files()
    job_dir.mkdir(parents=True, exist_ok=True)

    drums_dst = job_dir / "drums.wav"
    backing_dst = job_dir / "drumless.mp3"
    score_dst = job_dir / "score.json"

    shutil.copyfile(FIXTURES_ROOT / "drums.wav", drums_dst)
    # Silent accompaniment stems so the Mixer (Ouvir/Solo) can exercise all four buses.
    for stem in ("bass", "other", "vocals"):
        dst = job_dir / f"{stem}.wav"
        if not dst.exists():
            _write_silent_wav(dst, seconds=2.0)
    # Prefer mp3 name in contract; copy wav then rename via ffmpeg if available, else keep wav URL.
    src_back = FIXTURES_ROOT / "drumless.wav"
    try:
        import subprocess

        subprocess.run(
            ["ffmpeg", "-y", "-i", str(src_back), "-codec:a", "libmp3lame", "-q:a", "4", str(backing_dst)],
            check=True,
            capture_output=True,
        )
        backing_name = "drumless.mp3"
    except Exception:
        backing_dst = job_dir / "drumless.wav"
        shutil.copyfile(src_back, backing_dst)
        backing_name = "drumless.wav"

    progress("score", 0.7)
    score = build_sample_score(title or "Fixture: Groove Demo")
    score["audio"] = {
        "drums": f"{STORAGE_URL_PREFIX}/{job_id}/drums.wav",
        "backing": f"{STORAGE_URL_PREFIX}/{job_id}/{backing_name}",
        "bass": f"{STORAGE_URL_PREFIX}/{job_id}/bass.wav",
        "other": f"{STORAGE_URL_PREFIX}/{job_id}/other.wav",
        "vocals": f"{STORAGE_URL_PREFIX}/{job_id}/vocals.wav",
    }
    score_dst.write_text(json.dumps(score, indent=2), encoding="utf-8")
    progress("done", 1.0)
    return score
