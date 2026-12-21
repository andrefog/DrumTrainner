import { COPY, STICKERS } from "./copy";
import { loadCurriculum } from "./curriculum";
import { STAR_RULES } from "./stars";
import type { GoalCriteria, Lesson, PatternLayer, Unit } from "./types";

function goal(minStars: 1 | 2 | 3, passesAtTarget = 1): GoalCriteria {
  return { minStars, minAccuracy: STAR_RULES[minStars], passesAtTarget };
}

/** Steady snare pulse: one hit on every quarter (alternating R L R L). */
const snarePulse: PatternLayer = {
  cells: [0, 1, 2, 3].map((quarter, i) => ({
    quarter,
    lane: "snare" as const,
    hand: i % 2 === 0 ? ("R" as const) : ("L" as const),
  })),
};

/** Two snares per beat (alternating R L R L R L R L). */
const snareEighths: PatternLayer = {
  cells: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter, i) => ({
    quarter,
    lane: "snare" as const,
    hand: i % 2 === 0 ? ("R" as const) : ("L" as const),
  })),
};

/** Play, rest, play, rest (R, L). */
const snareRests: PatternLayer = {
  cells: [
    { quarter: 0, lane: "snare", hand: "R" },
    { quarter: 2, lane: "snare", hand: "L" },
  ],
};

/** Soft on 1 and 3, strong on 2 and 4 (alternating R L R L). */
const snareAccents: PatternLayer = {
  cells: [
    { quarter: 0, lane: "snare", velocity: 72, hand: "R" },
    { quarter: 1, lane: "snare", velocity: 122, hand: "L" },
    { quarter: 2, lane: "snare", velocity: 72, hand: "R" },
    { quarter: 3, lane: "snare", velocity: 122, hand: "L" },
  ],
};

const hatEighths: PatternLayer = {
  cells: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) => ({ quarter, lane: "hihat" as const, hand: "R" as const })),
};

const kickSnare: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 1, lane: "snare", hand: "L" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "snare", hand: "L" },
  ],
};

const tomFill: PatternLayer = {
  cells: [
    { quarter: 0, lane: "tom_a", hand: "R" },
    { quarter: 1, lane: "tom_a", hand: "L" },
    { quarter: 2, lane: "tom_m", hand: "R" },
    { quarter: 3, lane: "surdo", hand: "L" },
  ],
  onlyBars: [2],
};

const crashOnOne: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 0, lane: "crash", hand: "R" },
    { quarter: 1, lane: "snare", hand: "L" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "snare", hand: "L" },
  ],
};

const lessons: Lesson[] = [
  {
    id: "c1-pulso",
    unitId: "c1",
    title: COPY.lessons["c1-pulso"].title,
    description: COPY.lessons["c1-pulso"].description,
    badge: "pulse",
    stickerId: STICKERS.caixa.id,
    pieces: ["snare"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 2,
    targetLaps: { kids: 6, adult: 16 },
    chart: { kind: "pattern", layers: [snarePulse] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "c1-colcheias",
    unitId: "c1",
    title: COPY.lessons["c1-colcheias"].title,
    description: COPY.lessons["c1-colcheias"].description,
    badge: "eighths",
    stickerId: STICKERS.colcheias.id,
    pieces: ["snare"],
    bpmMin: 52,
    bpmTarget: 68,
    bars: 2,
    targetLaps: { kids: 6, adult: 14 },
    chart: { kind: "pattern", layers: [snareEighths] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: ["c1-pulso"],
  },
  {
    id: "c1-pausas",
    unitId: "c1",
    title: COPY.lessons["c1-pausas"].title,
    description: COPY.lessons["c1-pausas"].description,
    badge: "rest",
    stickerId: STICKERS.pausas.id,
    pieces: ["snare"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 2,
    targetLaps: { kids: 6, adult: 16 },
    chart: { kind: "pattern", layers: [snareRests] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: ["c1-colcheias"],
  },
  {
    id: "c1-acentos",
    unitId: "c1",
    title: COPY.lessons["c1-acentos"].title,
    description: COPY.lessons["c1-acentos"].description,
    badge: "accent",
    stickerId: STICKERS.acentos.id,
    pieces: ["snare"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 2,
    targetLaps: { kids: 6, adult: 14 },
    chart: { kind: "pattern", layers: [snareAccents] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: ["c1-pausas"],
  },
  {
    id: "c2-dupla",
    unitId: "c2",
    title: COPY.lessons["c2-dupla"].title,
    description: COPY.lessons["c2-dupla"].description,
    badge: "duo",
    stickerId: STICKERS.juntos.id,
    pieces: ["kick", "snare"],
    bpmMin: 64,
    bpmTarget: 84,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "template", template: "kick-snare" },
    goal: goal(2, 2),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "c3-chimbal",
    unitId: "c3",
    title: COPY.lessons["c3-chimbal"].title,
    description: COPY.lessons["c3-chimbal"].description,
    badge: "hat",
    stickerId: STICKERS.chimbal.id,
    pieces: ["hihat_closed"],
    bpmMin: 56,
    bpmTarget: 72,
    bars: 2,
    targetLaps: { kids: 6, adult: 14 },
    chart: { kind: "pattern", layers: [hatEighths] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "c3-groove",
    unitId: "c3",
    title: COPY.lessons["c3-groove"].title,
    description: COPY.lessons["c3-groove"].description,
    badge: "groove",
    stickerId: STICKERS.rock.id,
    pieces: ["kick", "snare", "hihat_closed"],
    bpmMin: 56,
    bpmTarget: 76,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "template", template: "rock-hats" },
    goal: goal(2, 2),
    callAndResponse: true,
    requires: ["c3-chimbal"],
  },
  {
    id: "c4-virada",
    unitId: "c4",
    title: COPY.lessons["c4-virada"].title,
    description: COPY.lessons["c4-virada"].description,
    badge: "fill",
    stickerId: STICKERS.toms.id,
    pieces: ["kick", "snare", "tom_high", "tom_mid", "tom_floor"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "pattern", layers: [{ ...kickSnare, onlyBars: [0, 1, 3] }, tomFill] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "c4-crash",
    unitId: "c4",
    title: COPY.lessons["c4-crash"].title,
    description: COPY.lessons["c4-crash"].description,
    badge: "crash",
    stickerId: STICKERS.crash.id,
    pieces: ["kick", "snare", "crash"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    targetLaps: { kids: 4, adult: 12 },
    chart: { kind: "pattern", layers: [crashOnOne] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: ["c4-virada"],
  },
];

const units: Unit[] = [
  {
    id: "c1",
    title: COPY.units.c1.title,
    description: COPY.units.c1.description,
    order: 1,
    lessonIds: ["c1-pulso", "c1-colcheias", "c1-pausas", "c1-acentos"],
    unlockStickerId: null,
  },
  {
    id: "c2",
    title: COPY.units.c2.title,
    description: COPY.units.c2.description,
    order: 2,
    lessonIds: ["c2-dupla"],
    unlockStickerId: STICKERS.bumbo.id,
  },
  {
    id: "c3",
    title: COPY.units.c3.title,
    description: COPY.units.c3.description,
    order: 3,
    lessonIds: ["c3-chimbal", "c3-groove"],
    unlockStickerId: STICKERS.unitHats.id,
  },
  {
    id: "c4",
    title: COPY.units.c4.title,
    description: COPY.units.c4.description,
    order: 4,
    lessonIds: ["c4-virada", "c4-crash"],
    unlockStickerId: STICKERS.unitFills.id,
  },
];

export const STARTER_CURRICULUM = loadCurriculum(units, lessons);
