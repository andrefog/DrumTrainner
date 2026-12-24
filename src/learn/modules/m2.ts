import { STICKERS } from "../copy";
import { defineModule } from "../factory";
import { cell, hatEighths, layer } from "../patterns";
import { LEGACY_DRAFTS } from "./legacy";

const teenIntroGroove = [
  cell(0, "kick", { velocity: 118 }),
  cell(0, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(0.5, "kick", { velocity: 100 }),
  cell(1, "snare", { hand: "R", velocity: 108 }),
  cell(1.5, "snare", { hand: "L", velocity: 104 }),
];

const teenIntroFill = [
  cell(0, "snare", { hand: "R", velocity: 100 }),
  cell(0.25, "snare", { hand: "L", velocity: 96 }),
  cell(0.5, "tom_a", { hand: "R", velocity: 104 }),
  cell(0.75, "tom_a", { hand: "L", velocity: 106 }),
  cell(1, "tom_m", { hand: "R", velocity: 110 }),
  cell(1.25, "tom_m", { hand: "L", velocity: 112 }),
  cell(1.5, "surdo", { hand: "R", velocity: 116 }),
  cell(1.75, "surdo", { hand: "L", velocity: 118 }),
  cell(2, "crash", { hand: "R", velocity: 122 }),
  cell(2, "kick", { velocity: 118 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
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

const teenMain = [
  cell(0, "hihat", { hand: "R", velocity: 88 }),
  cell(0.5, "hihat", { hand: "R", velocity: 70, flags: { open: true } }),
  cell(1, "hihat", { hand: "R", velocity: 90 }),
  cell(1.5, "hihat", { hand: "R", velocity: 72, flags: { open: true } }),
  cell(2, "hihat", { hand: "R", velocity: 88 }),
  cell(2.5, "hihat", { hand: "R", velocity: 70, flags: { open: true } }),
  cell(3, "hihat", { hand: "R", velocity: 90 }),
  cell(3.5, "hihat", { hand: "R", velocity: 72, flags: { open: true } }),
  cell(0, "kick", { velocity: 116 }),
  cell(1.5, "kick", { velocity: 104 }),
  cell(2.5, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
];

const creepVerse = [
  ...hatEighths().map((hit) => ({ ...hit, velocity: 68 })),
  cell(0, "kick", { velocity: 92 }),
  cell(2, "kick", { velocity: 88 }),
  cell(1, "snare", { hand: "L", velocity: 86 }),
  cell(3, "snare", { hand: "L", velocity: 86 }),
];

const creepChorus = [
  cell(0, "crash", { hand: "R", velocity: 122 }),
  cell(0, "kick", { velocity: 118 }),
  cell(0.5, "hihat", { hand: "R", velocity: 96, flags: { open: true } }),
  cell(1, "hihat", { hand: "R", velocity: 100, flags: { open: true } }),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(1.5, "hihat", { hand: "R", velocity: 94, flags: { open: true } }),
  cell(2, "kick", { velocity: 114 }),
  cell(2, "hihat", { hand: "R", velocity: 100, flags: { open: true } }),
  cell(2.5, "hihat", { hand: "R", velocity: 94, flags: { open: true } }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3, "hihat", { hand: "R", velocity: 100, flags: { open: true } }),
  cell(3.5, "hihat", { hand: "R", velocity: 94, flags: { open: true } }),
];

const sandmanToms = [
  cell(0, "tom_a", { hand: "R", velocity: 78 }),
  cell(0.5, "tom_a", { hand: "L", velocity: 84 }),
  cell(1, "tom_m", { hand: "R", velocity: 92 }),
  cell(1.5, "tom_m", { hand: "L", velocity: 98 }),
  cell(2, "surdo", { hand: "R", velocity: 106 }),
  cell(2.5, "surdo", { hand: "L", velocity: 112 }),
  cell(3, "surdo", { hand: "R", velocity: 118 }),
  cell(3.5, "surdo", { hand: "L", velocity: 122 }),
];

const sandmanCrash = [
  cell(0, "crash", { hand: "R", velocity: 124 }),
  cell(0, "kick", { velocity: 118 }),
  ...hatEighths().slice(1),
  cell(1, "snare", { hand: "L", velocity: 116 }),
  cell(2, "kick", { velocity: 110 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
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
      description: "Caixa com bumbo dobrado e virada em semicolcheias abrindo no crash.",
      badge: "pegada",
      pegada: true,
      bpmMin: 112,
      bpmTarget: 117,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [layer(teenIntroGroove, [0, 1]), layer(teenIntroFill, [2]), layer(teenMain, [3])],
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
      description: "Bumbo sincopado, chimbal aberto no contratempo e caixa pesada.",
      badge: "pegada",
      pegada: true,
      bpmMin: 112,
      bpmTarget: 117,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(teenMain)] },
    },
    {
      id: "pegada-creep",
      title: "Pegada de Música: Creep — verso calmo, refrão explosivo",
      description: "O mesmo groove em duas dinâmicas: chimbal fechado, depois aberto e crash.",
      badge: "pegada",
      pegada: true,
      bpmMin: 88,
      bpmTarget: 92,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(creepVerse, [0, 1]), layer(creepChorus, [2, 3])] },
    },
    {
      id: "pegada-enter-sandman",
      title: "Pegada de Música: Enter Sandman — entrada nos tons",
      description: "Crescendo nos tons até o crash do tempo 1.",
      badge: "pegada",
      pegada: true,
      bpmMin: 120,
      bpmTarget: 124,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(sandmanToms, [0, 1]), layer(sandmanCrash, [2, 3])] },
    },
  ],
);
