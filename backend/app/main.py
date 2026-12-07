from __future__ import annotations

import shutil
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import STORAGE_ROOT
from .jobs import bootstrap_jobs_from_disk, create_job, get_job, list_jobs, load_score
from .models import Capabilities, JobCreate, JobStatus
from .pipeline.capabilities import detect
from .pipeline.fixture import ensure_repo_fixture_files

app = FastAPI(title="DrumTrainner Phase 2 API", version="0.2.0")

# Stable machine codes for the frontend to map into PT-BR (never show raw JSON).
JOB_NOT_FOUND = "job_not_found"
JOB_NOT_READY = "job_not_ready"
SCORE_MISSING = "score_missing"

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
app.mount("/storage", StaticFiles(directory=str(STORAGE_ROOT)), name="storage")


@app.on_event("startup")
def _startup() -> None:
    ensure_repo_fixture_files()
    # Reload jobs from backend/storage so uvicorn --reload does not wipe in-memory state.
    stats = bootstrap_jobs_from_disk()
    if stats["loaded"]:
        print(
            f"[jobs] restored {stats['loaded']} from disk "
            f"(resumed={stats['resumed']}, interrupted={stats['interrupted']})"
        )


@app.get("/api/health")
def health() -> dict:
    caps = detect()
    return {
        "ok": True,
        "phase": 2,
        "ffmpeg": caps.get("ffmpeg", False),
        "demucs": caps.get("demucs", False),
        "yt_dlp": caps.get("yt_dlp", False),
        "separation_service": caps.get("separation_service", False),
        "can_separate": caps.get("can_separate", False),
    }


@app.get("/api/capabilities", response_model=Capabilities)
def capabilities() -> Capabilities:
    caps = detect()
    return Capabilities(**caps)


@app.get("/api/jobs", response_model=list[JobStatus])
def api_list_jobs() -> list[JobStatus]:
    return list_jobs()


@app.post("/api/jobs", response_model=JobStatus)
def api_create_job(body: JobCreate) -> JobStatus:
    if body.source == "url" and not body.url and not body.forceFixture:
        raise HTTPException(400, "url is required unless forceFixture / source=fixture")
    return create_job(
        source=body.source,
        url=body.url,
        title=body.title,
        force_fixture=body.forceFixture or body.source == "fixture",
    )


@app.post("/api/jobs/upload", response_model=JobStatus)
async def api_upload_job(
    file: UploadFile = File(...),
    force_fixture: str = Form("false"),
    title: str | None = Form(None),
) -> JobStatus:
    force = force_fixture.lower() in ("1", "true", "yes")
    suffix = Path(file.filename or "upload.bin").suffix or ".bin"
    tmp = Path(tempfile.mkdtemp(prefix="drumtrainner_upload_"))
    dest = tmp / f"upload{suffix}"
    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)
    job = create_job(
        source="fixture" if force else "upload",
        title=title or file.filename,
        force_fixture=force,
        upload_path=None if force else dest,
    )
    return job


@app.get("/api/jobs/{job_id}", response_model=JobStatus)
def api_get_job(job_id: str) -> JobStatus:
    job = get_job(job_id)
    if not job:
        raise HTTPException(404, detail={"code": JOB_NOT_FOUND, "message": "job not found"})
    return job


@app.get("/api/jobs/{job_id}/score")
def api_get_score(job_id: str) -> dict:
    job = get_job(job_id)
    if not job:
        raise HTTPException(404, detail={"code": JOB_NOT_FOUND, "message": "job not found"})
    if job.status != "done":
        raise HTTPException(
            409,
            detail={
                "code": JOB_NOT_READY,
                "message": f"job not ready (status={job.status})",
                "status": job.status,
            },
        )
    try:
        return load_score(job_id)
    except FileNotFoundError as exc:
        raise HTTPException(404, detail={"code": SCORE_MISSING, "message": "score missing"}) from exc


@app.get("/api/fixtures/sample_score")
def api_sample_score() -> FileResponse:
    path = ensure_repo_fixture_files()
    return FileResponse(path, media_type="application/json")
