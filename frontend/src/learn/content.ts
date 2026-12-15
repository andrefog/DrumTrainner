import { COPY } from "./copy";
import { loadCurriculum } from "./curriculum";
import { STAR_RULES } from "./stars";
import type { GoalCriteria, Lesson, PatternLayer, Unit } from "./types";

function goal(minStars: 1 | 2 | 3, passesAtTarget = 1): GoalCriteria {
  return { minStars, minAccuracy: STAR_RULES[minStars], passesAtTarget };
}

const kickQuarters: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 1, lane: "kick" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "kick" },
  ],
};

const snareBackbeat: PatternLayer = {
  cells: [
    { quarter: 1, lane: "snare" },
    { quarter: 3, lane: "snare" },
  ],
};

const hatEighths: PatternLayer = {
  cells: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) => ({ quarter, lane: "hihat" as const })),
};

const kickSnare: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 1, lane: "snare" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "snare" },
  ],
};

const tomFill: PatternLayer = {
  cells: [
    { quarter: 0, lane: "tom_a" },
    { quarter: 1, lane: "tom_a" },
    { quarter: 2, lane: "tom_m" },
    { quarter: 3, lane: "surdo" },
  ],
  onlyBars: [2],
};

const crashOnOne: PatternLayer = {
  cells: [
    { quarter: 0, lane: "kick" },
    { quarter: 0, lane: "crash" },
    { quarter: 1, lane: "snare" },
    { quarter: 2, lane: "kick" },
    { quarter: 3, lane: "snare" },
  ],
};

const lessons: Lesson[] = [
  {
    id: "u1-bumbo",
    unitId: "u1",
    title: COPY.lessons["u1-bumbo"].title,
    description: COPY.lessons["u1-bumbo"].description,
    pieces: ["kick"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    chart: { kind: "pattern", layers: [kickQuarters] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "u1-caixa",
    unitId: "u1",
    title: COPY.lessons["u1-caixa"].title,
    description: COPY.lessons["u1-caixa"].description,
    pieces: ["snare"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    chart: { kind: "pattern", layers: [snareBackbeat] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: ["u1-bumbo"],
  },
  {
    id: "u1-juntos",
    unitId: "u1",
    title: COPY.lessons["u1-juntos"].title,
    description: COPY.lessons["u1-juntos"].description,
    pieces: ["kick", "snare"],
    bpmMin: 64,
    bpmTarget: 84,
    bars: 4,
    chart: { kind: "template", template: "kick-snare" },
    goal: goal(2, 2),
    callAndResponse: false,
    requires: ["u1-caixa"],
  },
  {
    id: "u2-chimbal",
    unitId: "u2",
    title: COPY.lessons["u2-chimbal"].title,
    description: COPY.lessons["u2-chimbal"].description,
    pieces: ["hihat_closed"],
    bpmMin: 56,
    bpmTarget: 72,
    bars: 2,
    chart: { kind: "pattern", layers: [hatEighths] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "u2-rock",
    unitId: "u2",
    title: COPY.lessons["u2-rock"].title,
    description: COPY.lessons["u2-rock"].description,
    pieces: ["kick", "snare", "hihat_closed"],
    bpmMin: 56,
    bpmTarget: 76,
    bars: 4,
    chart: { kind: "template", template: "rock-hats" },
    goal: goal(2, 2),
    callAndResponse: false,
    requires: ["u2-chimbal"],
  },
  {
    id: "u3-virada",
    unitId: "u3",
    title: COPY.lessons["u3-virada"].title,
    description: COPY.lessons["u3-virada"].description,
    pieces: ["kick", "snare", "tom_high", "tom_mid", "tom_floor"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    chart: { kind: "pattern", layers: [{ ...kickSnare, onlyBars: [0, 1, 3] }, tomFill] },
    goal: goal(2, 1),
    callAndResponse: true,
    requires: [],
  },
  {
    id: "u3-crash",
    unitId: "u3",
    title: COPY.lessons["u3-crash"].title,
    description: COPY.lessons["u3-crash"].description,
    pieces: ["kick", "snare", "crash"],
    bpmMin: 60,
    bpmTarget: 80,
    bars: 4,
    chart: { kind: "pattern", layers: [crashOnOne] },
    goal: goal(2, 1),
    callAndResponse: false,
    requires: ["u3-virada"],
  },
];

const units: Unit[] = [
  {
    id: "u1",
    title: COPY.units.u1.title,
    description: COPY.units.u1.description,
    order: 1,
    lessonIds: ["u1-bumbo", "u1-caixa", "u1-juntos"],
  },
  {
    id: "u2",
    title: COPY.units.u2.title,
    description: COPY.units.u2.description,
    order: 2,
    lessonIds: ["u2-chimbal", "u2-rock"],
  },
  {
    id: "u3",
    title: COPY.units.u3.title,
    description: COPY.units.u3.description,
    order: 3,
    lessonIds: ["u3-virada", "u3-crash"],
  },
];

export const STARTER_CURRICULUM = loadCurriculum(units, lessons);
