from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class JobCreate(BaseModel):
    source: Literal["fixture", "url"] = "fixture"
    url: Optional[str] = None
    title: Optional[str] = None
    forceFixture: bool = False


class JobStatus(BaseModel):
    id: str
    status: Literal["queued", "running", "done", "error"]
    stage: str = "queued"
    progress: float = 0.0
    error: Optional[str] = None
    # Soft warning (fixture jobs may leave this null; URL/upload never soft-fallback)
    warning: Optional[str] = None
    scoreUrl: Optional[str] = None
    title: Optional[str] = None
    mode: Optional[str] = None
    artifacts: dict[str, Any] = Field(default_factory=dict)


class Capabilities(BaseModel):
    demucs: bool
    yt_dlp: bool
    librosa: bool
    ffmpeg: bool = False
    fixture: bool = True
    torch: bool = False
    separation_service: bool = False
    can_separate: bool = False
