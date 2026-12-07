import type { Score } from "../types/score";

export type JobStatus = {
  id: string;
  status: "queued" | "running" | "done" | "error";
  stage: string;
  progress: number;
  error?: string | null;
  warning?: string | null;
  scoreUrl?: string | null;
  title?: string | null;
  mode?: "fixture" | "demucs" | "demucs_service" | "blocked" | string;
};

export type JobCreateResponse = {
  id: string;
  status: string;
  mode: string;
};

export type Capabilities = {
  demucs: boolean;
  yt_dlp: boolean;
  librosa: boolean;
  ffmpeg: boolean;
  fixture: boolean;
  torch?: boolean;
  separation_service?: boolean;
  can_separate?: boolean;
};

const jsonHeaders = { Accept: "application/json" };

export async function createFixtureJob(title?: string): Promise<JobCreateResponse> {
  const res = await fetch("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...jsonHeaders },
    body: JSON.stringify({ source: "fixture", title: title || "Fixture: Groove Demo" }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function createUrlJob(url: string, forceFixture = false): Promise<JobCreateResponse> {
  const res = await fetch("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...jsonHeaders },
    body: JSON.stringify({ source: "url", url, forceFixture }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function createUploadJob(file: File, forceFixture = false): Promise<JobCreateResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("force_fixture", String(forceFixture));
  const res = await fetch("/api/jobs/upload", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getJob(id: string): Promise<JobStatus> {
  const res = await fetch(`/api/jobs/${id}`, { headers: jsonHeaders });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getJobScore(id: string): Promise<Score> {
  const res = await fetch(`/api/jobs/${id}/score`, { headers: jsonHeaders });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function listCapabilities(): Promise<Capabilities> {
  const res = await fetch("/api/capabilities", { headers: jsonHeaders });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

/** PT-BR status line for a finished job — never pretends fixture is the YouTube song. */
export function formatJobDoneMessage(job: JobStatus, scoreTitle: string): string {
  const mode = job.mode || "";
  if (mode === "demucs" || mode === "demucs_service") {
    return `Sucesso · stems reais (htdemucs): ${scoreTitle}`;
  }
  if (mode === "fixture") {
    return `Fixture carregado: ${scoreTitle}`;
  }
  if (job.warning) {
    return `Concluído com aviso (${mode}): ${job.warning} · ${scoreTitle}`;
  }
  return `Score carregado (${mode || "ok"}): ${scoreTitle}`;
}

/**
 * Block Processar URL when tools for *real* stems are missing.
 * Returns PT-BR instructions; never suggests silent fixture fallback.
 */
export function urlProcessingBlocked(caps: Capabilities | null): string | null {
  if (!caps) return null;
  const gaps: string[] = [];
  if (!caps.yt_dlp) gaps.push("yt-dlp");
  if (!caps.ffmpeg) gaps.push("ffmpeg");
  if (!caps.can_separate && !caps.demucs && !caps.separation_service) {
    gaps.push("Demucs ou Docker (SEPARATION_SERVICE_URL)");
  } else if (!caps.can_separate) {
    gaps.push("Demucs ou Docker (SEPARATION_SERVICE_URL)");
  }
  if (!gaps.length) return null;
  return (
    `Processar URL bloqueado: falta ${gaps.join(", ")}. ` +
    `Instale conforme o README (Windows: uv tool install demucs OU docker compose up demucs). ` +
    `O botão «Carregar fixture» é só o demo local — não processa a URL.`
  );
}
