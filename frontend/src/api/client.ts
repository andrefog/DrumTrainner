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

/** PT-BR labels for pipeline stages (shown with percent). */
export const STAGE_LABELS_PT: Record<string, string> = {
  queued: "Na fila",
  start: "Iniciando",
  download: "Baixando áudio",
  upload: "Salvando upload",
  demucs: "Separando stems (Demucs)",
  "demucs-service": "Separando stems (Docker)",
  export: "Exportando stems",
  bpm: "Estimando BPM",
  transcribe: "Transcrevendo bateria",
  fixture: "Carregando fixture",
  score: "Gerando score",
  done: "Concluído",
  error: "Erro",
};

export function stageLabelPt(stage: string | null | undefined): string {
  if (!stage) return "Processando";
  return STAGE_LABELS_PT[stage] || stage;
}

export function formatJobProgress(job: Pick<JobStatus, "stage" | "progress" | "id" | "status">): string {
  const pct = Math.round((job.progress || 0) * 100);
  const step = stageLabelPt(job.stage);
  const shortId = job.id ? job.id.slice(0, 8) : "—";
  return `Job ${shortId} · ${step} · ${pct}%`;
}

const JOB_INTERRUPTED_PT =
  "O processamento foi interrompido (servidor reiniciou ou o job expirou). Clique Processar URL de novo.";

type ApiDetail =
  | string
  | { code?: string; message?: string; detail?: string; status?: string }
  | Array<{ msg?: string; type?: string }>;

function detailCode(detail: ApiDetail | undefined): string | null {
  if (!detail) return null;
  if (typeof detail === "string") {
    const lower = detail.toLowerCase();
    if (lower.includes("job not found")) return "job_not_found";
    if (lower.includes("score missing")) return "score_missing";
    if (lower.includes("job not ready")) return "job_not_ready";
    return null;
  }
  if (Array.isArray(detail)) return null;
  if (detail.code) return detail.code;
  const msg = (detail.message || detail.detail || "").toLowerCase();
  if (msg.includes("job not found")) return "job_not_found";
  if (msg.includes("score missing")) return "score_missing";
  if (msg.includes("job not ready")) return "job_not_ready";
  return null;
}

/**
 * Map fetch / API failures to clear PT-BR. Never surface raw JSON `detail`.
 */
export function mapApiError(err: unknown, context: "url" | "upload" | "fixture" | "job" | "generic" = "generic"): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const lower = raw.toLowerCase();

  // Network / reload blip
  if (
    err instanceof TypeError ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed")
  ) {
    return "Sem conexão com o backend (servidor reiniciando?). Aguarde e tente de novo.";
  }

  let parsed: { detail?: ApiDetail } | null = null;
  const jsonStart = raw.indexOf("{");
  if (jsonStart >= 0) {
    try {
      parsed = JSON.parse(raw.slice(jsonStart));
    } catch {
      parsed = null;
    }
  }

  const code = detailCode(parsed?.detail) || detailCode(raw);
  if (code === "job_not_found") {
    return JOB_INTERRUPTED_PT;
  }
  if (code === "score_missing") {
    return "Score não encontrado no armazenamento. Processe de novo.";
  }
  if (code === "job_not_ready") {
    return "O job ainda não terminou. Aguarde o progresso ou tente de novo.";
  }

  // Legacy plain-text bodies
  if (lower.includes("job not found")) {
    return JOB_INTERRUPTED_PT;
  }

  // Avoid dumping JSON blobs into the status bar
  if (raw.trim().startsWith("{") || raw.includes('"detail"')) {
    const prefix =
      context === "url"
        ? "Falha ao processar URL"
        : context === "upload"
          ? "Falha no upload"
          : context === "fixture"
            ? "Falha no fixture"
            : "Falha no job";
    return `${prefix}. Verifique o backend e tente de novo.`;
  }

  if (raw && raw.length < 280 && !raw.includes("{")) {
    return raw;
  }

  return "Erro inesperado na API. Verifique o backend e tente de novo.";
}

export class ApiError extends Error {
  status: number;
  code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function readApiError(res: Response, context: "url" | "upload" | "fixture" | "job" | "generic"): Promise<ApiError> {
  const text = await res.text();
  let code: string | null = null;
  try {
    const body = JSON.parse(text) as { detail?: ApiDetail };
    code = detailCode(body.detail);
  } catch {
    code = detailCode(text);
  }
  const mapped = mapApiError(new Error(text), context);
  return new ApiError(mapped, res.status, code);
}

export async function createFixtureJob(title?: string): Promise<JobCreateResponse> {
  const res = await fetch("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...jsonHeaders },
    body: JSON.stringify({ source: "fixture", title: title || "Fixture: Groove Demo" }),
  });
  if (!res.ok) throw await readApiError(res, "fixture");
  return res.json();
}

