import { isHand } from "../notation/sticking";
import { laneIndex, normalizeLane } from "./lanes";
import { roundSec, secondsAtTick } from "./time";
import {
  SONG_VERSION,
  type NoteFlags,
  type Song,
  type SongAudio,
  type SongNote,
  type SongParseResult,
  type SongSection,
  type SongSource,
  type TempoEvent,
  type TimeSignatureEvent,
  type UnmappedNote,
} from "./types";

const FLAG_KEYS = ["accent", "ghost", "open", "pedal", "cymbal"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanFlags(raw: unknown, errors: string[], path: string): NoteFlags | undefined {
  if (raw == null) return undefined;
  if (!isRecord(raw)) {
    errors.push(`${path}: flags deve ser um objeto`);
    return undefined;
  }
  const flags: NoteFlags = {};
  for (const key of FLAG_KEYS) {
    if (raw[key] == null) continue;
    if (typeof raw[key] !== "boolean") {
      errors.push(`${path}.flags.${key}: esperado booleano`);
      continue;
    }
    if (raw[key]) flags[key] = true;
  }
  return Object.keys(flags).length ? flags : undefined;
}

function looksLikeLegacyScore(value: Record<string, unknown>): boolean {
  if (!Array.isArray(value.notes) || value.notes.length === 0) return false;
  const first = value.notes[0];
  return isRecord(first) && typeof first.piece === "string" && "bar" in first;
}

/**
 * Validate and normalize a song.json value.
 * Tick-based notes get `time` filled from the tempo map. Empty flags are dropped.
 */
export function parseSong(input: unknown): SongParseResult {
  if (!isRecord(input)) return { ok: false, errors: ["song.json deve ser um objeto"] };
  if (looksLikeLegacyScore(input)) {
    return {
      ok: false,
      errors: [
        "Este JSON é um score antigo do treino (bar + piece), não um song.json. O seletor Treino continua carregando esses scores.",
      ],
    };
  }

  const errors: string[] = [];
  if (input.version !== SONG_VERSION) {
    errors.push(`version deve ser ${SONG_VERSION}`);
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) errors.push("title é obrigatório");
  const artist = typeof input.artist === "string" ? input.artist.trim() : "";

  const resolution = typeof input.resolution === "number" ? input.resolution : 480;
  if (!Number.isInteger(resolution) || resolution <= 0) {
    errors.push("resolution deve ser um inteiro positivo (ticks por semínima)");
  }

  const offsetMs = typeof input.offsetMs === "number" && Number.isFinite(input.offsetMs) ? Math.round(input.offsetMs) : 0;
  if (input.offsetMs != null && (typeof input.offsetMs !== "number" || !Number.isFinite(input.offsetMs))) {
    errors.push("offsetMs deve ser um número (milissegundos)");
  }

  const tempo = parseTempo(input.tempo, errors);
  const timeSignatures = parseSignatures(input.timeSignatures, errors);
  const audio = parseAudio(input.audio, errors);
  const sections = parseSections(input.sections, errors);
  const notes = parseNotes(input.notes, errors, resolution, tempo, offsetMs);
  const source = parseSource(input.source, errors);

  if (errors.length) return { ok: false, errors };

  const song: Song = {
    version: SONG_VERSION,
    title,
    artist,
    resolution,
    offsetMs,
    tempo,
    timeSignatures,
    notes,
  };
  if (audio) song.audio = audio;
  if (sections.length) song.sections = sections;
  if (source) song.source = source;
  return { ok: true, song };
}

export function assertSong(input: unknown): Song {
  const parsed = parseSong(input);
  if (!parsed.ok) throw new Error(parsed.errors.join("; "));
  return parsed.song;
}

function parseTempo(value: unknown, errors: string[]): TempoEvent[] {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push("tempo deve ter ao menos um evento { tick, bpm }");
    return [{ tick: 0, bpm: 120 }];
  }
  const events: TempoEvent[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item) || typeof item.tick !== "number" || typeof item.bpm !== "number") {
      errors.push(`tempo[${i}]: esperado { tick, bpm }`);
      continue;
    }
    if (!Number.isFinite(item.tick) || item.tick < 0) errors.push(`tempo[${i}].tick inválido`);
    if (!Number.isFinite(item.bpm) || item.bpm <= 0) errors.push(`tempo[${i}].bpm deve ser > 0`);
    events.push({ tick: item.tick, bpm: item.bpm });
  }
  events.sort((a, b) => a.tick - b.tick);
  const merged: TempoEvent[] = [];
  for (const event of events) {
    const last = merged[merged.length - 1];
    if (last && last.tick === event.tick) last.bpm = event.bpm;
    else merged.push(event);
  }
  if (!merged.length) errors.push("tempo não tem eventos válidos");
  return merged.length ? merged : [{ tick: 0, bpm: 120 }];
}

function parseSignatures(value: unknown, errors: string[]): TimeSignatureEvent[] {
  if (value == null) return [{ tick: 0, numerator: 4, denominator: 4 }];
  if (!Array.isArray(value)) {
    errors.push("timeSignatures deve ser uma lista");
    return [{ tick: 0, numerator: 4, denominator: 4 }];
  }
  const events: TimeSignatureEvent[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item)) {
      errors.push(`timeSignatures[${i}] inválido`);
      continue;
    }
    const tick = typeof item.tick === "number" ? item.tick : 0;
    const numerator = item.numerator;
    const denominator = item.denominator;
    if (typeof numerator !== "number" || typeof denominator !== "number" || numerator <= 0 || denominator <= 0) {
      errors.push(`timeSignatures[${i}]: numerador e denominador devem ser > 0`);
      continue;
    }
    events.push({ tick, numerator, denominator });
  }
  if (!events.length) return [{ tick: 0, numerator: 4, denominator: 4 }];
  events.sort((a, b) => a.tick - b.tick);
  return events;
}

