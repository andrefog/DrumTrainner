import { STICKERS } from "../copy";
import { defineModule } from "../factory";
import { cell, layer } from "../patterns";
import { LEGACY_DRAFTS } from "./legacy";

const rlrlKit = [
  cell(0, "snare", { hand: "R" }),
  cell(0.5, "snare", { hand: "L" }),
  cell(1, "tom_a", { hand: "R" }),
  cell(1.5, "tom_a", { hand: "L" }),
  cell(2, "tom_m", { hand: "R" }),
  cell(2.5, "tom_m", { hand: "L" }),
  cell(3, "surdo", { hand: "R" }),
  cell(3.5, "surdo", { hand: "L" }),
];

const stompClap = [
  cell(0, "kick", { velocity: 114 }),
  cell(1, "kick", { velocity: 114 }),
  cell(2, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
];

const marchKick = [
  cell(0, "kick", { velocity: 108 }),
  cell(1, "kick", { velocity: 108 }),
  cell(2, "kick", { velocity: 110 }),
  cell(3, "kick", { velocity: 110 }),
  cell(1, "snare", { hand: "L", velocity: 116 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
];

const marchFloor = [
  ...marchKick,
  cell(0, "surdo", { hand: "R", velocity: 100 }),
  cell(2, "surdo", { hand: "R", velocity: 104 }),
];

export const MODULE_0 = defineModule(
  {
    id: "m0",
    title: "Primeiros Passos",
    description: "Pulso, caixa, bumbo e o primeiro encontro com o kit.",
    order: 1,
    unlockStickerId: null,
  },
  [
    LEGACY_DRAFTS["c1-pulso"],
    LEGACY_DRAFTS["c1-colcheias"],
    LEGACY_DRAFTS["c1-pausas"],
    LEGACY_DRAFTS["c1-acentos"],
    {
      id: "m0-rlrl",
      title: "Alternância de mãos RLRL no kit",
      description: "Alterne D/E entre caixa e tons sem cruzar as baquetas.",
      badge: "rlrl",
      bpmMin: 60,
      bpmTarget: 90,
      bars: 2,
      chart: { kind: "pattern", layers: [layer(rlrlKit)] },
    },
    {
      id: "pegada-we-will-rock-you",
      title: "Pegada de Música: We Will Rock You — batida de palmas no kit",
      description: "Bumbo, bumbo e caixa em loop. Coordenação de dois membros, bem marcado.",
      badge: "pegada",
      pegada: true,
      bpmMin: 76,
      bpmTarget: 82,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(stompClap)] },
    },
    {
      id: "kick-pulse-facil",
      title: "Bumbo no pulso",
      description: "Um bumbo em cada tempo. O pé marca o chão junto com o metrônomo.",
      badge: "bumbo",
      stickerId: STICKERS.bumbo.id,
      bpmMin: 76,
      bpmTarget: 76,
      from: "kick-pulse-facil",
    },
    LEGACY_DRAFTS["c2-dupla"],
    {
      id: "kick-snare-facil",
      title: "Bumbo e caixa em loop",
      description: "Bumbo no 1 e no 3, caixa no 2 e no 4, sem chimbal ainda.",
      badge: "independência",
      bpmMin: 76,
      bpmTarget: 76,
      from: "kick-snare-facil",
    },
    LEGACY_DRAFTS["c3-chimbal"],
    {
      id: "pegada-seven-nation-army",
      title: "Pegada de Música: Seven Nation Army — bumbo marchado",
      description: "Bumbo em semínimas, caixa no 2 e no 4, crescendo até o surdo.",
      badge: "pegada",
      pegada: true,
      bpmMin: 120,
      bpmTarget: 124,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [layer(marchKick, [0, 1]), layer(marchFloor, [2, 3])],
      },
    },
  ],
);
