from __future__ import annotations

import io
import os
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Callable

from .capabilities import has_module, separation_service_url


Progress = Callable[[str, float], None]

STEM_NAMES = ("drums", "bass", "other", "vocals")


def _ffmpeg_to_mp3(wav_path: Path, mp3_path: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(wav_path), "-codec:a", "libmp3lame", "-q:a", "4", str(mp3_path)],
        check=True,
        capture_output=True,
    )


def _mix_drumless(job_dir: Path, stems: dict[str, Path]) -> Path:
    """Mix bass + other + vocals → drumless.mp3 (accompaniment without drums)."""
    drumless_wav = job_dir / "drumless.wav"
    drumless_mp3 = job_dir / "drumless.mp3"
    inputs = [stems["bass"], stems["other"], stems["vocals"]]
    cmd = ["ffmpeg", "-y"]
    for p in inputs:
        cmd += ["-i", str(p)]
    filter_complex = (
        f"amix=inputs={len(inputs)}:duration=longest:dropout_transition=0:normalize=0"
    )
    cmd += ["-filter_complex", filter_complex, "-ac", "2", str(drumless_wav)]
    subprocess.run(cmd, check=True, capture_output=True)
    _ffmpeg_to_mp3(drumless_wav, drumless_mp3)
    drumless_wav.unlink(missing_ok=True)
    return drumless_mp3


def _copy_stems_from_demucs_tree(out_root: Path, job_dir: Path) -> dict[str, Path]:
    """Locate htdemucs/{track}/{stem}.wav and copy into job_dir as {stem}.wav."""
    stems: dict[str, Path] = {}
    for name in STEM_NAMES:
        matches = list(out_root.rglob(f"{name}.wav"))
        if not matches:
            raise RuntimeError(f"Demucs finished but stem '{name}.wav' was not found under {out_root}")
        dst = job_dir / f"{name}.wav"
        shutil.copyfile(matches[0], dst)
        stems[name] = dst
    return stems


def separate_demucs_local(source: Path, job_dir: Path, progress: Progress) -> dict[str, Path]:
    """Run Demucs htdemucs → drums/bass/other/vocals + drumless.mp3 under job_dir."""
    progress("demucs", 0.28)
    if not has_module("demucs"):
        raise RuntimeError(
            "Demucs is not installed. See README Windows/Demucs install, "
            "or start the Docker separation service (SEPARATION_SERVICE_URL)."
        )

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
        "-o",
        str(out_root),
        str(source),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"Demucs failed: {proc.stderr[-2000:] or proc.stdout[-2000:]}")

    progress("export", 0.52)
    stems = _copy_stems_from_demucs_tree(out_root, job_dir)
    drumless = _mix_drumless(job_dir, stems)
    stems["backing"] = drumless
    progress("demucs", 0.6)
    return stems


def _extract_stems_zip(data: bytes, job_dir: Path) -> dict[str, Path]:
    stems: dict[str, Path] = {}
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        names = set(zf.namelist())
        for stem in STEM_NAMES:
            arc = f"{stem}.wav"
            if arc not in names:
                raise RuntimeError(f"Separation zip missing {arc}")
            dst = job_dir / arc
            with zf.open(arc) as src, dst.open("wb") as out:
                shutil.copyfileobj(src, out)
            stems[stem] = dst
    return stems


def separate_via_service(source: Path, job_dir: Path, progress: Progress) -> dict[str, Path]:
    """POST source audio to SEPARATION_SERVICE_URL; expect a ZIP of stem WAVs."""
    base = separation_service_url()
    if not base:
        raise RuntimeError("Separation service URL is not configured")

    progress("demucs-service", 0.28)
    endpoint = f"{base.rstrip('/')}/separate"
    timeout = float(os.environ.get("SEPARATION_TIMEOUT", "3600"))

    curl = shutil.which("curl")
    if curl:
        cmd = [
            curl,
            "-sS",
            "-X",
            "POST",
            "-F",
            f"file=@{source}",
            "--max-time",
            str(int(timeout)),
            endpoint,
        ]
        proc = subprocess.run(cmd, capture_output=True)
        if proc.returncode != 0:
            err = (proc.stderr or b"").decode("utf-8", errors="replace")[-1500:]
            raise RuntimeError(f"Separation service curl failed: {err}")
        data = proc.stdout
        if data[:2] != b"PK":
            text = data[:800].decode("utf-8", errors="replace")
            raise RuntimeError(f"Separation service did not return a ZIP: {text}")
    else:
        boundary = "----DrumTrainnerBoundary7MA4YWxkTrZu0gW"
        body = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{source.name}"\r\n'
            f"Content-Type: application/octet-stream\r\n\r\n"
        ).encode() + source.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
        req = urllib.request.Request(
            endpoint,
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Separation service unreachable at {endpoint}: {exc}") from exc
        if data[:2] != b"PK":
            raise RuntimeError(
                f"Separation service did not return a ZIP: {data[:500]!r}"
            )

    progress("export", 0.52)
    stems = _extract_stems_zip(data, job_dir)
    drumless = _mix_drumless(job_dir, stems)
    stems["backing"] = drumless
    progress("demucs-service", 0.6)
    return stems


def separate_stems(source: Path, job_dir: Path, progress: Progress) -> tuple[dict[str, Path], str]:
    """
    Produce real htdemucs stems. Prefers local Demucs, then SEPARATION_SERVICE_URL.
    Returns (stems_dict including 'backing', mode_label).
    Raises RuntimeError if neither path works — callers must fail the job honestly.
    """
    if has_module("demucs"):
        return separate_demucs_local(source, job_dir, progress), "demucs"
    if separation_service_url():
        return separate_via_service(source, job_dir, progress), "demucs_service"
    raise RuntimeError(
        "demucs_missing: neither local Demucs nor SEPARATION_SERVICE_URL is available. "
        "Install Demucs (see README) or start docker compose service 'demucs'."
    )
