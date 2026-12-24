import { SeparationCancelledError } from "./client";
import { clearLocalCache, localCacheUsage, separateFile } from "./run";
import { separationSupport, type SeparateSupport } from "./support";
import { etaMs, formatBytes, formatEta } from "./progress";
import type { ReadySeparation } from "./run";

export type AudioPhase = "idle" | "download" | "separate" | "done" | "error";
export type SeparationOutcome = "idle" | "done" | "cancelled" | "error";

export type ResumeCheckpointHint = {
  readonly completedSegments: number;
  readonly totalSegments: number;
};

/**
 * Local audio and in-browser HTDemucs: file choice, separation progress,
 * cache, offset, and whether the player should use stems or the full mix.
 */
export class AudioDesk {
  file: File | null = null;
  fileName = "";
  keepFour = true;
  phase: AudioPhase = "idle";
  progress = 0;
  lastOutcome: SeparationOutcome = "idle";
  detail = "";
  backend = "";
  error = "";
  checkpointWarning = "";
  usage = "Cache: calculando…";
  offsetMs = 0;
  /** 0 silences the original drum stem. */
  drumsVolume = 0;
  fullMix = false;
  /** Set after a successful separation. Wins over the chart audio name on the pill. */
  separatedFile = "";
  chartAudioName = "";
  readonly support: SeparateSupport;
  private cancelJob: (() => void) | null = null;
  private cancelRequested = false;
  private startedAt = 0;
  private resumedFromFraction = 0;
  private listener: (() => void) | null = null;

  bind(listener: () => void): void {
    this.listener = listener;
  }

  private emit(): void {
    this.listener?.();
  }

  constructor(flags?: { wasm: boolean; isolated: boolean; gpu: boolean }) {
    this.support = separationSupport(
      flags ?? {
        wasm: typeof WebAssembly === "object",
        isolated: typeof crossOriginIsolated === "boolean" ? crossOriginIsolated : false,
        gpu: typeof navigator !== "undefined" && "gpu" in navigator,
      },
    );
  }

  takeFile(file: File | null): void {
    this.file = file;
    this.fileName = file?.name ?? "";
    this.emit();
  }

  setKeepFour(value: boolean): void {
    this.keepFour = value;
  }

  adoptOffset(ms: number): number {
    this.offsetMs = Math.round(ms);
    return this.offsetMs;
  }

  nudgeOffset(delta: number): number {
    return this.adoptOffset(this.offsetMs + delta);
  }

  /** Percent 0–100. Returns the linear gain passed to the mixer. */
  setDrumsVolumePercent(percent: number): number {
    const clamped = Math.min(100, Math.max(0, Math.round(percent)));
    this.drumsVolume = clamped / 100;
    return this.drumsVolume;
  }

  setFullMix(on: boolean): boolean {
    this.fullMix = on;
    return this.fullMix;
  }

  noteChartAudio(name: string): void {
    this.chartAudioName = name;
    this.separatedFile = "";
    this.fullMix = false;
  }

  clearLoadedAudio(): void {
    this.chartAudioName = "";
    this.separatedFile = "";
    this.fullMix = false;
    this.drumsVolume = 0;
  }

  audioPill(): string {
    if (this.separatedFile) return `Separado · ${this.separatedFile}`;
    if (this.chartAudioName) return this.chartAudioName;
    if (this.fileName && this.phase !== "idle") return this.fileName;
    return "Sem áudio";
  }

  async refreshUsage(): Promise<void> {
    const usage = await localCacheUsage();
    const songs = usage.songs;
    this.usage = `Cache: modelo ${formatBytes(usage.modelBytes)} · faixas ${formatBytes(usage.stemBytes)} (${songs} áudio${songs === 1 ? "" : "s"})`;
    this.emit();
  }

  async clearCache(): Promise<void> {
    await clearLocalCache();
    await this.refreshUsage();
  }

  cancel(): void {
    const active = this.phase === "download" || this.phase === "separate" || this.cancelJob != null;
    this.cancelRequested = active;
    this.cancelJob?.();
    this.cancelJob = null;
    this.phase = "idle";
    this.progress = 0;
    this.resumedFromFraction = 0;
    this.detail = "";
    this.error = "";
    this.checkpointWarning = "";
    if (active) this.lastOutcome = "cancelled";
    this.emit();
  }

  isSeparating(): boolean {
    return this.phase === "download" || this.phase === "separate";
  }

