import { inferAutoSticking, isFootPiece, isHand } from "../notation/sticking";
import { resolvePublicAssetUrl } from "../audio/startScreenTheme";
import type { PieceId } from "../types/score";
import {
  CHART_VERSION,
  MAX_BPM,
  MAX_VELOCITY,
  MIN_BPM,
  MIN_VELOCITY,
  beatsPerBar,
  cloneChart,
  isStudioVoice,
  type ChartParseResult,
  type SongChart,
  type SongChartAudio,
  type SongChartNote,
  type SongChartSection,
} from "./types";

const MAX_IMPORT_BYTES = 2_000_000;
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasBlockedKey(value: Record<string, unknown>): boolean {
  return Object.keys(value).some((key) => BLOCKED_KEYS.has(key));
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clampVelocity(value: number): number {
  return Math.max(MIN_VELOCITY, Math.min(MAX_VELOCITY, Math.round(value)));
}

function looksLikeLegacyScore(value: Record<string, unknown>): boolean {
  if (!Array.isArray(value.notes) || value.notes.length === 0) return false;
  const first = value.notes[0];
  return isRecord(first) && typeof first.piece === "string" && "bar" in first;
}

function looksLikeSongJson(value: Record<string, unknown>): boolean {
  return Array.isArray(value.notes) && isRecord(value.notes[0]) && typeof (value.notes[0] as Record<string, unknown>).lane === "string";
}

function sanitizeAudioUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("data:") || lower.startsWith("blob:") || lower.startsWith("javascript:")) return null;
  if (trimmed.includes("base64,")) return null;
  return trimmed;
}

function parseAudio(value: unknown, errors: string[]): SongChartAudio | undefined {
  if (value == null) return undefined;
  if (!isRecord(value)) {
    errors.push("audio deve ser um objeto");
    return undefined;
  }
  if (hasBlockedKey(value)) {
    errors.push("audio contém chaves inválidas");
    return undefined;
  }
  const audio: SongChartAudio = {};
  const drumless = sanitizeAudioUrl(value.drumlessUrl ?? value.backing ?? value.no_drums);
  const fullMix = sanitizeAudioUrl(value.fullMixUrl ?? value.mix);
  if (drumless) audio.drumlessUrl = drumless;
  if (fullMix) audio.fullMixUrl = fullMix;
  const offset = asFiniteNumber(value.offsetSec);
  if (value.offsetSec != null && offset == null) errors.push("audio.offsetSec deve ser um número");
  if (offset != null) audio.offsetSec = offset;
  return Object.keys(audio).length ? audio : undefined;
}

function parseTimeSignature(value: unknown, errors: string[]): [number, number] {
  if (Array.isArray(value) && value.length >= 2) {
    const numerator = asFiniteNumber(value[0]);
    const denominator = asFiniteNumber(value[1]);
    if (numerator && denominator && numerator > 0 && denominator > 0) {
      return [Math.round(numerator), Math.round(denominator)];
    }
  }
  if (isRecord(value)) {
    const numerator = asFiniteNumber(value.numerator);
    const denominator = asFiniteNumber(value.denominator);
    if (numerator && denominator && numerator > 0 && denominator > 0) {
      return [Math.round(numerator), Math.round(denominator)];
    }
  }
  errors.push("timeSignature deve ser [numerador, denominador]");
  return [4, 4];
}

function parseSections(value: unknown, errors: string[], lastBar: number): SongChartSection[] {
  if (value == null) {
    return [{ id: "sec_main", name: "Música", type: "groove", startBar: 0, endBar: Math.max(0, lastBar) }];
  }
  if (!Array.isArray(value)) {
    errors.push("sections deve ser uma lista");
    return [];
  }
  const sections: SongChartSection[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item) || hasBlockedKey(item)) {
      errors.push(`sections[${i}] inválida`);
      continue;
    }
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name) {
      errors.push(`sections[${i}].name é obrigatório`);
      continue;
    }
    const startBar = Math.max(0, Math.round(asFiniteNumber(item.startBar) ?? 0));
    let endBar = asFiniteNumber(item.endBar);
    if (endBar == null && asFiniteNumber(item.barCount) != null) {
      endBar = startBar + Math.max(1, Math.round(item.barCount as number)) - 1;
    }
    const resolvedEnd = Math.max(startBar, Math.round(endBar ?? startBar));
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `sec_${i}`;
    const section: SongChartSection = { id, name, startBar, endBar: resolvedEnd };
    if (typeof item.type === "string" && item.type.trim()) section.type = item.type.trim();
    if (typeof item.kind === "string" && item.kind.trim()) section.type = item.kind.trim();
    sections.push(section);
  }
  if (!sections.length) {
    sections.push({ id: "sec_main", name: "Música", type: "groove", startBar: 0, endBar: Math.max(0, lastBar) });
  }
  sections.sort((a, b) => a.startBar - b.startBar);
  return sections;
}

