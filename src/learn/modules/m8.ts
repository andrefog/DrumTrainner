import { defineModule } from "../factory";
import { cell, hatEighths, layer } from "../patterns";

const fiveFour = [
  ...hatEighths(5),
  cell(0, "kick", { velocity: 114 }),
  cell(3, "kick", { velocity: 108 }),
  cell(2, "snare", { hand: "L", velocity: 116 }),
  cell(4, "snare", { hand: "L", velocity: 112 }),
];

const sevenEight = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3].map((quarter) =>
    cell(quarter, "hihat", { hand: "R", velocity: quarter === 0 || quarter === 1 || quarter === 2 ? 92 : 70 }),
  ),
  cell(0, "kick", { velocity: 112 }),
  cell(1, "kick", { velocity: 106 }),
  cell(2, "snare", { hand: "L", velocity: 116 }),
];

const linearFunk = [
  cell(0, "hihat", { hand: "R", velocity: 92 }),
  cell(0.25, "snare", { hand: "L", velocity: 70 }),
  cell(0.5, "kick", { velocity: 108 }),
  cell(0.75, "kick", { velocity: 96 }),
  cell(1, "hihat", { hand: "R", velocity: 88 }),
  cell(1.25, "kick", { velocity: 100 }),
  cell(1.5, "snare", { hand: "L", velocity: 116, flags: { accent: true } }),
  cell(1.75, "kick", { velocity: 94 }),
  cell(2, "hihat", { hand: "R", velocity: 92 }),
  cell(2.25, "snare", { hand: "L", velocity: 68 }),
  cell(2.5, "kick", { velocity: 108 }),
  cell(2.75, "kick", { velocity: 96 }),
  cell(3, "hihat", { hand: "R", velocity: 88 }),
  cell(3.25, "kick", { velocity: 100 }),
  cell(3.5, "snare", { hand: "L", velocity: 116, flags: { accent: true } }),
  cell(3.75, "kick", { velocity: 94 }),
];

const linearFill = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map(
  (quarter, i) => {
    const cycle = i % 4;
    if (cycle === 0) return cell(quarter, i < 8 ? "snare" : "tom_a", { hand: "R", velocity: 108 });
    if (cycle === 1) return cell(quarter, i < 8 ? "snare" : "tom_m", { hand: "L", velocity: 100 });
    return cell(quarter, "kick", { velocity: 104 });
  },
);

/**
 * Take Five: extended jazz ride in 5/4 (ding ding-da ding ding-da ding),
 * hat pedal on 2 and 4, kick on 1, ghost-note pickup into beat 5.
 */
const takeFive = [
  cell(0, "ride", { hand: "R", velocity: 98 }),
  cell(1, "ride", { hand: "R", velocity: 90 }),
  cell(1.667, "ride", { hand: "R", velocity: 76 }),
  cell(2, "ride", { hand: "R", velocity: 94 }),
  cell(3, "ride", { hand: "R", velocity: 90 }),
  cell(3.667, "ride", { hand: "R", velocity: 76 }),
  cell(4, "ride", { hand: "R", velocity: 92 }),
  cell(0, "kick", { velocity: 108 }),
  cell(1, "hihat", { velocity: 90, flags: { pedal: true } }),
  cell(3, "hihat", { velocity: 90, flags: { pedal: true } }),
  cell(1.5, "snare", { hand: "L", velocity: 96 }),
  cell(3, "snare", { hand: "L", velocity: 88 }),
  cell(4, "snare", { hand: "L", velocity: 84 }),
  cell(3.333, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(3.667, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
];

const thrash = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) =>
    cell(quarter, "hihat", { hand: "R", velocity: Number.isInteger(quarter) ? 100 : 78 }),
  ),
  cell(0, "kick", { velocity: 118 }),
  cell(0.5, "kick", { velocity: 108 }),
  cell(1.5, "kick", { velocity: 110 }),
  cell(2, "kick", { velocity: 116 }),
  cell(2.5, "kick", { velocity: 108 }),
  cell(3.5, "kick", { velocity: 110 }),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
];

const gallop = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 116 }),
  cell(0.5, "kick", { velocity: 100 }),
  cell(0.75, "kick", { velocity: 104 }),
  cell(1, "snare", { hand: "L", velocity: 118 }),
  cell(2, "kick", { velocity: 116 }),
  cell(2.5, "kick", { velocity: 100 }),
  cell(2.75, "kick", { velocity: 104 }),
  cell(3, "snare", { hand: "L", velocity: 118 }),
];

