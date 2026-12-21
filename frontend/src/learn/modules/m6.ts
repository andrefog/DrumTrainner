import { defineModule } from "../factory";
import { altHands, cell, hatEighths, layer } from "../patterns";

const PARADIDDLE: Array<"R" | "L"> = ["R", "L", "R", "R", "L", "R", "L", "L"];

const paradiddleGroove = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter, i) => {
    const hand = PARADIDDLE[i];
    if (i === 2 || i === 6) return cell(quarter, "snare", { hand, velocity: 116, flags: { accent: true } });
    return cell(quarter, "hihat", { hand, velocity: 84 });
  }),
  cell(0, "kick", { velocity: 110 }),
  cell(2, "kick", { velocity: 106 }),
];

/**
 * Chop Suey intro: tribal toms, kick on every quarter,
 * high tom + floor tom together on 1, left-hand lead around the kit.
 */
const chopIntro = [
  cell(0, "tom_a", { hand: "R", velocity: 118, flags: { accent: true } }),
  cell(0, "surdo", { hand: "L", velocity: 116 }),
  cell(0, "kick", { velocity: 116 }),
  cell(0.25, "tom_a", { hand: "L", velocity: 100 }),
  cell(0.5, "tom_a", { hand: "R", velocity: 104 }),
  cell(0.75, "tom_m", { hand: "L", velocity: 108 }),
  cell(1, "tom_m", { hand: "R", velocity: 112 }),
  cell(1, "kick", { velocity: 114 }),
  cell(1.25, "tom_m", { hand: "L", velocity: 106 }),
  cell(1.5, "tom_a", { hand: "R", velocity: 110 }),
  cell(1.75, "tom_m", { hand: "L", velocity: 108 }),
  cell(2, "tom_a", { hand: "R", velocity: 114 }),
  cell(2, "kick", { velocity: 116 }),
  cell(2.25, "tom_m", { hand: "L", velocity: 108 }),
  cell(2.5, "surdo", { hand: "R", velocity: 116 }),
  cell(2.75, "surdo", { hand: "L", velocity: 118 }),
  cell(3, "surdo", { hand: "R", velocity: 120, flags: { accent: true } }),
  cell(3, "kick", { velocity: 116 }),
  cell(3.25, "surdo", { hand: "L", velocity: 112 }),
  cell(3.5, "tom_a", { hand: "R", velocity: 108 }),
  cell(3.75, "surdo", { hand: "L", velocity: 96, flags: { ghost: true } }),
];

const chopIntroBuild = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3].flatMap((quarter) => [
    cell(quarter, "tom_a", { hand: "R", velocity: 112 }),
    cell(quarter, "surdo", { hand: "L", velocity: 112 }),
    cell(quarter, "kick", { velocity: 114 }),
  ]),
  cell(3.5, "snare", { hand: "L", velocity: 122, graceHand: "R", flags: { accent: true } }),
];

const paradiddleToms = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter, i) => {
  const lanes = ["snare", "snare", "tom_a", "tom_a", "tom_m", "tom_m", "surdo", "surdo"] as const;
  return cell(quarter, lanes[i], { hand: PARADIDDLE[i], velocity: i % 4 === 0 ? 118 : 92 });
});

const dragGroove = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 110 }),
  cell(0.875, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
  cell(0.937, "snare", { hand: "R", velocity: 42, flags: { ghost: true } }),
  cell(1, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(2, "kick", { velocity: 106 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
];

const sixStroke = [
  cell(0, "snare", { hand: "R", velocity: 118, flags: { accent: true } }),
  cell(0.25, "snare", { hand: "L", velocity: 78 }),
  cell(0.5, "snare", { hand: "L", velocity: 78 }),
  cell(0.75, "snare", { hand: "R", velocity: 78 }),
  cell(1, "snare", { hand: "R", velocity: 78 }),
  cell(1.25, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(1.5, "tom_a", { hand: "R", velocity: 110 }),
  cell(1.75, "tom_a", { hand: "L", velocity: 86 }),
  cell(2, "tom_a", { hand: "L", velocity: 86 }),
  cell(2.25, "tom_m", { hand: "R", velocity: 86 }),
  cell(2.5, "tom_m", { hand: "R", velocity: 86 }),
  cell(2.75, "surdo", { hand: "L", velocity: 116 }),
  cell(3, "kick", { velocity: 112 }),
  cell(3.5, "snare", { hand: altHands(1), velocity: 108 }),
];

export const MODULE_6 = defineModule(
  {
    id: "m6",
    title: "Rudimentos Aplicados no Kit",
    description: "Toques simples, duplos, paradiddle, flam, drag e six-stroke no kit.",
    order: 7,
    unlockStickerId: "sticker-unidade-rudimentos",
  },
  [
    {
      id: "single-facil",
      title: "Single Stroke Roll",
      description: "D e E se revezam na caixa, primeiro em colcheias, depois miúdo.",
      badge: "simples",
      bpmMin: 72,
      bpmTarget: 84,
      from: ["single-facil", "single-medio"],
    },
    {
      id: "double-facil",
      title: "Double Stroke Roll",
      description: "Dois toques com cada mão: RR LL RR LL.",
      badge: "duplos",
      bpmMin: 76,
      bpmTarget: 88,
      from: ["double-facil", "double-medio"],
    },
    {
      id: "paradiddle-facil",
      title: "Paradiddle na Caixa",
      description: "RLRR LRLL com acento no primeiro toque de cada grupo.",
      badge: "paradiddle",
      bpmMin: 72,
      bpmTarget: 80,
      from: ["paradiddle-facil", "paradiddle-medio"],
    },
    {
      id: "m6-paradiddle-groove",
      title: "Paradiddle Groove (Chimbal + Caixa)",
      description: "O paradiddle sai da caixa e vira groove entre chimbal e caixa.",
      badge: "paradiddle",
      bpmMin: 76,
      bpmTarget: 108,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(paradiddleGroove)] },
    },
    {
      id: "pegada-chop-suey-entrada",
      title: "Pegada de Música: Chop Suey! — entrada e ataque",
      description: "Groove tribal nos tons, bumbo em cada tempo, tom alto com surdo no 1 e flam de caixa na entrada.",
      badge: "pegada",
      pegada: true,
      bpmMin: 124,
      bpmTarget: 127,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(chopIntro, [0, 1, 2]), layer(chopIntroBuild, [3])] },
    },
    {
      id: "m6-paradiddle-toms",
      title: "Paradiddle Distribuído nos Tons",
      description: "O mesmo RL RR LR LL caminhando da caixa até o surdo.",
      badge: "paradiddle",
      bpmMin: 80,
      bpmTarget: 112,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(paradiddleToms)] },
    },
    {
      id: "flam-facil",
      title: "Flams na Caixa e em Viradas",
      description: "A nota de graça chega um instante antes do toque principal.",
      badge: "flam",
      bpmMin: 70,
      bpmTarget: 76,
      from: ["flam-facil", "flam-medio"],
    },
    {
      id: "m6-drag",
      title: "Drag / Ruff Aplicado em Groove",
      description: "Dois fantasmas rápidos preparam a caixa do tempo 2.",
      badge: "drag",
      bpmMin: 72,
      bpmTarget: 96,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(dragGroove)] },
    },
    {
      id: "m6-six-stroke",
      title: "Six-Stroke Roll no Kit (RllrrL)",
      description: "RLLRRL na caixa e depois espalhado pelos tons.",
      badge: "six-stroke",
      bpmMin: 80,
      bpmTarget: 120,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(sixStroke)] },
    },
  ],
);
