"""
Minimal Demucs separation HTTP service for hosts that cannot pip-install Demucs (e.g. Windows + sphn/Rust).

Run via Docker (see repo docker-compose.yml) on port 8091.
POST /separate with multipart `file` → application/zip containing drums/bass/other/vocals.wav
"""

from __future__ import annotations

import io
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse, Response

STEM_NAMES = ("drums", "bass", "other", "vocals")

app = FastAPI(title="DrumTrainner Demucs service", version="1.0.0")


@app.get("/health")
def health() -> dict:
    try:
        import demucs  # noqa: F401

        demucs_ok = True
    except ImportError:
        demucs_ok = False
    return {"ok": demucs_ok, "demucs": demucs_ok, "model": "htdemucs"}


@app.post("/separate")
async def separate(file: UploadFile = File(...)) -> Response:
    try:
        import demucs  # noqa: F401
    except ImportError as exc:
        raise HTTPException(500, "demucs not installed in service image") from exc

    with tempfile.TemporaryDirectory(prefix="demucs_svc_") as tmp:
        tmp_path = Path(tmp)
        suffix = Path(file.filename or "audio.bin").suffix or ".bin"
        src = tmp_path / f"input{suffix}"
        with src.open("wb") as f:
            shutil.copyfileobj(file.file, f)

        demucs_out = tmp_path / "out"
        demucs_out.mkdir()
        cmd = [
            sys.executable,
            "-m",
            "demucs",
            "-n",
            "htdemucs",
            "-o",
            str(demucs_out),
            str(src),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise HTTPException(
                500,
                f"Demucs failed: {(proc.stderr or proc.stdout)[-2000:]}",
            )

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_STORED) as zf:
            for name in STEM_NAMES:
                matches = list(demucs_out.rglob(f"{name}.wav"))
                if not matches:
                    raise HTTPException(500, f"stem {name}.wav missing after Demucs")
                zf.write(matches[0], arcname=f"{name}.wav")
        data = buf.getvalue()

    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="stems.zip"'},
    )


@app.get("/")
def root() -> JSONResponse:
    return JSONResponse({"service": "drumtrainner-demucs", "docs": "/docs"})
