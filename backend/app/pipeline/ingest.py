from __future__ import annotations

import shutil
from pathlib import Path
from typing import Callable


Progress = Callable[[str, float], None]


def download_url(url: str, dest_dir: Path, progress: Progress) -> Path:
    progress("download", 0.05)
    dest_dir.mkdir(parents=True, exist_ok=True)
    try:
        import yt_dlp
    except ImportError as exc:
        raise RuntimeError("yt-dlp is not installed") from exc

    outtmpl = str(dest_dir / "source.%(ext)s")
    opts = {
        "format": "bestaudio/best",
        "outtmpl": outtmpl,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=True)
        if info is None:
            raise RuntimeError("yt-dlp returned no info")
        path = Path(ydl.prepare_filename(info))
        if not path.exists():
            # Fallback: find newest file in dest_dir
            files = sorted(dest_dir.glob("source.*"), key=lambda p: p.stat().st_mtime, reverse=True)
            if not files:
                raise RuntimeError("download finished but file missing")
            path = files[0]
    progress("download", 0.25)
    return path


def save_upload(upload_path: Path, dest_dir: Path, progress: Progress) -> Path:
    progress("upload", 0.05)
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"source{upload_path.suffix or '.bin'}"
    shutil.copyfile(upload_path, dest)
    progress("upload", 0.2)
    return dest