function expectedTimeSec(bar: number, beat: number, bpm: number, beats: number, offsetSec: number): number {
  const quarters = bar * beats + beat;
  return Math.round(((quarters * 60) / bpm + offsetSec) * 1000) / 1000;
}

function parseNotes(
  value: unknown,
  errors: string[],
  bpm: number,
  beats: number,
  offsetSec: number,
): SongChartNote[] {
  if (!Array.isArray(value)) {
    errors.push("notes deve ser uma lista");
    return [];
  }
  const notes: SongChartNote[] = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    const path = `notes[${i}]`;
    if (!isRecord(item) || hasBlockedKey(item)) {
      errors.push(`${path} inválida`);
      continue;
    }
    const voiceRaw = typeof item.voice === "string" ? item.voice : typeof item.piece === "string" ? item.piece : "";
    if (!isStudioVoice(voiceRaw)) {
      errors.push(`${path}: voz desconhecida (${String(voiceRaw || item.voice || item.piece)})`);
      continue;
    }
    const voice = voiceRaw;
    const barNum = asFiniteNumber(item.bar);
    const beatNum = asFiniteNumber(item.beat) ?? asFiniteNumber(item.t);
    if (barNum == null || barNum < 0) {
      errors.push(`${path}.bar deve ser um número >= 0`);
      continue;
    }
    if (beatNum == null || beatNum < 0) {
      errors.push(`${path}.beat deve ser um número >= 0`);
      continue;
    }
    const velocityRaw = asFiniteNumber(item.velocity) ?? asFiniteNumber(item.vel) ?? 100;
    if (item.velocity != null || item.vel != null) {
      if (velocityRaw < MIN_VELOCITY || velocityRaw > MAX_VELOCITY) {
        errors.push(`${path}.velocity deve estar entre 1 e 127`);
        continue;
      }
    }
    const bar = Math.round(barNum);
    const beat = Math.round(beatNum * 1000) / 1000;
    const computed = expectedTimeSec(bar, beat, bpm, beats, offsetSec);
    const given = asFiniteNumber(item.timeSec) ?? asFiniteNumber(item.time);
    const timeSec = given == null || Math.abs(given - computed) > 0.05 ? computed : Math.round(given * 1000) / 1000;
    const note: SongChartNote = {
      timeSec,
      bar,
      beat,
      voice,
      velocity: clampVelocity(velocityRaw),
    };
    if (typeof item.id === "string" && item.id.trim()) note.id = item.id.trim();
    if (typeof item.sectionId === "string" && item.sectionId.trim()) note.sectionId = item.sectionId.trim();
    if (!isFootPiece(voice) && voice !== "kick" && isHand(item.hand)) note.hand = item.hand;
    if (!isFootPiece(voice) && voice !== "kick" && isHand(item.graceHand)) note.graceHand = item.graceHand;
    notes.push(note);
  }
  notes.sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.voice.localeCompare(b.voice));
  return notes;
}

function applyMissingHands(chart: SongChart): SongChart {
  const needsSolve = chart.notes.some((note) => note.voice !== "kick" && !isFootPiece(note.voice) && note.hand == null);
  if (!needsSolve) {
    return {
      ...chart,
      notes: chart.notes.map((note) => {
        if (note.voice === "kick" || isFootPiece(note.voice)) {
          const copy = { ...note };
          delete copy.hand;
          delete copy.graceHand;
          return copy;
        }
        return note;
      }),
    };
  }
  const solved = inferAutoSticking(
    chart.notes.map((note) => ({
      bar: note.bar,
      t: note.beat,
      piece: note.voice as PieceId,
      vel: note.velocity,
      hand: note.hand,
    })),
    { bpm: chart.bpm, beatsPerBar: beatsPerBar(chart.timeSignature) },
  );
  return {
    ...chart,
    notes: chart.notes.map((note, index) => {
      const next = { ...note };
      if (note.voice === "kick" || isFootPiece(note.voice)) {
        delete next.hand;
        delete next.graceHand;
        return next;
      }
      const hand = solved[index]?.hand;
      if (hand === "R" || hand === "L") next.hand = hand;
      return next;
    }),
  };
}

