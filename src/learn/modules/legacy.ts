import { COPY, STICKERS } from "../copy";
import type { LessonDraft } from "../factory";
import type { PatternLayer } from "../types";

/** Steady snare pulse: one hit on every quarter (alternating R L R L). */
export const snarePulse: PatternLayer = {
  cells: [0, 1, 2, 3].map((quarter, i) => ({
    quarter,
    lane: "snare" as const,
    hand: i % 2 === 0 ? ("R" as const) : ("L" as const),
  })),
};

export const snareEighths: PatternLayer = {
  cells: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter, i) => ({
    quarter,
    lane: "snare" as const,
    hand: i % 2 === 0 ? ("R" as const) : ("L" as const),
  })),
};

export const snareRests: PatternLayer = {
  cells: [
    { quarter: 0, lane: "snare", hand: "R" },
    { quarter: 2, lane: "snare", hand: "L" },
  ],
};

export const snareAccents: PatternLayer = {
  cells: [
    { quarter: 0, lane: "snare", velocity: 72, hand: "R" },
    { quarter: 1, lane: "snare", velocity: 122, hand: "L" },
    { quarter: 2, lane: "snare", velocity: 72, hand: "R" },
    { quarter: 3, lane: "snare", velocity: 122, hand: "L" },
  ],
};

export const hatEighthsLayer: PatternLayer = {
  cells: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) => ({ quarter, lane: "hihat" as const, hand: "R" as const })),
};

export const kickSnare: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 1, lane: "snare", hand: "L" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "snare", hand: "L" },
  ],
};

export const tomFill: PatternLayer = {
  cells: [
    { quarter: 0, lane: "tom_a", hand: "R" },
    { quarter: 1, lane: "tom_a", hand: "L" },
    { quarter: 2, lane: "tom_m", hand: "R" },
    { quarter: 3, lane: "surdo", hand: "L" },
  ],
  onlyBars: [2],
};

export const crashOnOne: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 0, lane: "crash", hand: "R" },
    { quarter: 1, lane: "snare", hand: "L" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "snare", hand: "L" },
  ],
};

export const LEGACY_DRAFTS = {
  "c1-pulso": {
    id: "c1-pulso",
    title: COPY.lessons["c1-pulso"].title,
    description: COPY.lessons["c1-pulso"].description,
    badge: "pulse",
    stickerId: STICKERS.caixa.id,
    bpmMin: 60,
    bpmTarget: 80,
    bars: 2,
    targetLaps: { kids: 6, adult: 16 },
    chart: { kind: "pattern", layers: [snarePulse] },
  },
  "c1-colcheias": {
    id: "c1-colcheias",
    title: COPY.lessons["c1-colcheias"].title,
    description: COPY.lessons["c1-colcheias"].description,
    badge: "eighths",
    stickerId: STICKERS.colcheias.id,
    bpmMin: 52,
    bpmTarget: 68,
    bars: 2,
    targetLaps: { kids: 6, adult: 14 },
    chart: { kind: "pattern", layers: [snareEighths] },
  },
  "c1-pausas": {
    id: "c1-pausas",
    title: COPY.lessons["c1-pausas"].title,
    description: COPY.lessons["c1-pausas"].description,
    badge: "rest",
    stickerId: STICKERS.pausas.id,
    bpmMin: 60,
    bpmTarget: 80,
    bars: 2,
    targetLaps: { kids: 6, adult: 16 },
    chart: { kind: "pattern", layers: [snareRests] },
  },
  "c1-acentos": {
    id: "c1-acentos",
    title: COPY.lessons["c1-acentos"].title,
    description: COPY.lessons["c1-acentos"].description,
    badge: "accent",
    stickerId: STICKERS.acentos.id,
    bpmMin: 60,
    bpmTarget: 80,
    bars: 2,
    targetLaps: { kids: 6, adult: 14 },
    chart: { kind: "pattern", layers: [snareAccents] },
  },
  "c2-dupla": {
    id: "c2-dupla",
    title: COPY.lessons["c2-dupla"].title,
    description: COPY.lessons["c2-dupla"].description,
    badge: "duo",
    stickerId: STICKERS.juntos.id,
    bpmMin: 64,
    bpmTarget: 84,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "template", template: "kick-snare" },
    passesAtTarget: 2,
  },
  "c3-chimbal": {
    id: "c3-chimbal",
    title: COPY.lessons["c3-chimbal"].title,
    description: COPY.lessons["c3-chimbal"].description,
    badge: "hat",
    stickerId: STICKERS.chimbal.id,
    bpmMin: 56,
    bpmTarget: 72,
    bars: 2,
    targetLaps: { kids: 6, adult: 14 },
    chart: { kind: "pattern", layers: [hatEighthsLayer] },
  },
  "c3-groove": {
    id: "c3-groove",
    title: COPY.lessons["c3-groove"].title,
    description: COPY.lessons["c3-groove"].description,
    badge: "groove",
    stickerId: STICKERS.rock.id,
    bpmMin: 56,
    bpmTarget: 76,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "template", template: "rock-hats" },
    passesAtTarget: 2,
  },
  "c4-virada": {
    id: "c4-virada",
    title: COPY.lessons["c4-virada"].title,
    description: COPY.lessons["c4-virada"].description,
    badge: "fill",
    stickerId: STICKERS.toms.id,
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "pattern", layers: [{ ...kickSnare, onlyBars: [0, 1, 3] }, tomFill] },
  },
  "c4-crash": {
    id: "c4-crash",
    title: COPY.lessons["c4-crash"].title,
    description: COPY.lessons["c4-crash"].description,
    badge: "crash",
    stickerId: STICKERS.crash.id,
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "pattern", layers: [crashOnOne] },
  },
} as const satisfies Record<string, LessonDraft>;