function parseAudio(value: unknown, errors: string[]): SongAudio | undefined {
  if (value == null) return undefined;
  if (!isRecord(value)) {
    errors.push("audio deve ser um objeto");
    return undefined;
  }
  const audio: SongAudio = {};
  for (const key of ["backing", "no_drums", "drums", "mix"] as const) {
    const item = value[key];
    if (item == null) continue;
    if (typeof item !== "string") {
      errors.push(`audio.${key} deve ser um nome de arquivo`);
      continue;
    }
    const name = item.trim();
    if (name) audio[key] = name;
  }
  return Object.keys(audio).length ? audio : undefined;
}

function parseSections(value: unknown, errors: string[]): SongSection[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    errors.push("sections deve ser uma lista");
    return [];
  }
  const sections: SongSection[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item) || typeof item.name !== "string" || typeof item.tick !== "number") {
      errors.push(`sections[${i}]: esperado { tick, name }`);
      continue;
    }
    const name = item.name.trim();
    if (!name) continue;
    sections.push({ tick: item.tick, name });
  }
  sections.sort((a, b) => a.tick - b.tick);
  return sections;
}

function parseNotes(
  value: unknown,
  errors: string[],
  resolution: number,
  tempo: TempoEvent[],
  offsetMs: number,
): SongNote[] {
  if (!Array.isArray(value)) {
    errors.push("notes deve ser uma lista");
    return [];
  }
  const notes: SongNote[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    const path = `notes[${i}]`;
    if (!isRecord(item)) {
      errors.push(`${path} inválida`);
      continue;
    }
    const lane = typeof item.lane === "string" ? normalizeLane(item.lane) : null;
    if (!lane) {
      errors.push(`${path}.lane desconhecida (${String(item.lane)})`);
      continue;
    }
    const hasTick = typeof item.tick === "number" && Number.isFinite(item.tick);
    const hasTime = typeof item.time === "number" && Number.isFinite(item.time);
    if (!hasTick && !hasTime) {
      errors.push(`${path}: informe time (segundos) e/ou tick`);
      continue;
    }
    if (typeof item.velocity !== "number" || !Number.isFinite(item.velocity)) {
      errors.push(`${path}.velocity deve ser um número de 1 a 127`);
      continue;
    }
    const velocity = Math.round(item.velocity);
    if (velocity < 1 || velocity > 127) {
      errors.push(`${path}.velocity deve estar entre 1 e 127`);
      continue;
    }
    const flags = cleanFlags(item.flags, errors, path);
    const tick = hasTick ? item.tick as number : undefined;
    const time = hasTick
      ? roundSec(secondsAtTick(tick as number, resolution, tempo, offsetMs / 1000))
      : roundSec(item.time as number);
    const note: SongNote = { time, lane, velocity };
    if (tick != null) note.tick = tick;
    if (flags) note.flags = flags;
    if (lane !== "kick" && !flags?.pedal) {
      if (isHand(item.hand)) note.hand = item.hand;
      if (isHand(item.graceHand)) note.graceHand = item.graceHand;
    }
    notes.push(note);
  }
  notes.sort((a, b) => {
    const ta = a.tick ?? Number.POSITIVE_INFINITY;
    const tb = b.tick ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    const timeDelta = (a.time ?? 0) - (b.time ?? 0);
    if (timeDelta !== 0) return timeDelta;
    return laneIndex(a.lane) - laneIndex(b.lane);
  });
  return notes;
}

function parseSource(value: unknown, errors: string[]): SongSource | undefined {
  if (value == null) return undefined;
  if (!isRecord(value)) {
    errors.push("source deve ser um objeto");
    return undefined;
  }
  const source: SongSource = {};
  if (typeof value.format === "string") source.format = value.format as SongSource["format"];
  if (typeof value.fileName === "string") source.fileName = value.fileName;
  if (typeof value.trackName === "string") source.trackName = value.trackName;
  if (typeof value.difficulty === "string") source.difficulty = value.difficulty;
  if (value.drumStyle === "4-lane" || value.drumStyle === "pro" || value.drumStyle === "5-lane") {
    source.drumStyle = value.drumStyle;
  }
  if (typeof value.charter === "string" && value.charter.trim()) source.charter = value.charter.trim();
  if (Array.isArray(value.warnings)) {
    source.warnings = value.warnings.filter((item): item is string => typeof item === "string");
  }
  if (Array.isArray(value.unmapped)) {
    const unmapped: UnmappedNote[] = [];
    for (const item of value.unmapped) {
      if (!isRecord(item) || typeof item.note !== "number" || typeof item.count !== "number") continue;
      unmapped.push({
        note: item.note,
        count: item.count,
        label: typeof item.label === "string" ? item.label : undefined,
      });
    }
    if (unmapped.length) source.unmapped = unmapped;
  }
  return Object.keys(source).length ? source : undefined;
}
