import type { Score } from "../types/score";

export type JobStatus = {
  id: string;
  status: "queued" | "running" | "done" | "error";
  stage: string;
  progress: number;
  error?: string | null;
  scoreUrl?: string | null;
  title?: string | null;
  mode?: "fixture" | "demucs" | string;
};

export type JobCreateResponse = {
  id: string;
  status: string;
  mode: string;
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

export async function listCapabilities(): Promise<{
  demucs: boolean;
  yt_dlp: boolean;
  librosa: boolean;
  fixture: boolean;
}> {
  const res = await fetch("/api/capabilities", { headers: jsonHeaders });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
