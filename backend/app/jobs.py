from __future__ import annotations

import json
import threading
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Optional

from .config import STORAGE_ROOT, STORAGE_URL_PREFIX
from .models import JobStatus
from .pipeline.analyze import estimate_bpm
from .pipeline.capabilities import (
    detect,
    explain_pipeline_error,
    install_hint_pt,
    missing_for_url,
)
from .pipeline.fixture import materialize_fixture_job
from .pipeline.ingest import download_url, save_upload
from .pipeline.separate import separate_stems
from .pipeline.adt_transcribe import transcribe_drums_adt as transcribe_drums  # ADTOF model; falls back to heuristic

# Machine keys → short PT-BR reasons shown in job.error
_REASON_PT = {
    "ffmpeg_missing": "ffmpeg ausente (WinError 2 / não encontrado no PATH)",
    "demucs_missing": "Demucs / serviço de separação ausente — stems reais não foram gerados",
    "ytdlp_error": "falha no yt-dlp ao baixar a URL",
    "librosa_missing": "librosa ausente — não foi possível transcrever a stem de bateria",
    "pipeline_error": "falha no pipeline de áudio",
    "tools_missing": "ferramentas de processamento incompletas",
    "server_restart": "processamento interrompido (servidor reiniciou)",
}

INTERRUPTED_PT = (
    "O processamento foi interrompido (servidor reiniciou ou o job expirou). "
    "Clique Processar URL de novo."
)

JOB_FILE = "job.json"
REQUEST_FILE = "request.json"

_lock = threading.Lock()
_jobs: dict[str, JobStatus] = {}
_executor = ThreadPoolExecutor(max_workers=2)
_bootstrapped = False


def _job_path(job_id: str) -> Path:
    return job_dir(job_id) / JOB_FILE


def _request_path(job_id: str) -> Path:
    return job_dir(job_id) / REQUEST_FILE


def _persist(job: JobStatus) -> None:
    """Write job status to disk so uvicorn --reload does not lose it."""
    d = job_dir(job.id)
    d.mkdir(parents=True, exist_ok=True)
    path = d / JOB_FILE
    tmp = d / f".{JOB_FILE}.tmp"
    tmp.write_text(json.dumps(job.model_dump(), indent=2), encoding="utf-8")
    tmp.replace(path)


def _persist_request(job_id: str, request: dict[str, Any]) -> None:
    d = job_dir(job_id)
    d.mkdir(parents=True, exist_ok=True)
    path = d / REQUEST_FILE
    tmp = d / f".{REQUEST_FILE}.tmp"
    tmp.write_text(json.dumps(request, indent=2), encoding="utf-8")
    tmp.replace(path)


def _load_request(job_id: str) -> dict[str, Any] | None:
    path = _request_path(job_id)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _load_job_file(path: Path) -> JobStatus | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return JobStatus(**data)
    except (OSError, json.JSONDecodeError, TypeError, ValueError):
        return None


def _update(job_id: str, **kwargs: Any) -> None:
    with _lock:
        job = _jobs[job_id]
        data = job.model_dump()
        data.update(kwargs)
        updated = JobStatus(**data)
        _jobs[job_id] = updated
        _persist(updated)


def get_job(job_id: str) -> Optional[JobStatus]:
    with _lock:
        job = _jobs.get(job_id)
        if job is not None:
            return job
    # Disk fallback (e.g. after reload before bootstrap finished, or orphaned artifact)
    path = _job_path(job_id)
    if path.exists():
        loaded = _load_job_file(path)
        if loaded is not None:
            with _lock:
                _jobs[job_id] = loaded
            return loaded
    return None


def list_jobs() -> list[JobStatus]:
    with _lock:
        return list(_jobs.values())


def job_dir(job_id: str) -> Path:
    return STORAGE_ROOT / job_id


def create_job(
    *,
    source: str,
    url: str | None = None,
    title: str | None = None,
    force_fixture: bool = False,
    upload_path: Path | None = None,
) -> JobStatus:
    job_id = uuid.uuid4().hex
    caps = detect()
    mode = "fixture"
    if source == "fixture" or force_fixture:
        mode = "fixture"
    elif source in ("url", "upload"):
        mode = "demucs" if caps.get("can_separate") else "blocked"

    # For uploads, copy into the job dir up front so a restart can resume.
    stored_upload: str | None = None
    if source == "upload" and upload_path is not None and not force_fixture:
        d = job_dir(job_id)
        d.mkdir(parents=True, exist_ok=True)
        dest = d / f"source{upload_path.suffix or '.bin'}"
        dest.write_bytes(upload_path.read_bytes())
        stored_upload = dest.name

    status = JobStatus(
        id=job_id,
        status="queued",
        stage="queued",
        progress=0.0,
        mode=mode,
        title=title,
    )
    request = {
        "source": source,
        "url": url,
        "title": title,
        "force_fixture": force_fixture,
        "upload_name": stored_upload,
    }
    with _lock:
        _jobs[job_id] = status
        _persist(status)
        _persist_request(job_id, request)

    _executor.submit(
        _run_job,
        job_id,
        source,
        url,
        title,
        force_fixture,
        Path(job_dir(job_id) / stored_upload) if stored_upload else None,
        mode,
    )
    return status


def _fail(job_id: str, reason_key: str, detail: str, *, progress: float | None = None) -> None:
    reason = _REASON_PT.get(reason_key, reason_key)
    missing = missing_for_url()
    missing_txt = f" Ausentes: {', '.join(missing)}." if missing else ""
    if reason_key == "server_restart":
        error = INTERRUPTED_PT
    else:
        error = (
            f"{reason}. {detail}.{missing_txt} "
            f"{install_hint_pt()}"
        )
    current = get_job(job_id)
    # Keep last step + percent so the UI can show where processing stopped.
    last_stage = "error"
    last_progress = 1.0
    if current is not None:
        if current.stage not in ("", "done"):
            last_stage = current.stage
        if current.progress > 0:
            last_progress = current.progress
    if progress is not None:
        last_progress = progress
    _update(
        job_id,
        status="error",
        stage=last_stage,
        progress=last_progress,
        error=error,
        warning=None,
        scoreUrl=None,
    )