  async run(
    context: AudioContext,
    options?: {
      cacheOnly?: boolean;
      resumeCheckpoint?: ResumeCheckpointHint | null;
      onCheckpointWarning?: (message: string) => void;
    },
  ): Promise<ReadySeparation | null> {
    const file = this.file;
    if (!file) return null;
    if (this.isSeparating()) return null;
    if (!this.support.ok && !options?.cacheOnly) return null;
    const silentCacheCheck = Boolean(options?.cacheOnly);
    this.cancelRequested = false;
    this.lastOutcome = "idle";
    this.error = "";
    this.checkpointWarning = "";

    const hint = !silentCacheCheck ? options?.resumeCheckpoint ?? null : null;
    if (hint && hint.totalSegments > 0 && hint.completedSegments > 0) {
      const fraction = Math.max(0, Math.min(1, hint.completedSegments / hint.totalSegments));
      const nextSeg = Math.min(hint.completedSegments + 1, hint.totalSegments);
      this.resumedFromFraction = fraction;
      this.progress = fraction;
      this.phase = "separate";
      this.detail = `Retomando… segmento ${nextSeg}/${hint.totalSegments}`;
      this.emit();
    } else {
      this.resumedFromFraction = 0;
      this.progress = 0;
      if (!silentCacheCheck) {
        this.phase = "download";
        this.detail = "Preparando o áudio…";
        this.emit();
      }
    }

    this.startedAt = performance.now();
    try {
      const job = await separateFile({
        file,
        context,
        keepFour: this.keepFour,
        cacheOnly: options?.cacheOnly,
        handlers: {
          onDownload: (loaded, total) => {
            this.phase = "download";
            const fraction = total > 0 ? Math.max(0, Math.min(1, loaded / total)) : 0;
            this.progress =
              this.resumedFromFraction > 0 ? Math.max(this.resumedFromFraction, this.progress) : fraction * 0.2;
            const pct = total > 0 ? Math.round(fraction * 100) : 0;
            const eta = formatEta(etaMs(performance.now() - this.startedAt, fraction));
            this.detail = `Baixando o modelo (${formatBytes(loaded)}${total ? ` / ${formatBytes(total)}` : ""})${pct ? ` ${pct}%` : ""} ${eta}`.trim();
            this.emit();
          },
          onBackend: (kind, threads) => {
            this.backend = kind === "webgpu" ? "WebGPU" : `CPU (WASM, ${threads} núcleo${threads > 1 ? "s" : ""})`;
            this.emit();
          },
          onProgress: (progress, current, total, _completed, resumedFrom) => {
            this.phase = "separate";
            const safeTotal = Math.max(total, 1);
            if (typeof resumedFrom === "number" && Number.isFinite(resumedFrom)) {
              const nextResumedFraction = Math.max(0, Math.min(1, resumedFrom / safeTotal));
              if (nextResumedFraction !== this.resumedFromFraction) {
                this.resumedFromFraction = nextResumedFraction;
                this.startedAt = performance.now();
              }
            }
            const clamped = Math.max(0, Math.min(1, progress));
            this.progress = clamped;
            const sessionDone = Math.max(0, clamped - this.resumedFromFraction);
            const remaining = Math.max(0, 1 - clamped);
            const elapsed = performance.now() - this.startedAt;
            const eta =
              this.resumedFromFraction > 0
                ? formatEta(sessionDone > 0.02 && remaining > 0 ? (elapsed / sessionDone) * remaining : null)
                : formatEta(etaMs(elapsed, clamped));
            this.detail = `Separando… segmento ${current}/${safeTotal} ${eta}`.trim();
            this.emit();
          },
          onCheckpointWarning: (message) => {
            this.checkpointWarning = message;
            options?.onCheckpointWarning?.(message);
            this.emit();
          },
        },
      });
      this.cancelJob = job.cancel;
      const result = await job.done;
      this.cancelJob = null;
      if (this.cancelRequested) {
        this.phase = "idle";
        this.progress = 0;
        this.resumedFromFraction = 0;
        this.detail = "";
        this.lastOutcome = "cancelled";
        this.emit();
        return null;
      }
      this.succeed(result);
      return result;
    } catch (caught) {
      this.cancelJob = null;
      if (this.cancelRequested || caught instanceof SeparationCancelledError) {
        this.phase = "idle";
        this.progress = 0;
        this.resumedFromFraction = 0;
        this.detail = "";
        this.error = "";
        this.lastOutcome = "cancelled";
        this.emit();
        return null;
      }
      if (silentCacheCheck) {
        this.phase = "idle";
        this.progress = 0;
        this.resumedFromFraction = 0;
        this.detail = "";
        this.error = "";
        this.emit();
        return null;
      }
      this.phase = "error";
      this.progress = 0;
      this.resumedFromFraction = 0;
      this.lastOutcome = "error";
      this.error = caught instanceof Error ? caught.message : "Falha na separação.";
      this.detail = "";
      this.emit();
      return null;
    }
  }

  private succeed(result: ReadySeparation): void {
    this.phase = "done";
    this.progress = 1;
    this.resumedFromFraction = 0;
    this.lastOutcome = "done";
    this.separatedFile = result.fileName;
    this.fullMix = false;
    this.drumsVolume = 0;
    this.backend = result.fromCache ? "Cache local" : result.backend === "webgpu" ? "WebGPU" : "CPU (WASM)";
    this.detail = result.fromCache
      ? "Faixas reaproveitadas do cache. Nada foi separado de novo."
      : "Separação pronta. O áudio não saiu deste navegador.";
    this.error = "";
    this.emit();
  }
}
