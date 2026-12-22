import { STICKERS } from "../copy";
import { defineModule } from "../factory";
import { cell, hatEighths, layer } from "../patterns";
import { LEGACY_DRAFTS } from "./legacy";

/**
 * Author chart for pegada-teen-spirit-entrada: two bars, kick and snare only.
 * Bar 0 flams keep hand R and graceHand R, matching the exported Chart JSON.
 */
const teenSpiritEntradaBar0 = [
  cell(0, "snare", { hand: "R", velocity: 100, graceHand: "R" }),
  cell(0.25, "kick", { velocity: 100 }),
  cell(0.75, "kick", { velocity: 100 }),
  cell(1, "snare", { hand: "R", velocity: 100, graceHand: "R" }),
  cell(1.25, "kick", { velocity: 100 }),
  cell(1.75, "kick", { velocity: 100 }),
  cell(2, "snare", { hand: "R", velocity: 100, graceHand: "R" }),
  cell(2.25, "kick", { velocity: 100 }),
  cell(2.75, "kick", { velocity: 100 }),
  cell(3, "snare", { hand: "R", velocity: 100, graceHand: "R" }),
  cell(3.5, "kick", { velocity: 100 }),
];

const teenSpiritEntradaBar1 = [
  cell(0, "kick", { velocity: 100 }),
  cell(0.75, "kick", { velocity: 100 }),
  cell(1, "snare", { velocity: 100 }),
  cell(1.75, "snare", { velocity: 100 }),
  cell(2, "kick", { velocity: 100 }),
  cell(2.25, "snare", { velocity: 100 }),
  cell(2.5, "kick", { velocity: 100 }),
  cell(2.75, "kick", { velocity: 100 }),
  cell(3, "snare", { velocity: 100 }),
  cell(3.5, "kick", { velocity: 100 }),
];

const unisonFill = [
  ...hatEighths().slice(0, 4),
  cell(0, "kick"),
  cell(1, "snare", { hand: "L" }),
  cell(2, "snare", { hand: "R", velocity: 112 }),
  cell(2, "surdo", { hand: "L", velocity: 112 }),
  cell(2.5, "tom_a", { hand: "R", velocity: 114 }),
  cell(2.5, "surdo", { hand: "L", velocity: 114 }),
  cell(3, "tom_m", { hand: "R", velocity: 116 }),
  cell(3, "surdo", { hand: "L", velocity: 116 }),
  cell(3.5, "snare", { hand: "R", velocity: 118 }),
  cell(3.5, "surdo", { hand: "L", velocity: 118 }),
];

const crescendoFill = [
  cell(0, "snare", { hand: "R", velocity: 72 }),
  cell(0.5, "snare", { hand: "L", velocity: 80 }),
  cell(1, "tom_a", { hand: "R", velocity: 88 }),
  cell(1.5, "tom_a", { hand: "L", velocity: 96 }),
  cell(2, "tom_m", { hand: "R", velocity: 104 }),
  cell(2.5, "tom_m", { hand: "L", velocity: 110 }),
  cell(3, "surdo", { hand: "R", velocity: 116 }),
  cell(3.5, "surdo", { hand: "L", velocity: 122 }),
];

/** Chorus/main groove: sloshy eighth hats, kick on 1, 2&, 3 and 3&, heavy 2 and 4. */
const teenMain = [
  cell(0, "crash", { hand: "R", velocity: 124, flags: { accent: true } }),
  ...[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) =>
    cell(quarter, "hihat", {
      hand: "R",
      velocity: Number.isInteger(quarter) ? 92 : 78,
      flags: { open: true },
    }),
  ),
  cell(0, "kick", { velocity: 120 }),
  cell(1.5, "kick", { velocity: 110 }),
  cell(2, "kick", { velocity: 116 }),
  cell(2.5, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 124, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 124, flags: { accent: true } }),
  cell(3.75, "snare", { hand: "R", velocity: 108 }),
];