def _run_job(
    job_id: str,
    source: str,
    url: str | None,
    title: str | None,
    force_fixture: bool,
    upload_path: Path | None,
    mode: str,
) -> None:
    d = job_dir(job_id)
    d.mkdir(parents=True, exist_ok=True)

    def progress(stage: str, value: float) -> None:
        _update(job_id, status="running", stage=stage, progress=value)

    try:
        _update(job_id, status="running", stage="start", progress=0.02)

        if source == "fixture" or force_fixture or mode == "fixture":
            score = materialize_fixture_job(d, job_id, title, progress)
            _finish(job_id, score, mode="fixture")
            return

        caps = detect()

        if source == "url" and not caps.get("yt_dlp"):
            _fail(job_id, "ytdlp_error", "yt-dlp não está instalado")
            return
        if not caps.get("ffmpeg"):
            _fail(job_id, "ffmpeg_missing", "ffmpeg não está no PATH")
            return
        if not caps.get("can_separate"):
            _fail(
                job_id,
                "demucs_missing",
                "sem Demucs local e sem serviço Docker de separação ativo",
            )
            return
        if not caps.get("librosa"):
            _fail(job_id, "librosa_missing", "librosa não está instalado")
            return

        if source == "url":
            if not url:
                raise RuntimeError("URL is required")
            audio = download_url(url, d, progress)
        elif source == "upload":
            if not upload_path or not upload_path.exists():
                raise RuntimeError("upload path missing")
            if upload_path.resolve().parent == d.resolve():
                progress("upload", 0.2)
                audio = upload_path
            else:
                audio = save_upload(upload_path, d, progress)
        else:
            raise RuntimeError(f"Unknown source: {source}")

        stems, used_mode = separate_stems(audio, d, progress)
        drums = stems["drums"]

        bpm = estimate_bpm(drums, progress)
        score_title = title or (
            f"Transcrição ({used_mode})" if not url else f"URL · {used_mode}"
        )
        score = transcribe_drums(
            drums,
            bpm,
            job_id,
            score_title,
            progress,
            stem_files=stems,
        )
        (d / "score.json").write_text(json.dumps(score, indent=2), encoding="utf-8")
        _finish(job_id, score, mode=used_mode, warning=None)
    except Exception as exc:
        traceback.print_exc()
        reason_key = explain_pipeline_error(exc)
        _fail(job_id, reason_key, str(exc))


def _finish(
    job_id: str,
    score: dict[str, Any],
    mode: str,
    warning: str | None = None,
) -> None:
    audio = score.get("audio", {}) or {}
    _update(
        job_id,
        status="done",
        stage="done",
        progress=1.0,
        mode=mode,
        title=score.get("title"),
        scoreUrl=f"{STORAGE_URL_PREFIX}/{job_id}/score.json",
        warning=warning,
        error=None,
        artifacts={
            "drums": audio.get("drums"),
            "backing": audio.get("backing"),
            "bass": audio.get("bass"),
            "other": audio.get("other"),
            "vocals": audio.get("vocals"),
        },
    )


def load_score(job_id: str) -> dict[str, Any]:
    path = job_dir(job_id) / "score.json"
    if not path.exists():
        raise FileNotFoundError(job_id)
    return json.loads(path.read_text(encoding="utf-8"))


def _can_resume(request: dict[str, Any]) -> bool:
    source = request.get("source")
    if source in ("fixture", "url") or request.get("force_fixture"):
        return True
    if source == "upload":
        name = request.get("upload_name")
        return bool(name)
    return False


def _resume_job(job: JobStatus, request: dict[str, Any]) -> None:
    source = str(request.get("source") or "fixture")
    url = request.get("url")
    title = request.get("title")
    force_fixture = bool(request.get("force_fixture"))
    upload_name = request.get("upload_name")
    upload_path = job_dir(job.id) / upload_name if upload_name else None
    mode = job.mode or ("fixture" if force_fixture or source == "fixture" else "demucs")
    _update(
        job.id,
        status="queued",
        stage="queued",
        error=None,
        warning=None,
    )
    _executor.submit(
        _run_job,
        job.id,
        source,
        url,
        title,
        force_fixture,
        upload_path,
        mode,
    )


def bootstrap_jobs_from_disk() -> dict[str, int]:
    """
    Load persisted jobs after process start / uvicorn --reload.

    Incomplete jobs are re-queued when enough request metadata remains
    (URL / fixture / uploaded source file). Otherwise they are marked
    interrupted with a clear PT-BR message.
    """
    global _bootstrapped
    resumed = 0
    interrupted = 0
    loaded = 0

    if not STORAGE_ROOT.exists():
        _bootstrapped = True
        return {"loaded": 0, "resumed": 0, "interrupted": 0}

    for path in sorted(STORAGE_ROOT.glob(f"*/{JOB_FILE}")):
        job = _load_job_file(path)
        if job is None:
            continue
        loaded += 1
        with _lock:
            _jobs[job.id] = job

        if job.status in ("queued", "running"):
            request = _load_request(job.id)
            if request and _can_resume(request):
                _resume_job(job, request)
                resumed += 1
            else:
                _fail(job.id, "server_restart", "uvicorn reload / restart", progress=job.progress)
                interrupted += 1

    _bootstrapped = True
    return {"loaded": loaded, "resumed": resumed, "interrupted": interrupted}