function fromLegacyScore(value: Record<string, unknown>, errors: string[]): SongChart | null {
  const title = typeof value.title === "string" ? value.title.trim() : "";
  if (!title) errors.push("title é obrigatório");
  const bpm = asFiniteNumber(value.bpm);
  if (bpm == null || bpm < MIN_BPM || bpm > MAX_BPM) errors.push(`bpm deve estar entre ${MIN_BPM} e ${MAX_BPM}`);
  const timeSignature = parseTimeSignature(value.timeSignature, errors);
  const safeBpm = bpm && bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : 120;
  const beats = beatsPerBar(timeSignature);
  const notes = parseNotes(value.notes, errors, safeBpm, beats, 0);
  const lastBar = notes.reduce((max, note) => Math.max(max, note.bar), 0);
  const sections = parseSections(value.sections, errors, lastBar);
  if (errors.length) return null;
  return applyMissingHands({
    version: CHART_VERSION,
    title,
    artist: typeof value.artist === "string" ? value.artist.trim() : "",
    bpm: safeBpm,
    timeSignature,
    audio: parseAudio(value.audio, errors),
    sections,
    notes,
  });
}

/**
 * Validate and normalize Chart JSON v1.0 (and compatible Score JSON).
 * Recalculates timing, sorts notes, strips kick hands, and solves missing R/L.
 */
export function parseChartJson(input: unknown): ChartParseResult {
  if (!isRecord(input)) return { ok: false, errors: ["O arquivo JSON deve ser um objeto."] };
  if (hasBlockedKey(input)) return { ok: false, errors: ["O arquivo JSON contém chaves inválidas."] };

  if (looksLikeSongJson(input)) {
    return {
      ok: false,
      errors: ["Este JSON é um song.json (lanes). Exporte ou importe um Chart JSON v1.0 com notes[].voice."],
    };
  }

  const errors: string[] = [];
  if (looksLikeLegacyScore(input)) {
    const chart = fromLegacyScore(input, errors);
    if (!chart || errors.length) return { ok: false, errors: errors.length ? errors : ["Não foi possível ler o score."] };
    return { ok: true, chart };
  }

  const version = input.version;
  if (version !== CHART_VERSION && version !== 1 && version !== "1") {
    errors.push('version deve ser "1.0"');
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) errors.push("title é obrigatório");
  const artist = typeof input.artist === "string" ? input.artist.trim() : "";

  const bpm = asFiniteNumber(input.bpm);
  if (bpm == null) errors.push("bpm é obrigatório");
  else if (bpm < MIN_BPM || bpm > MAX_BPM) errors.push(`bpm deve estar entre ${MIN_BPM} e ${MAX_BPM}`);

  const timeSignature = parseTimeSignature(input.timeSignature, errors);
  const audio = parseAudio(input.audio, errors);
  const offsetSec = audio?.offsetSec ?? 0;
  const safeBpm = bpm && bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : 120;
  const notes = parseNotes(input.notes, errors, safeBpm, beatsPerBar(timeSignature), offsetSec);
  const lastBar = notes.reduce((max, note) => Math.max(max, note.bar), 0);
  const sections = parseSections(input.sections, errors, lastBar);

  if (errors.length) return { ok: false, errors };

  const chart = applyMissingHands({
    version: CHART_VERSION,
    title,
    artist,
    bpm: safeBpm,
    timeSignature,
    audio,
    sections,
    notes,
    meters: parseMeterChanges(input.meters, errors),
    tempos: parseTempoChanges(input.tempos, errors),
    subdivisions: parseSubdivisionChanges(input.subdivisions, errors),
  });
  if (errors.length) return { ok: false, errors };
  return { ok: true, chart };
}

function parseMeterChanges(value: unknown, errors: string[]): SongChart["meters"] {
  if (value == null) return undefined;
  if (!Array.isArray(value)) {
    errors.push("meters deve ser uma lista");
    return undefined;
  }
  const meters: NonNullable<SongChart["meters"]> = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item)) {
      errors.push(`meters[${i}] inválido`);
      continue;
    }
    const bar = asFiniteNumber(item.bar);
    const numerator = asFiniteNumber(item.numerator);
    const denominator = asFiniteNumber(item.denominator);
    if (bar == null || bar < 0 || !numerator || !denominator) {
      errors.push(`meters[${i}] precisa de bar, numerator e denominator`);
      continue;
    }
    meters.push({ bar: Math.round(bar), numerator: Math.round(numerator), denominator: Math.round(denominator) });
  }
  return meters.length ? meters : undefined;
}

