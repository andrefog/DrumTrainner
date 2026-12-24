import type { Difficulty, RawHit } from "../import/drumMap";

export type InstrumentNote = {
  beat: number;
  midi: number;
  durationBeats: number;
  velocity: number;
};

export type InstrumentPart = {
  id: string;
  label: string;
  notes: InstrumentNote[];
};

type NamedTrack = {
  name: string;
  channel: number;
  notes: RawHit[];
};

const CHART_FAMILIES: { suffix: string; label: string; low: number }[] = [
  { suffix: "doubleguitar", label: "Guitarra", low: 64 },
  { suffix: "doublebass", label: "Baixo", low: 40 },
  { suffix: "rhythm", label: "Guitarra", low: 64 },
  { suffix: "single", label: "Guitarra", low: 64 },
  { suffix: "vocals", label: "Voz", low: 67 },
  { suffix: "vocal", label: "Voz", low: 67 },
  { suffix: "bass", label: "Baixo", low: 40 },
  { suffix: "keys", label: "Teclado", low: 60 },
];

const DIFFICULTY_PREFIX = ["easy", "medium", "hard", "expert"] as const;

/** PT-BR family when the track name is a known instrument. Otherwise the MIDI name. */
export function labelForTrack(name: string): string {
  const text = name.trim();
  if (/guitar|rhythm|gtr|guitarra/i.test(text)) return "Guitarra";
  if (/bass|baixo/i.test(text)) return "Baixo";
  if (/vocal|voz|sing/i.test(text)) return "Voz";
  if (/key|piano|tecl|organ/i.test(text)) return "Teclado";
  if (/drum|bateria/i.test(text)) return "Bateria";
  return text || "Outros";
}

/**
 * True for Clone Hero / Rock Band gameplay or engine-metadata MIDI tracks
 * (e.g. `PART GUITAR`, `PART BASS`, `PART KEYS`, `BEAT`, `EVENTS`, `VENUE`, `HARM1`–`3`, `T1 GEMS`).
 * These tracks encode colored fret gems or lighting/beat cues rather than real musical pitches
 * and MUST never be played as melodic instruments or shown in the MIDI Mix.
 */
export function isNonMusicalGameplayTrack(name: string): boolean {
  const normalized = name.trim();
  if (!normalized) return false;
  if (/^part[\s_-]/i.test(normalized)) return true;
  if (/^(beat|events|venue|t1[\s_-]+gems|harm[123]|real_keys_anim_[lh]|camera|lighting|crowd|triggers|stage)$/i.test(normalized)) {
    return true;
  }
  return false;
}

export function melodicPartsFromMidi(source: { ppq: number; tracks: NamedTrack[] }, drumIndex: number): InstrumentPart[] {
  const ppq = source.ppq > 0 ? source.ppq : 480;
  const parts: InstrumentPart[] = [];
  source.tracks.forEach((track, index) => {
    if (index === drumIndex || isDrumTrack(track) || isNonMusicalGameplayTrack(track.name)) return;
    const notes = track.notes
      .map((note) =>
        toNote(
          note.tick / ppq,
          normalizeMusicalPitch(note.value),
          (note.durationTicks || ppq / 4) / ppq,
          note.velocity,
        ),
      )
      .filter((note): note is InstrumentNote => note != null);
    if (!notes.length) return;
    parts.push({ id: `midi-${index}`, label: labelForTrack(track.name), notes: sortNotes(notes) });
  });
  return disambiguate(parts);
}

/** Clone Hero sections other than drums, at the difficulty she picked. Expert+ uses the expert chart. */
export function melodicPartsFromChart(text: string, resolution: number, difficulty: Difficulty): InstrumentPart[] {
  const want = difficulty === "expert+" ? "expert" : difficulty;
  const ppq = resolution > 0 ? resolution : 192;
  const buckets = new Map<string, { label: string; low: number; notes: InstrumentNote[] }>();
  let section = "";
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1].toLowerCase().replace(/\s+/g, "");
      continue;
    }
    const family = chartFamily(section, want);
    if (!family) continue;
    const timed = /^(\d+)\s*=\s*N\s+(\d+)/i.exec(line);
    if (!timed) continue;
    const tick = Number(timed[1]);
    const fret = Number(timed[2]);
    const sustain = Number(line.split(/\s+/)[4] ?? 0);
    const note = toNote(tick / ppq, family.low + Math.max(0, Math.min(7, fret)), (Number.isFinite(sustain) ? sustain : 0) / ppq, 100);
    if (!note) continue;
    const bucket = buckets.get(family.label) ?? { label: family.label, low: family.low, notes: [] };
    bucket.notes.push(note);
    buckets.set(family.label, bucket);
  }
  const parts: InstrumentPart[] = [];
  for (const bucket of buckets.values()) {
    if (!bucket.notes.length) continue;
    parts.push({ id: `chart-${bucket.label}`, label: bucket.label, notes: sortNotes(bucket.notes) });
  }
  return disambiguate(parts);
}

function chartFamily(section: string, difficulty: string): { label: string; low: number } | null {
  if (!section.startsWith(difficulty)) return null;
  if (!DIFFICULTY_PREFIX.some((prefix) => section.startsWith(prefix))) return null;
  const rest = section.slice(difficulty.length);
  return CHART_FAMILIES.find((family) => family.suffix === rest) ?? null;
}

function isDrumTrack(track: NamedTrack): boolean {
  if (track.channel === 9) return true;
  return /drum|bateria|percussion/i.test(track.name);
}

/** Preserve real GM MIDI pitches (24..96) faithfully; fold extreme out-of-range notes by exact octaves. */
function normalizeMusicalPitch(value: number): number {
  if (!Number.isFinite(value)) return 60;
  let pitch = Math.round(value);
  while (pitch < 24) pitch += 12;
  while (pitch > 96) pitch -= 12;
  return pitch;
}

/** Real pitches pass through. Chart frets and high Rock Band gems land in the family range. */
export function pitchForMidi(name: string, value: number): number {
  if (value >= 36 && value <= 84) return value;
  const label = labelForTrack(name);
  const base = label === "Baixo" ? 40 : label === "Voz" ? 62 : label === "Teclado" ? 60 : 52;
  return base + ((value % 12) + 12) % 12;
}

function toNote(beat: number, midi: number, durationBeats: number, velocity: number): InstrumentNote | null {
  if (!Number.isFinite(beat) || !Number.isFinite(midi)) return null;
  return {
    beat,
    midi: Math.max(24, Math.min(96, Math.round(midi))),
    durationBeats: Math.max(0.05, Math.min(2, durationBeats || 0.25)),
    velocity: Math.max(1, Math.min(127, velocity || 100)),
  };
}

function sortNotes(notes: InstrumentNote[]): InstrumentNote[] {
  return [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
}

function disambiguate(parts: InstrumentPart[]): InstrumentPart[] {
  const seen = new Map<string, number>();
  return parts.map((part) => {
    const count = (seen.get(part.label) ?? 0) + 1;
    seen.set(part.label, count);
    if (count === 1) return part;
    return { ...part, label: `${part.label} ${count}` };
  });
}
