import { musicalSecondsAtBeat, normalizeTempoMap } from "../song/time";
import type { Song } from "../song/types";

/**
 * Positive offset delays the chart against the audio file:
 * audioPosition = musicalTime + offsetSec.
 * That is the same rule as `AudioClock.songOffsetSec` and `Song.offsetMs`.
 * Auto-sync therefore returns offsetMs = round((audioHit - chartHit) * 1000),
 * an absolute offset, not a delta on top of the current one.
 */

const COARSE_HOP_SEC = 0.01;
const REFINE_HOP_SEC = 0.001;
const ACTIVITY_SEC = 50;
const MIN_LAG_SEC = 10;
const MAX_LAG_SEC = 30;

export type SyncKind = "drums" | "raw";

export type SyncEstimate = {
  offsetMs: number;
  applied: boolean;
  kind: SyncKind | "none";
  fallback: boolean;
  message: string;
};

export function formatOffsetMs(ms: number): string {
  const rounded = Math.round(ms);
  if (rounded > 0) return `+${rounded} ms`;
  return `${rounded} ms`;
}

/** Musical times of the chart notes, without the current offset baked in. */
export function chartNoteTimesSec(song: Song): number[] {
  const spans = normalizeTempoMap(song.tempo, song.resolution);
  const ppq = song.resolution > 0 ? song.resolution : 480;
  const offsetSec = song.offsetMs / 1000;
  const times: number[] = [];
  for (const note of song.notes) {
    const sec = note.tick != null
      ? musicalSecondsAtBeat(note.tick / ppq, spans)
      : (note.time ?? 0) - offsetSec;
    if (Number.isFinite(sec)) times.push(sec);
  }
  times.sort((a, b) => a - b);
  return times;
}

/**
 * Align the chart's first drum note to the audio position the listener just marked.
 * audioPosition = firstNote + offsetSec, so offsetSec = audioPosition - firstNote.
 */
export function tapSyncOffsetMs(firstNoteSec: number, audioPositionSec: number): number {
  return Math.round((audioPositionSec - firstNoteSec) * 1000);
}

export function estimateOffset(input: {
  samples: Float32Array;
  sampleRate: number;
  noteTimesSec: number[];
  kind: SyncKind;
}): SyncEstimate {
  const notes = activityNotes(input.noteTimesSec);
  if (!notes.length || !(input.sampleRate > 0) || input.samples.length < 2) {
    return {
      offsetMs: 0,
      applied: false,
      kind: "none",
      fallback: false,
      message: "Abra um chart com notas de bateria e um áudio para sincronizar.",
    };
  }

  const transients = emphasizeTransients(input.samples);
  const coarseHop = hopSamples(input.sampleRate, COARSE_HOP_SEC);
  const coarse = flux(hopEnergy(transients, coarseHop));
  if (peakOf(coarse) <= 0) {
    return {
      offsetMs: 0,
      applied: false,
      kind: input.kind,
      fallback: false,
      message: "O áudio está em silêncio. Não deu para sincronizar.",
    };
  }

  const duration = input.samples.length / input.sampleRate;
  const coarseSec = coarseHop / input.sampleRate;
  const firstOnset = firstOnsetSec(coarse, coarseSec);
  const span = Math.abs(firstOnset - notes[0]);
  const maxLag = Math.min(MAX_LAG_SEC, Math.max(MIN_LAG_SEC, span + 1.5));
  const match = bestLag(coarse, coarseSec, notes, maxLag, duration);
  const support = alignedNotes(coarse, coarseSec, notes, match.lag);
  const clear = support >= 0.45 && match.peak > 0;

  let offsetSec: number;
  let fallback = false;
  if (clear) {
    const fineHop = hopSamples(input.sampleRate, REFINE_HOP_SEC);
    const fine = hopEnergy(transients, fineHop);
    offsetSec = refineLag(fine, fineHop / input.sampleRate, notes, match.lag, duration);
  } else {
    offsetSec = firstOnset - notes[0];
    fallback = true;
  }

  const offsetMs = Math.round(offsetSec * 1000);
  return {
    offsetMs,
    applied: true,
    kind: input.kind,
    fallback,
    message: syncMessage(offsetMs, input.kind, fallback),
  };
}

function activityNotes(times: number[]): number[] {
  const sorted = times.filter((time) => Number.isFinite(time)).sort((a, b) => a - b);
  if (!sorted.length) return [];
  const start = sorted[0];
  const windowEnd = start + ACTIVITY_SEC;
  const picked: number[] = [];
  for (const time of sorted) {
    if (time < start - 1e-6) continue;
    if (time > windowEnd) break;
    const last = picked[picked.length - 1];
    if (last != null && time - last < 0.02) continue;
    picked.push(time);
    if (picked.length >= 400) break;
  }
  return picked;
}