function parseTempoChanges(value: unknown, errors: string[]): SongChart["tempos"] {
  if (value == null) return undefined;
  if (!Array.isArray(value)) {
    errors.push("tempos deve ser uma lista");
    return undefined;
  }
  const tempos: NonNullable<SongChart["tempos"]> = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item)) {
      errors.push(`tempos[${i}] inválido`);
      continue;
    }
    const bar = asFiniteNumber(item.bar);
    const bpm = asFiniteNumber(item.bpm);
    if (bar == null || bar < 0 || bpm == null || bpm < MIN_BPM || bpm > MAX_BPM) {
      errors.push(`tempos[${i}] precisa de bar e bpm entre ${MIN_BPM} e ${MAX_BPM}`);
      continue;
    }
    tempos.push({ bar: Math.round(bar), bpm });
  }
  return tempos.length ? tempos : undefined;
}

function parseSubdivisionChanges(value: unknown, errors: string[]): SongChart["subdivisions"] {
  if (value == null) return undefined;
  if (!Array.isArray(value)) {
    errors.push("subdivisions deve ser uma lista");
    return undefined;
  }
  const subdivisions: NonNullable<SongChart["subdivisions"]> = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (!isRecord(item)) {
      errors.push(`subdivisions[${i}] inválido`);
      continue;
    }
    const bar = asFiniteNumber(item.bar);
    if (bar == null || bar < 0 || (item.subdivision !== "sixteenth" && item.subdivision !== "triplet")) {
      errors.push(`subdivisions[${i}] precisa de bar e subdivision sixteenth|triplet`);
      continue;
    }
    subdivisions.push({ bar: Math.round(bar), subdivision: item.subdivision });
  }
  return subdivisions.length ? subdivisions : undefined;
}

export function parseChartText(text: string): ChartParseResult {
  if (text.length > MAX_IMPORT_BYTES) {
    return { ok: false, errors: ["O arquivo JSON é grande demais para importar."] };
  }
  try {
    return parseChartJson(JSON.parse(text) as unknown);
  } catch {
    return { ok: false, errors: ["Não foi possível ler o JSON. Verifique se o arquivo está bem formado."] };
  }
}

export async function parseChartFile(file: File): Promise<ChartParseResult> {
  if (file.size > MAX_IMPORT_BYTES) {
    return { ok: false, errors: ["O arquivo JSON é grande demais para importar."] };
  }
  const name = file.name.toLowerCase();
  if (!name.endsWith(".json")) {
    return { ok: false, errors: ["Escolha um arquivo .json."] };
  }
  try {
    return parseChartText(await file.text());
  } catch {
    return { ok: false, errors: ["Não foi possível ler o arquivo."] };
  }
}

export function serializeChart(chart: SongChart): string {
  const clean = cloneChart(chart);
  clean.notes = clean.notes.map((note) => {
    const copy = { ...note };
    if (copy.voice === "kick") delete copy.hand;
    return copy;
  });
  if (clean.audio) {
    const drumless = sanitizeAudioUrl(clean.audio.drumlessUrl);
    const fullMix = sanitizeAudioUrl(clean.audio.fullMixUrl);
    clean.audio = {
      drumlessUrl: drumless,
      fullMixUrl: fullMix,
      offsetSec: clean.audio.offsetSec,
    };
  }
  return `${JSON.stringify(clean, null, 2)}\n`;
}

export function sanitizedChartFileName(title: string): string {
  const safe = title.replace(/[^\w\u00C0-\u024f\- ]+/g, "").trim() || "musica";
  return `${safe}.chart.json`;
}

export function downloadChart(chart: SongChart): void {
  const blob = new Blob([serializeChart(chart)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizedChartFileName(chart.title);
  link.click();
  URL.revokeObjectURL(url);
}

export function resolveChartAudioUrl(url: string | null | undefined): string | null {
  const clean = sanitizeAudioUrl(url);
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  return resolvePublicAssetUrl(clean);
}

export function applyAutoSticking(chart: SongChart): SongChart {
  const solved = inferAutoSticking(
    chart.notes.map((note) => ({
      bar: note.bar,
      t: note.beat,
      piece: note.voice as PieceId,
      vel: note.velocity,
      hand: note.hand,
    })),
    { bpm: chart.bpm, beatsPerBar: beatsPerBar(chart.timeSignature) },
  );
  return {
    ...cloneChart(chart),
    notes: chart.notes.map((note, index) => {
      const next = { ...note };
      if (note.voice === "kick" || isFootPiece(note.voice)) {
        delete next.hand;
        delete next.graceHand;
        return next;
      }
      const hand = solved[index]?.hand;
      if (hand === "R" || hand === "L") next.hand = hand;
      else delete next.hand;
      return next;
    }),
  };
}

