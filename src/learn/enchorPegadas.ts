import type { LaneId, NoteFlags } from "../song/types";
import type { Hand } from "../types/score";
import rawEnchorPegadas from "./data/enchorPegadas.json";
import type { LessonChart, LessonMeter, PatternCell, PatternLayer } from "./types";

export type EnchorPegadaSource = {
  song: string;
  artist: string;
  charter: string;
  md5: string;
  format: "mid" | "chart";
  section: string;
  bars: readonly number[];
  subdivision: "binary" | "ternary";
};

export type EnchorPegadaOverride = {
  chart: Extract<LessonChart, { kind: "pattern" }>;
  bars: number;
  meter: LessonMeter;
  bpmMin: number;
  bpmTarget: number;
  source: EnchorPegadaSource;
};

type RawCell = {
  quarter: number;
  lane: string;
  velocity?: number;
  hand?: string;
  graceHand?: string;
  flags?: Record<string, boolean>;
};

type RawLayer = {
  cells: readonly RawCell[];
  onlyBars?: readonly number[];
};

type RawEntry = {
  id: string;
  song: string;
  artist: string;
  charter: string;
  sourceMd5: string;
  sourceFormat: string;
  sourceSection: string;
  sourceBars: readonly number[];
  bpmMin: number;
  bpmTarget: number;
  bars: number;
  meter: readonly number[];
  subdivision: string;
  layers: readonly RawLayer[];
};

const VALID_LANES = new Set<LaneId>(["kick", "snare", "hihat", "tom_a", "tom_m", "surdo", "ride", "crash"]);

function isValidLane(value: string): value is LaneId {
  return VALID_LANES.has(value as LaneId);
}

function parseHand(value?: string): Hand | undefined {
  return value === "R" || value === "L" ? value : undefined;
}

function parseFlags(raw?: Record<string, boolean>): NoteFlags | undefined {
  if (!raw) return undefined;
  const flags: NoteFlags = {};
  if (raw.open) flags.open = true;
  if (raw.pedal) flags.pedal = true;
  if (raw.cymbal) flags.cymbal = true;
  if (raw.accent) flags.accent = true;
  if (raw.ghost) flags.ghost = true;
  return Object.keys(flags).length > 0 ? flags : undefined;
}

function parseCell(raw: RawCell): PatternCell | null {
  if (!Number.isFinite(raw.quarter) || raw.quarter < 0 || !isValidLane(raw.lane)) return null;
  const cell: PatternCell = {
    quarter: raw.quarter,
    lane: raw.lane,
  };
  if (typeof raw.velocity === "number" && Number.isFinite(raw.velocity)) {
    cell.velocity = Math.min(127, Math.max(1, Math.round(raw.velocity)));
  }
  const hand = parseHand(raw.hand);
  if (hand) cell.hand = hand;
  const graceHand = parseHand(raw.graceHand);
  if (graceHand) cell.graceHand = graceHand;
  const flags = parseFlags(raw.flags);
  if (flags) cell.flags = flags;
  return cell;
}

function parseEntry(raw: RawEntry): EnchorPegadaOverride | null {
  if (!raw || !Array.isArray(raw.layers) || raw.layers.length === 0) return null;
  const num = Number(raw.meter?.[0] ?? 4);
  const den = Number(raw.meter?.[1] ?? 4);
  if (!Number.isFinite(num) || num <= 0 || !Number.isFinite(den) || den <= 0) return null;

  const layers: PatternLayer[] = [];
  for (const rawLayer of raw.layers) {
    const cells = (rawLayer.cells ?? []).map(parseCell).filter((c: PatternCell | null): c is PatternCell => c !== null);
    if (cells.length === 0) continue;
    layers.push(rawLayer.onlyBars ? { cells, onlyBars: [...rawLayer.onlyBars] } : { cells });
  }
  if (layers.length === 0) return null;

  const bpmTarget = Math.max(40, Math.min(240, Math.round(raw.bpmTarget)));
  const bpmMin = Math.max(40, Math.min(bpmTarget, Math.round(raw.bpmMin)));
  const bars = Math.max(1, Math.round(raw.bars));

  return {
    chart: { kind: "pattern", layers },
    bars,
    meter: [num, den],
    bpmMin,
    bpmTarget,
    source: {
      song: raw.song,
      artist: raw.artist,
      charter: raw.charter,
      md5: raw.sourceMd5,
      format: raw.sourceFormat === "chart" ? "chart" : "mid",
      section: raw.sourceSection,
      bars: [...(raw.sourceBars ?? [])],
      subdivision: raw.subdivision === "ternary" ? "ternary" : "binary",
    },
  };
}

const OVERRIDES: ReadonlyMap<string, EnchorPegadaOverride> = (() => {
  const map = new Map<string, EnchorPegadaOverride>();
  const record = rawEnchorPegadas as Record<string, RawEntry>;
  for (const [id, raw] of Object.entries(record)) {
    const parsed = parseEntry(raw);
    if (parsed) map.set(id, parsed);
  }
  return map;
})();

export const ENCHOR_PEGADA_IDS: readonly string[] = [...OVERRIDES.keys()];

export function getEnchorPegadaOverride(lessonId: string): EnchorPegadaOverride | null {
  return OVERRIDES.get(lessonId) ?? null;
}
