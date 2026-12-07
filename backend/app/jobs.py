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
from .pipeline.transcribe import transcribe_drums

# Machine keys → short PT-BR reasons shown in job.error
_REASON_PT = {
    "ffmpeg_missing": "ffmpeg ausente (WinError 2 / não encontrado no PATH)",
    "demucs_missing": "Demucs / serviço de separação ausente — stems reais não foram gerados",
    "ytdlp_error": "falha no yt-dlp ao baixar a URL",
    "librosa_missing": "librosa ausente — não foi possível transcrever a stem de bateria",
    "pipeline_error": "falha no pipeline de áudio",
    "tools_missing": "ferramentas de processamento incompletas",
}


_lock = threading.Lock()
_jobs: dict[str, JobStatus] = {}
_executor = ThreadPoolExecutor(max_workers=2)


def _update(job_id: str, **kwargs: Any) -> None:
    with _lock:
        job = _jobs[job_id]
        data = job.model_dump()
        data.update(kwargs)
        _jobs[job_id] = JobStatus(**data)


def get_job(job_id: str) -> Optional[JobStatus]:
    with _lock:
        return _jobs.get(job_id)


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

    status = JobStatus(
        id=job_id,
        status="queued",
        stage="queued",
        progress=0.0,
        mode=mode,
        title=title,
    )
    with _lock:
        _jobs[job_id] = status

    _executor.submit(
        _run_job,
        job_id,
        source,
        url,
        title,
        force_fixture,
        upload_path,
        mode,
    )
    return status


def _fail(job_id: str, reason_key: str, detail: str) -> None:
    reason = _REASON_PT.get(reason_key, reason_key)
    missing = missing_for_url()
    missing_txt = f" Ausentes: {', '.join(missing)}." if missing else ""
    error = (
        f"{reason}. {detail}.{missing_txt} "
        f"{install_hint_pt()}"
    )
    _update(
        job_id,
        status="error",
        stage="error",
        progress=1.0,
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
            if not upload_path:
                raise RuntimeError("upload path missing")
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
