import { clearLocalCache, localCacheUsage, separateFile } from "./run";
import { separationSupport, type SeparateSupport } from "./support";
import { etaMs, formatBytes, formatEta } from "./progress";
import type { ReadySeparation } from "./run";

export type AudioPhase = "idle" | "download" | "separate" | "done" | "error";

/**
 * Local audio and in-browser HTDemucs: file choice, separation progress,
 * cache, offset, and whether the player should use stems or the full mix.
 */
export class AudioDesk {
  file: File | null = null;
  fileName = "";
  keepFour = true;
  phase: AudioPhase = "idle";
  detail = "";
  backend = "";
  error = "";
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
  private startedAt = 0;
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
    this.cancelJob?.();
    this.cancelJob = null;
    this.phase = "idle";
    this.detail = "Separação cancelada.";
    this.emit();
  }

  async run(context: AudioContext, options?: { cacheOnly?: boolean }): Promise<ReadySeparation | null> {
    const file = this.file;
    if (!file) return null;
    if (!this.support.ok && !options?.cacheOnly) return null;
    this.error = "";
    this.phase = "download";
    this.detail = "Preparando o áudio…";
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
            const fraction = total > 0 ? loaded / total : 0;
            const pct = total > 0 ? Math.round(fraction * 100) : 0;
            const eta = formatEta(etaMs(performance.now() - this.startedAt, fraction));
            this.detail = `Baixando o modelo (${formatBytes(loaded)}${total ? ` / ${formatBytes(total)}` : ""})${pct ? ` ${pct}%` : ""} ${eta}`.trim();
            this.emit();
          },
          onBackend: (kind, threads) => {
            this.backend = kind === "webgpu" ? "WebGPU" : `CPU (WASM, ${threads} núcleo${threads > 1 ? "s" : ""})`;
            this.emit();
          },
          onProgress: (progress, current, total) => {
            this.phase = "separate";
            const eta = formatEta(etaMs(performance.now() - this.startedAt, progress));
            this.detail = `Separando… segmento ${current}/${Math.max(total, 1)} ${eta}`.trim();
            this.emit();
          },
        },
      });
      this.cancelJob = job.cancel;
      const result = await job.done;
      this.cancelJob = null;
      this.succeed(result);
      return result;
    } catch (caught) {
      this.cancelJob = null;
      this.phase = "error";
      this.error = caught instanceof Error ? caught.message : "Falha na separação.";
      this.detail = "";
      this.emit();
      return null;
    }
  }

  private succeed(result: ReadySeparation): void {
    this.phase = "done";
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