const doubleKick = [
  ...hatEighths(),
  ...[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map((quarter, i) =>
    cell(quarter, "kick", { velocity: i % 2 === 0 ? 112 : 92 }),
  ),
  cell(1, "snare", { hand: "L", velocity: 116 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
];

/**
 * Money in 7/4 as 4+3: swung ride, kick on 1, 3, 5 and pickup 7,
 * snare on 2, 4 and 6, crash marking 1 and 7.
 */
const money = [
  ...[0, 0.667, 1, 1.667, 2, 2.667, 3, 3.667, 4, 4.667, 5, 5.667, 6, 6.667].map((quarter) =>
    cell(quarter, "ride", { hand: "R", velocity: Number.isInteger(quarter) ? 92 : 70 }),
  ),
  cell(0, "crash", { hand: "R", velocity: 118 }),
  cell(6, "crash", { hand: "R", velocity: 112 }),
  cell(0, "kick", { velocity: 116 }),
  cell(2, "kick", { velocity: 110 }),
  cell(4, "kick", { velocity: 114 }),
  cell(6, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
  cell(5, "snare", { hand: "L", velocity: 116 }),
];

/** Painkiller: continuous 16th double-kick, half-open hats, snare backbeat, tom accents. */
const painkiller = [
  ...[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map((quarter, i) =>
    cell(quarter, "kick", { velocity: i % 2 === 0 ? 116 : 100 }),
  ),
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) =>
    cell(quarter, "hihat", { hand: "R", velocity: Number.isInteger(quarter) ? 92 : 74, flags: { open: true } }),
  ),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(0, "crash", { hand: "R", velocity: 120 }),
  cell(2.5, "tom_a", { hand: "R", velocity: 110 }),
  cell(3.5, "surdo", { hand: "L", velocity: 112 }),
];

/** Eagle Fly Free: 16th double-kick under ride eighths, snare on 2 and 4, crash on 1. */
const eagle = [
  cell(0, "crash", { hand: "R", velocity: 122, flags: { accent: true } }),
  ...[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) =>
    cell(quarter, "ride", { hand: "R", velocity: Number.isInteger(quarter) ? 96 : 76 }),
  ),
  ...[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map((quarter, i) =>
    cell(quarter, "kick", { velocity: i % 2 === 0 ? 118 : 102 }),
  ),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
];

export const MODULE_8 = defineModule(
  {
    id: "m8",
    title: "Avançado: Ímpares, Linear e Velocidade",
    description: "5/4, 7/8, 7/4, grooves lineares, galope e metal rápido.",
    order: 9,
    unlockStickerId: "sticker-unidade-avancado",
  },
  [
    {
      id: "m8-five-four",
      title: "Compasso 5/4 (Agrupamento 3+2)",
      description: "Cinco tempos: grupo de 3 e grupo de 2, sem perder o 1.",
      badge: "5/4",
      bpmMin: 110,
      bpmTarget: 150,
      bars: 4,
      meter: [5, 4],
      chart: { kind: "pattern", layers: [layer(fiveFour)] },
    },
    {
      id: "m8-seven-eight",
      title: "Compasso 7/8 (Agrupamento 2+2+3)",
      description: "Sete colcheias: dois, dois e três.",
      badge: "7/8",
      bpmMin: 100,
      bpmTarget: 136,
      bars: 4,
      meter: [7, 8],
      chart: { kind: "pattern", layers: [layer(sevenEight)] },
    },
    {
      id: "m8-linear-funk",
      title: "Groove Linear Funk (RLKK / RKLK)",
      description: "Nenhuma mão e pé no mesmo instante: o funk linear.",
      badge: "linear",
      bpmMin: 80,
      bpmTarget: 112,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(linearFunk)] },
    },
    {
      id: "m8-linear-fill",
      title: "Virada Linear Rápida (RLKK nos Tons)",
      description: "RLKK descendo pelos tons, sem empilhar golpes.",
      badge: "linear",
      bpmMin: 90,
      bpmTarget: 132,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(linearFill)] },
    },
    {
      id: "pegada-take-five",
      title: "Pegada de Música: Take Five — 5/4",
      description: "Ride de jazz em 5/4, pedal no 2 e no 4, bumbo no 1 e fantasmas de caixa antes do 5.",
      badge: "pegada",
      pegada: true,
      bpmMin: 164,
      bpmTarget: 170,
      bars: 4,
      meter: [5, 4],
      chart: { kind: "pattern", layers: [layer(takeFive)] },
    },
    {
      id: "m8-thrash",
      title: "Thrash / Skank Beat (Velocidade)",
      description: "Chimbal rápido, bumbo em colcheias e caixa cravada.",
      badge: "thrash",
      bpmMin: 140,
      bpmTarget: 185,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(thrash)] },
    },
    {
      id: "m8-gallop",
      title: "Galope de Bumbo (Power Metal)",
      description: "Bumbo em galope: uma colcheia e duas semicolcheias.",
      badge: "galope",
      bpmMin: 130,
      bpmTarget: 170,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(gallop)] },
    },
    {
      id: "m8-double-kick",
      title: "Tapete de Bumbo em Semicolcheias (Double-Kick)",
      description: "O bumbo cobre todas as semicolcheias. Relaxe o tornozelo.",
      badge: "bumbo",
      bpmMin: 110,
      bpmTarget: 160,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(doubleKick)] },
    },
    {
      id: "pegada-money",
      title: "Pegada de Música: Money — 7/4",
      description: "7/4 suingado: ride, bumbo no 1, 3, 5 e 7, caixa no 2, 4 e 6, crash no 1 e no 7.",
      badge: "pegada",
      pegada: true,
      bpmMin: 120,
      bpmTarget: 124,
      bars: 4,
      meter: [7, 4],
      chart: { kind: "pattern", layers: [layer(money)] },
    },
    {
      id: "pegada-painkiller",
      title: "Pegada de Música: Painkiller — entrada",
      description: "Bumbo duplo em semicolcheias, chimbal meio aberto, caixa no 2 e no 4 e acentos de tom.",
      badge: "pegada",
      pegada: true,
      bpmMin: 100,
      bpmTarget: 103,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(painkiller)] },
    },
    {
      id: "pegada-eagle-fly-free",
      title: "Pegada de Música: Eagle Fly Free — power metal",
      description: "Bumbo duplo em semicolcheias, ride em colcheias, crash no 1 e caixa no 2 e no 4.",
      badge: "pegada",
      pegada: true,
      bpmMin: 157,
      bpmTarget: 168,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(eagle)] },
    },
  ],
);
