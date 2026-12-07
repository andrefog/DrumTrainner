from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path
from typing import Callable


Progress = Callable[[str, float], None]


def _ffmpeg_to_mp3(wav_path: Path, mp3_path: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(wav_path), "-codec:a", "libmp3lame", "-q:a", "4", str(mp3_path)],
        check=True,
        capture_output=True,
    )


def separate_demucs(source: Path, job_dir: Path, progress: Progress) -> tuple[Path, Path]:
    """Run Demucs htdemucs → drums.wav + drumless.mp3 under job_dir."""
    progress("demucs", 0.3)
    try:
        import demucs  # noqa: F401
    except ImportError as exc:
        raise RuntimeError(
            "Demucs is not installed. pip install -r requirements-demucs.txt "
            "(first run also downloads htdemucs weights)."
        ) from exc

    out_root = job_dir / "demucs_out"
    if out_root.exists():
        shutil.rmtree(out_root)
    out_root.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable,
        "-m",
        "demucs",
        "-n",
        "htdemucs",
        "--two-stems=drums",
        "-o",
        str(out_root),
        str(source),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"Demucs failed: {proc.stderr[-2000:] or proc.stdout[-2000:]}")

    # demucs layout: out_root/htdemucs/<track>/{drums,no_drums}.wav
    stems = list(out_root.rglob("drums.wav"))
    others = list(out_root.rglob("no_drums.wav"))
    if not stems or not others:
        raise RuntimeError("Demucs finished but drums/no_drums stems were not found")

    drums_dst = job_dir / "drums.wav"
    no_drums_wav = job_dir / "no_drums.wav"
    drumless_mp3 = job_dir / "drumless.mp3"
    shutil.copyfile(stems[0], drums_dst)
    shutil.copyfile(others[0], no_drums_wav)
    progress("export", 0.55)
    _ffmpeg_to_mp3(no_drums_wav, drumless_mp3)
    progress("demucs", 0.6)
    return drums_dst, drumless_mp3


def separate_passthrough(source: Path, job_dir: Path, progress: Progress) -> tuple[Path, Path]:
    """
    Fallback when Demucs is unavailable: treat the source as the drum stem and
    emit a near-silent backing track so the JSON contract still has audio URLs.
    """
    progress("separate-fallback", 0.35)
    job_dir.mkdir(parents=True, exist_ok=True)
    drums_dst = job_dir / "drums.wav"
    drumless_mp3 = job_dir / "drumless.mp3"

    # Normalize source to wav via ffmpeg
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(source), "-ac", "1", "-ar", "44100", str(drums_dst)],
        check=True,
        capture_output=True,
    )
    # Silent backing placeholder (same duration)
    silent = job_dir / "_silent.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(drums_dst), "-af", "volume=0", str(silent)],
        check=True,
        capture_output=True,
    )
    _ffmpeg_to_mp3(silent, drumless_mp3)
    silent.unlink(missing_ok=True)
    progress("separate-fallback", 0.55)
    return drums_dst, drumless_mp3
