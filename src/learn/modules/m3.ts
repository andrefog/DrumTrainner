import { defineModule } from "../factory";
import { altHands, cell, hatEighths, hatSixteenths, layer, rockBackbeat } from "../patterns";

const oneHand16 = [
  ...hatSixteenths(4, false),
  ...rockBackbeat(),
];

const kickEA = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 112 }),
  cell(0.75, "kick", { velocity: 92 }),
  cell(1.5, "kick", { velocity: 96 }),
  cell(2, "kick", { velocity: 110 }),
  cell(2.75, "kick", { velocity: 92 }),
  cell(3.5, "kick", { velocity: 96 }),
  cell(1, "snare", { hand: "L", velocity: 114 }),
  cell(3, "snare", { hand: "L", velocity: 114 }),
];

const displacedSnare = [
  ...hatSixteenths(),
  cell(0, "kick", { velocity: 112 }),
  cell(2, "kick", { velocity: 108 }),
  cell(1.25, "snare", { hand: "L", velocity: 116 }),
  cell(3.25, "snare", { hand: "L", velocity: 116 }),
];

const walkIntro = [
  cell(0, "hihat", { hand: "R", velocity: 100, flags: { open: true } }),
  cell(0, "kick", { velocity: 114 }),
  cell(0.5, "hihat", { hand: "R", velocity: 78 }),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(1.25, "snare", { hand: "R", velocity: 88 }),
  cell(1.5, "kick", { velocity: 100 }),
  cell(1.5, "hihat", { hand: "R", velocity: 96, flags: { open: true } }),
  cell(2, "kick", { velocity: 112 }),
  cell(2, "hihat", { hand: "R", velocity: 90 }),
  cell(2.5, "hihat", { hand: "R", velocity: 74 }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3.25, "snare", { hand: "R", velocity: 90 }),
  cell(3.5, "snare", { hand: "L", velocity: 100 }),
  cell(3.75, "snare", { hand: "R", velocity: 108 }),
];

const fill16 = [
  ...hatEighths().slice(0, 4),
  cell(0, "kick"),
  cell(1, "snare", { hand: "L" }),
  ...[2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map((quarter, i) =>
    cell(quarter, i < 4 ? "snare" : i < 6 ? "tom_a" : "surdo", { hand: altHands(i), velocity: 96 + i * 2 }),
  ),
];

const movingAccents = hatSixteenths().map((hit, i) => ({
  ...hit,
  velocity: i % 4 === 1 ? 118 : 64,
  flags: i % 4 === 1 ? { accent: true } : undefined,
}));

const groove16Fill = [
  ...hatSixteenths(),
  cell(0, "kick", { velocity: 114 }),
  cell(0.5, "kick", { velocity: 96 }),
  cell(2, "kick", { velocity: 110 }),
  cell(1, "snare", { hand: "L", velocity: 116 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
];

const groove16FillBar = [
  cell(0, "snare", { hand: "R", velocity: 104 }),
  cell(0.25, "snare", { hand: "L", velocity: 100 }),
  cell(0.5, "tom_a", { hand: "R", velocity: 108 }),
  cell(0.75, "tom_a", { hand: "L", velocity: 108 }),
  cell(1, "tom_m", { hand: "R", velocity: 112 }),
  cell(1.25, "tom_m", { hand: "L", velocity: 112 }),
  cell(1.5, "surdo", { hand: "R", velocity: 116 }),
  cell(1.75, "surdo", { hand: "L", velocity: 118 }),
  cell(2, "crash", { hand: "R", velocity: 122 }),
  cell(2, "kick", { velocity: 116 }),
  cell(3, "snare", { hand: "L", velocity: 116 }),
];

const everlong = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 116 }),
  cell(0.5, "kick", { velocity: 100 }),
  cell(1.5, "kick", { velocity: 104 }),
  cell(2, "kick", { velocity: 114 }),
  cell(2.5, "kick", { velocity: 100 }),
  cell(3.5, "kick", { velocity: 104 }),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
];

export const MODULE_3 = defineModule(
  {
    id: "m3",
    title: "Semicolcheias e Controle de Mãos",
    description: "Chimbal miúdo, bumbo nos 'e' e 'a', caixa deslocada e resistência.",
    order: 4,
    unlockStickerId: "sticker-unidade-16",
  },
  [
    {
      id: "rock-16-facil",
      title: "Chimbal em Semicolcheias com 2 Mãos",
      description: "As duas mãos se revezam no chimbal. A caixa continua no 2 e no 4.",
      badge: "semicolcheias",
      bpmMin: 72,
      bpmTarget: 96,
      from: ["rock-16-facil", "rock-16-medio"],
    },
    {
      id: "m3-hat-1hand",
      title: "Chimbal em Semicolcheias com 1 Mão",
      description: "Só a mão direita no chimbal, em semicolcheias, sem perder o pulso.",
      badge: "semicolcheias",
      bpmMin: 68,
      bpmTarget: 92,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(oneHand16)] },
    },
    {
      id: "m3-kick-ea",
      title: "Bumbo nas Semicolcheias (\"e\" e \"a\")",
      description: "O bumbo entra no 'e' e no 'a', enquanto o chimbal segue em colcheias.",
      badge: "bumbo",
      bpmMin: 72,
      bpmTarget: 96,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(kickEA)] },
    },
    {
      id: "m3-snare-shift",
      title: "Caixa Deslocada em Semicolcheias",
      description: "A caixa sai do 2 e do 4 e cai no 'e' seguinte.",
      badge: "deslocada",
      bpmMin: 76,
      bpmTarget: 100,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(displacedSnare)] },
    },
    {
      id: "pegada-walk-this-way",
      title: "Pegada de Música: Walk This Way — intro",
      description: "Abertura de chimbal, bumbo sincopado e caixa estalada em semicolcheias.",
      badge: "pegada",
      pegada: true,
      bpmMin: 104,
      bpmTarget: 108,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(walkIntro)] },
    },
    {
      id: "m3-fill-16",
      title: "Viradas em Semicolcheias (4 por tempo)",
      description: "Quatro golpes por tempo na virada, descendo da caixa para o surdo.",
      badge: "virada",
      bpmMin: 72,
      bpmTarget: 104,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(fill16)] },
    },
    {
      id: "m3-moving-accents",
      title: "Acentos Móveis em Semicolcheias",
      description: "O acento anda pelo chimbal: agora no 'e', sem acelerar o pulso.",
      badge: "acentos",
      bpmMin: 68,
      bpmTarget: 96,
      bars: 2,
      chart: { kind: "pattern", layers: [layer(movingAccents)] },
    },
    {
      id: "m3-groove-16-fill",
      title: "Groove 16th com Bumbo Duplo e Virada",
      description: "Groove em semicolcheias com bumbo duplo e uma virada no último compasso.",
      badge: "groove",
      bpmMin: 80,
      bpmTarget: 104,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(groove16Fill, [0, 1, 2]), layer(groove16FillBar, [3])] },
    },
    {
      id: "pegada-everlong",
      title: "Pegada de Música: Everlong — resistência",
      description: "Levada rápida e constante. Segure o pulso sem endurecer os ombros.",
      badge: "pegada",
      pegada: true,
      bpmMin: 150,
      bpmTarget: 158,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(everlong)] },
    },
  ],
);