function emphasizeTransients(samples: Float32Array): Float32Array {
  const out = new Float32Array(samples.length);
  let prev = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    out[i] = sample - prev;
    prev = sample;
  }
  return out;
}

function hopSamples(sampleRate: number, hopSec: number): number {
  return Math.max(1, Math.round(sampleRate * hopSec));
}

function hopEnergy(samples: Float32Array, hop: number): Float32Array {
  const frames = Math.floor(samples.length / hop);
  const out = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame++) {
    let acc = 0;
    const base = frame * hop;
    for (let i = 0; i < hop; i++) {
      const sample = samples[base + i];
      acc += sample * sample;
    }
    out[frame] = acc / hop;
  }
  return out;
}

function flux(energy: Float32Array): Float32Array {
  const out = new Float32Array(energy.length);
  let max = 0;
  for (let i = 1; i < energy.length; i++) {
    const rise = energy[i] - energy[i - 1];
    if (rise > 0) {
      out[i] = rise;
      if (rise > max) max = rise;
    }
  }
  if (max > 0) {
    for (let i = 0; i < out.length; i++) out[i] /= max;
  }
  return out;
}

function peakOf(values: Float32Array): number {
  let max = 0;
  for (const value of values) if (value > max) max = value;
  return max;
}

function firstOnsetSec(envelope: Float32Array, hopSec: number): number {
  const gate = peakOf(envelope) * 0.25;
  if (gate <= 0) return 0;
  for (let i = 0; i < envelope.length; i++) {
    if (envelope[i] >= gate) return i * hopSec;
  }
  return 0;
}

function bestLag(
  envelope: Float32Array,
  frameSec: number,
  notes: number[],
  maxLag: number,
  duration: number,
): { lag: number; peak: number; median: number } {
  const scores: number[] = [];
  let bestLagSec = 0;
  let bestScore = -Infinity;
  const steps = Math.round((maxLag * 2) / frameSec);
  for (let step = 0; step <= steps; step++) {
    const lag = -maxLag + step * frameSec;
    const score = scoreLag(envelope, frameSec, notes, lag, duration, 1);
    scores.push(score);
    if (score > bestScore) {
      bestScore = score;
      bestLagSec = lag;
    }
  }
  scores.sort((a, b) => a - b);
  return { lag: bestLagSec, peak: bestScore, median: scores[Math.floor(scores.length / 2)] ?? 0 };
}

function alignedNotes(envelope: Float32Array, frameSec: number, notes: number[], lag: number): number {
  if (!notes.length) return 0;
  let hits = 0;
  for (const note of notes) {
    const index = Math.round((note + lag) / frameSec);
    if ((envelope[index] ?? 0) >= 0.2) hits += 1;
  }
  return hits / notes.length;
}

function refineLag(
  energy: Float32Array,
  frameSec: number,
  notes: number[],
  coarse: number,
  duration: number,
): number {
  let best = coarse;
  let bestScore = -Infinity;
  const radius = 0.04;
  const steps = Math.round((radius * 2) / frameSec);
  for (let step = 0; step <= steps; step++) {
    const lag = coarse - radius + step * frameSec;
    const score = scoreLag(energy, frameSec, notes, lag, duration, 6);
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  return best;
}

function scoreLag(
  frames: Float32Array,
  hopSec: number,
  notes: number[],
  lag: number,
  duration: number,
  radius: number,
): number {
  let score = 0;
  for (const note of notes) {
    const at = note + lag;
    if (at < 0 || at >= duration) continue;
    const index = Math.round(at / hopSec);
    for (let k = -radius; k <= radius; k++) {
      const frame = index + k;
      if (frame < 0 || frame >= frames.length) continue;
      const weight = 1 - Math.abs(k) / (radius + 1);
      score += frames[frame] * weight;
    }
  }
  return score;
}

function syncMessage(offsetMs: number, kind: SyncKind, fallback: boolean): string {
  const value = formatOffsetMs(offsetMs);
  if (kind === "drums" && !fallback) return `Encaixe automático: ${value} pela bateria separada.`;
  if (kind === "drums") return `Encaixe pelo primeiro ataque da bateria: ${value}.`;
  const hint = " Separar a bateria com o Demucs deixa o encaixe bem mais preciso.";
  if (fallback) return `Encaixe pelo primeiro ataque do áudio: ${value}.${hint}`;
  return `Encaixe automático: ${value}.${hint}`;
}