const creepVerse = [
  ...hatEighths().map((hit) => ({ ...hit, velocity: hit.quarter === 3.5 ? 68 : Number.isInteger(hit.quarter) ? 74 : 58 })),
  cell(0, "kick", { velocity: 96 }),
  cell(1.5, "kick", { velocity: 88 }),
  cell(2, "kick", { velocity: 92 }),
  cell(1, "snare", { hand: "L", velocity: 90 }),
  cell(3, "snare", { hand: "L", velocity: 90 }),
];

const creepVerseLift = [
  ...hatEighths()
    .filter((hit) => hit.quarter !== 3.5)
    .map((hit) => ({ ...hit, velocity: Number.isInteger(hit.quarter) ? 76 : 60 })),
  cell(3.5, "hihat", { hand: "R", velocity: 86, flags: { open: true } }),
  cell(0, "kick", { velocity: 98 }),
  cell(1.5, "kick", { velocity: 90 }),
  cell(2, "kick", { velocity: 94 }),
  cell(1, "snare", { hand: "L", velocity: 92 }),
  cell(3, "snare", { hand: "L", velocity: 92 }),
];

const creepChorus = [
  cell(0, "crash", { hand: "R", velocity: 124, flags: { accent: true } }),
  cell(0, "kick", { velocity: 118 }),
  ...[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) =>
    cell(quarter, "hihat", {
      hand: "R",
      velocity: Number.isInteger(quarter) ? 100 : 88,
      flags: { open: true },
    }),
  ),
  cell(1.5, "kick", { velocity: 108 }),
  cell(2, "kick", { velocity: 114 }),
  cell(1, "snare", { hand: "L", velocity: 124, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 124, flags: { accent: true } }),
];

/** Enter Sandman intro: floor-tom eighths, quarter kicks, rack-tom backbeat. */
const sandmanToms = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter, i) =>
    cell(quarter, "surdo", { hand: i % 2 === 0 ? "R" : "L", velocity: i % 2 === 0 ? 108 : 96 }),
  ),
  cell(0, "kick", { velocity: 116 }),
  cell(1, "kick", { velocity: 112 }),
  cell(2, "kick", { velocity: 114 }),
  cell(3, "kick", { velocity: 112 }),
  cell(1, "tom_m", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(3, "tom_a", { hand: "L", velocity: 116, flags: { accent: true } }),
];

const sandmanTurn = [
  ...sandmanToms.filter((hit) => hit.quarter < 3),
  cell(3, "snare", { hand: "L", velocity: 122, graceHand: "R", flags: { accent: true } }),
  cell(3, "kick", { velocity: 116 }),
  cell(3.5, "crash", { hand: "R", velocity: 120 }),
];