export async function createUrlJob(url: string, forceFixture = false): Promise<JobCreateResponse> {
  const res = await fetch("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...jsonHeaders },
    body: JSON.stringify({ source: "url", url, forceFixture }),
  });
  if (!res.ok) throw await readApiError(res, "url");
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
  if (!res.ok) throw await readApiError(res, "upload");
  return res.json();
}

export async function getJob(id: string): Promise<JobStatus> {
  const res = await fetch(`/api/jobs/${id}`, { headers: jsonHeaders });
  if (!res.ok) throw await readApiError(res, "job");
  return res.json();
}

export async function getJobScore(id: string): Promise<Score> {
  const res = await fetch(`/api/jobs/${id}/score`, { headers: jsonHeaders });
  if (!res.ok) throw await readApiError(res, "job");
  return res.json();
}

export async function listCapabilities(): Promise<Capabilities> {
  const res = await fetch("/api/capabilities", { headers: jsonHeaders });
  if (!res.ok) throw await readApiError(res, "generic");
  return res.json();
}

/** PT-BR status line for a finished job — never pretends fixture is the YouTube song. */
export function formatJobDoneMessage(job: JobStatus, scoreTitle: string): string {
  const mode = job.mode || "";
  if (mode === "demucs" || mode === "demucs_service") {
    return `Sucesso · stems reais (htdemucs): ${scoreTitle} · transcrição provisória`;
  }
  if (mode === "fixture") {
    return `Fixture carregado: ${scoreTitle}`;
  }
  if (job.warning) {
    return `Concluído com aviso (${mode}): ${job.warning} · ${scoreTitle}`;
  }
  return `Score carregado (${mode || "ok"}): ${scoreTitle}`;
}

export const TRANSCRIPTION_PROVISIONAL_NOTE_PT =
  "Transcrição automática provisória — peças podem errar (ex.: surdo/chimbal pé). O mixer de stems é a referência confiável.";

/**
 * Failure line that keeps last step/percent and explains the next action.
 */
export function formatJobFailureMessage(
  job: Pick<JobStatus, "stage" | "progress" | "error">,
  caps: Capabilities | null,
): string {
  const pct = Math.round((job.progress || 0) * 100);
  const step = stageLabelPt(job.stage);
  const base = job.error?.trim() || "erro no pipeline";
  const hints: string[] = [];
  if (caps && !caps.can_separate) {
    hints.push("confira Demucs local ou Docker (SEPARATION_SERVICE_URL) e can_separate em /api/capabilities");
  }
  hints.push("tente Processar URL de novo");
  return `Falha em «${step}» (${pct}%): ${base} — Próximo: ${hints.join("; ")}.`;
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
  if (!caps.can_separate) {
    gaps.push("Demucs ou Docker (SEPARATION_SERVICE_URL)");
  }
  if (!caps.librosa) gaps.push("librosa");
  if (!gaps.length) return null;
  return (
    `Processar URL bloqueado: falta ${gaps.join(", ")}. ` +
    `can_separate=${caps.can_separate ? "sim" : "não"} · ` +
    `Demucs local=${caps.demucs ? "sim" : "não"} · ` +
    `serviço Docker=${caps.separation_service ? "sim" : "não"}. ` +
    `Instale conforme o README (Windows: uv tool install demucs OU docker compose up demucs + SEPARATION_SERVICE_URL). ` +
    `O botão «Carregar fixture» é só o demo local — não processa a URL.`
  );
}

export function capabilitiesSummary(caps: Capabilities): string {
  const sep = caps.can_separate
    ? "separação OK"
    : "separação indisponível (Demucs/Docker)";
  return (
    `Backend OK · ${sep} · Demucs ${caps.demucs ? "sim" : "não"} · ` +
    `Docker sep. ${caps.separation_service ? "sim" : "não"} · ` +
    `yt-dlp ${caps.yt_dlp ? "sim" : "não"} · ffmpeg ${caps.ffmpeg ? "sim" : "não"} · ` +
    `librosa ${caps.librosa ? "sim" : "não"} · fixture pronto`
  );
}
