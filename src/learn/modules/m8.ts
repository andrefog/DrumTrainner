import { defineModule } from "../factory";
import { cell, hatEighths, layer, rideEighths } from "../patterns";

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

const takeFive = [
  cell(0, "ride", { hand: "R", velocity: 96 }),
  cell(0.5, "ride", { hand: "R", velocity: 74 }),
  cell(1, "ride", { hand: "R", velocity: 88 }),
  cell(1.5, "ride", { hand: "R", velocity: 80 }),
  cell(2, "ride", { hand: "R", velocity: 94 }),
  cell(2.5, "ride", { hand: "R", velocity: 74 }),
  cell(3, "ride", { hand: "R", velocity: 88 }),
  cell(3.5, "ride", { hand: "R", velocity: 72 }),
  cell(4, "ride", { hand: "R", velocity: 90 }),
  cell(4.5, "ride", { hand: "R", velocity: 74 }),
  cell(0, "kick", { velocity: 110 }),
  cell(3, "kick", { velocity: 104 }),
  cell(1, "snare", { hand: "L", velocity: 100 }),
  cell(3.5, "snare", { hand: "L", velocity: 86 }),
  cell(1, "hihat", { velocity: 88, flags: { pedal: true } }),
  cell(3, "hihat", { velocity: 88, flags: { pedal: true } }),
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

const money = [
  ...rideEighths(7),
  cell(0, "kick", { velocity: 114 }),
  cell(1.5, "kick", { velocity: 100 }),
  cell(3, "kick", { velocity: 110 }),
  cell(5, "kick", { velocity: 104 }),
  cell(1, "snare", { hand: "L", velocity: 116 }),
  cell(4, "snare", { hand: "L", velocity: 114 }),
  cell(6, "snare", { hand: "L", velocity: 110 }),
];

const painkiller = [
  cell(0, "kick", { velocity: 118 }),
  cell(0.5, "kick", { velocity: 108 }),
  cell(1, "kick", { velocity: 112 }),
  cell(1.5, "kick", { velocity: 108 }),
  cell(2, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(2, "kick", { velocity: 114 }),
  cell(2.5, "kick", { velocity: 106 }),
  cell(3, "kick", { velocity: 112 }),
  cell(3.5, "kick", { velocity: 108 }),
  cell(0, "crash", { hand: "R", velocity: 122 }),
  cell(1, "hihat", { hand: "R", velocity: 90 }),
  cell(3, "hihat", { hand: "R", velocity: 88 }),
];

const eagle = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 118 }),
  cell(0.5, "kick", { velocity: 102 }),
  cell(0.75, "kick", { velocity: 106 }),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(1.5, "kick", { velocity: 100 }),
  cell(2, "kick", { velocity: 116 }),
  cell(2.5, "kick", { velocity: 102 }),
  cell(2.75, "kick", { velocity: 106 }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(3.5, "kick", { velocity: 100 }),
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
      description: "Ride em 5/4, bumbo e caixa conversando no agrupamento 3+2.",
      badge: "pegada",
      pegada: true,
      bpmMin: 168,
      bpmTarget: 176,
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
      description: "Sete tempos: ride, bumbo sincopado e caixa no desenho do 7/4.",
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
      description: "Entrada de metal: bumbo dobrado, caixa pesada e crash no 1.",
      badge: "pegada",
      pegada: true,
      bpmMin: 100,
      bpmTarget: 106,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(painkiller)] },
    },
    {
      id: "pegada-eagle-fly-free",
      title: "Pegada de Música: Eagle Fly Free — power metal",
      description: "Galope de bumbo em andamento rápido, caixa no 2 e no 4.",
      badge: "pegada",
      pegada: true,
      bpmMin: 170,
      bpmTarget: 180,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(eagle)] },
    },
  ],
);
