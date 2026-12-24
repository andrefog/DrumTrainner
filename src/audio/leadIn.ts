/** Seconds of count-in left before the first drum note. */
export const LEAD_IN_SEC = 2;

/** How far before the first real sound playback may start. */
export const SILENCE_PREROLL_SEC = 0.25;

/** RMS window used to tell dead digital silence from a note. */
export const SILENCE_WINDOW_SEC = 0.02;

/** Conservative gate: quiet bass, guitar, and vocals stay above this. */
export const SILENCE_DBFS = -45;

const SILENCE_RMS = 10 ** (SILENCE_DBFS / 20);

export type StartMode = "silence" | "drums" | "beginning";

export const START_MODES: { id: StartMode; label: string }[] = [
  { id: "silence", label: "Sem silêncio inicial" },
  { id: "drums", label: "Entrada da bateria" },
  { id: "beginning", label: "Desde o início (0:00)" },
];

/**
 * File position so the drummer hears `LEAD_IN_SEC` before the first note.
 * `firstNoteSec` is musical time. Positive `offsetSec` delays the chart.
 */
export function skipIntroStartSec(firstNoteSec: number | null, offsetSec: number): number {
  if (firstNoteSec == null || !Number.isFinite(firstNoteSec) || !Number.isFinite(offsetSec)) return 0;
  return Math.max(0, firstNoteSec + offsetSec - LEAD_IN_SEC);
}

/**
 * File position just before the first sound in the full mix.
 * Dead leading silence is skipped. A file that already starts with music,
 * an all-silent buffer, or missing audio stays at 0.
 */
export function leadingSilenceStartSec(samples: Float32Array | null, sampleRate: number): number {
  if (!samples || samples.length < 2 || !(sampleRate > 0)) return 0;
  const hop = Math.max(1, Math.round(sampleRate * SILENCE_WINDOW_SEC));
  const frames = Math.floor(samples.length / hop);
  for (let frame = 0; frame < frames; frame++) {
    let acc = 0;
    const base = frame * hop;
    for (let i = 0; i < hop; i++) {
      const sample = samples[base + i];
      acc += sample * sample;
    }
    if (Math.sqrt(acc / hop) >= SILENCE_RMS) {
      return Math.max(0, (frame * hop) / sampleRate - SILENCE_PREROLL_SEC);
    }
  }
  return 0;
}

export function startPositionSec(
  mode: StartMode,
  input: {
    samples: Float32Array | null;
    sampleRate: number;
    firstNoteSec: number | null;
    offsetSec: number;
  },
): number {
  if (mode === "beginning") return 0;
  if (mode === "drums") return skipIntroStartSec(input.firstNoteSec, input.offsetSec);
  return leadingSilenceStartSec(input.samples, input.sampleRate);
}