const sandmanCrash = [
  cell(0, "crash", { hand: "R", velocity: 124, flags: { accent: true } }),
  cell(0, "kick", { velocity: 118 }),
  ...hatEighths().slice(1),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(2, "kick", { velocity: 114 }),
  cell(2.5, "kick", { velocity: 104 }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
];

export const MODULE_2 = defineModule(
  {
    id: "m2",
    title: "Viradas e Transições",
    description: "Viradas nos toms, crash no 1 e pegadas que mudam de dinâmica.",
    order: 3,
    unlockStickerId: STICKERS.unitFills.id,
  },
  [
    LEGACY_DRAFTS["c4-virada"],
    LEGACY_DRAFTS["c4-crash"],
    {
      id: "fill-crash-facil",
      title: "Crash no um em loop",
      description: "Crash e bumbo no tempo 1, depois o groove segue no chimbal.",
      badge: "crash",
      bpmMin: 84,
      bpmTarget: 84,
      from: "fill-crash-facil",
    },
    {
      id: "fill-1-facil",
      title: "Virada de um tempo",
      description: "Três tempos de groove e uma virada curta no quarto tempo.",
      badge: "1 tempo",
      bpmMin: 88,
      bpmTarget: 88,
      from: "fill-1-facil",
    },
    {
      id: "fill-2-medio",
      title: "Virada de dois tempos",
      description: "A virada ocupa os tempos 3 e 4 e cai no crash do próximo 1.",
      badge: "2 tempos",
      bpmMin: 96,
      bpmTarget: 96,
      from: "fill-2-medio",
    },
    {
      id: "pegada-teen-spirit-entrada",
      title: "Pegada de Música: Smells Like Teen Spirit — entrada",
      description: "Dois compassos: flams na caixa com bumbo no primeiro; bumbo e caixa no desenho da entrada no segundo.",
      badge: "pegada",
      pegada: true,
      bpmMin: 114,
      bpmTarget: 117,
      bars: 2,
      chart: {
        kind: "pattern",
        layers: [layer(teenSpiritEntradaBar0, [0]), layer(teenSpiritEntradaBar1, [1])],
      },
    },
    {
      id: "fill-toms-medio",
      title: "Volta nos tons",
      description: "Passeio pelos tons e volta ao groove no crash.",
      badge: "tons",
      bpmMin: 92,
      bpmTarget: 92,
      from: "fill-toms-medio",
    },
    {
      id: "fill-bar-dificil",
      title: "Virada do compasso inteiro",
      description: "O compasso inteiro vira passagem pelos toms e pela caixa.",
      badge: "1 compasso",
      bpmMin: 100,
      bpmTarget: 100,
      from: "fill-bar-dificil",
    },
    {
      id: "m2-unison-fill",
      title: "Virada Caixa + Surdo em Uníssono",
      description: "Golpes simultâneos: caixa com surdo, tom com surdo.",
      badge: "uníssono",
      bpmMin: 90,
      bpmTarget: 120,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(unisonFill)] },
    },
    {
      id: "m2-crescendo-fill",
      title: "Dinâmica de Crescendo na Virada",
      description: "Comece macio e cresça até o crash do tempo 1.",
      badge: "crescendo",
      bpmMin: 80,
      bpmTarget: 110,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [
          layer([...hatEighths(), cell(0, "kick"), cell(1, "snare", { hand: "L" }), cell(2, "kick"), cell(3, "snare", { hand: "L" })], [0, 1]),
          layer(crescendoFill, [2]),
          layer([cell(0, "crash", { hand: "R", velocity: 124 }), cell(0, "kick", { velocity: 118 }), cell(1, "snare", { hand: "L" }), cell(2, "kick"), cell(3, "snare", { hand: "L" })], [3]),
        ],
      },
    },
    {
      id: "pegada-teen-spirit-levada",
      title: "Pegada de Música: Smells Like Teen Spirit — levada principal",
      description: "Chimbal sloshy em colcheias, crash no 1, bumbo no 1, 2&, 3 e 3&, caixa pesada.",
      badge: "pegada",
      pegada: true,
      bpmMin: 114,
      bpmTarget: 117,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(teenMain)] },
    },
    {
      id: "pegada-creep",
      title: "Pegada de Música: Creep — verso calmo, refrão explosivo",
      description: "Verso macio com bumbo no 1, 2& e 3; o refrão explode no crash e no chimbal aberto.",
      badge: "pegada",
      pegada: true,
      bpmMin: 88,
      bpmTarget: 92,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [layer(creepVerse, [0]), layer(creepVerseLift, [1]), layer(creepChorus, [2, 3])],
      },
    },
    {
      id: "pegada-enter-sandman",
      title: "Pegada de Música: Enter Sandman — entrada nos tons",
      description: "Surdo em colcheias, bumbo no tempo, tons no 2 e no 4, flam e crash na entrada.",
      badge: "pegada",
      pegada: true,
      bpmMin: 120,
      bpmTarget: 123,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [layer(sandmanToms, [0, 1]), layer(sandmanTurn, [2]), layer(sandmanCrash, [3])],
      },
    },
  ],
);
