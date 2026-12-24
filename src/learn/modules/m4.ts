import { defineModule } from "../factory";
import { cell, hatEighths, layer, rideEighths, rockBackbeat } from "../patterns";

const hatBark = [
  ...hatEighths().filter((hit) => hit.quarter !== 3.5),
  cell(3.5, "hihat", { hand: "R", velocity: 108, flags: { open: true } }),
  ...rockBackbeat(),
];

const mineIntro = [
  cell(0, "tom_a", { hand: "R", velocity: 100 }),
  cell(0, "kick", { velocity: 112 }),
  cell(0.5, "tom_a", { hand: "L", velocity: 102 }),
  cell(1, "tom_m", { hand: "R", velocity: 108 }),
  cell(1, "kick", { velocity: 110 }),
  cell(1.5, "tom_m", { hand: "L", velocity: 110 }),
  cell(2, "surdo", { hand: "R", velocity: 114 }),
  cell(2, "kick", { velocity: 114 }),
  cell(2.5, "surdo", { hand: "L", velocity: 116 }),
  cell(3, "hihat", { hand: "R", velocity: 96 }),
  cell(3, "kick", { velocity: 112 }),
  cell(3.5, "hihat", { hand: "R", velocity: 78 }),
];

const sloshy = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((quarter) =>
    cell(quarter, "hihat", { hand: "R", velocity: Number.isInteger(quarter) ? 86 : 78, flags: { open: true } }),
  ),
  ...rockBackbeat(),
];

const ghosts = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 112 }),
  cell(2, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(1.5, "snare", { hand: "L", velocity: 44, flags: { ghost: true } }),
  cell(2.5, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(3, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(3.5, "snare", { hand: "L", velocity: 44, flags: { ghost: true } }),
];

const ridePedal = [
  ...rideEighths(),
  cell(1, "hihat", { velocity: 96, flags: { pedal: true } }),
  cell(3, "hihat", { velocity: 96, flags: { pedal: true } }),
  cell(0, "kick", { velocity: 110 }),
  cell(2, "kick", { velocity: 106 }),
  cell(1, "snare", { hand: "L", velocity: 112 }),
  cell(3, "snare", { hand: "L", velocity: 112 }),
];

const verseDyn = [
  ...hatEighths().map((hit) => ({ ...hit, velocity: 64 })),
  cell(0, "kick", { velocity: 90 }),
  cell(2, "kick", { velocity: 86 }),
  cell(1, "snare", { hand: "L", velocity: 84 }),
  cell(3, "snare", { hand: "L", velocity: 84 }),
];

const chorusDyn = [
  cell(0, "crash", { hand: "R", velocity: 122 }),
  cell(0, "kick", { velocity: 118 }),
  ...hatEighths().slice(1),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(2, "kick", { velocity: 114 }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
];

const comeTogether = [
  ...hatEighths(),
  cell(0, "surdo", { hand: "R", velocity: 108 }),
  cell(0.5, "surdo", { hand: "L", velocity: 92 }),
  cell(1.5, "kick", { velocity: 104 }),
  cell(2, "surdo", { hand: "R", velocity: 110 }),
  cell(3, "snare", { hand: "L", velocity: 114 }),
];

const sundayMarch = [
  cell(0, "snare", { hand: "R", velocity: 118, flags: { accent: true } }),
  cell(0.5, "snare", { hand: "L", velocity: 88 }),
  cell(1, "snare", { hand: "R", velocity: 96 }),
  cell(1.5, "snare", { hand: "L", velocity: 88 }),
  cell(2, "snare", { hand: "R", velocity: 118, flags: { accent: true } }),
  cell(2.5, "snare", { hand: "L", velocity: 88 }),
  cell(3, "snare", { hand: "R", velocity: 96 }),
  cell(3.5, "snare", { hand: "L", velocity: 88 }),
  cell(0, "kick", { velocity: 114 }),
  cell(2, "kick", { velocity: 112 }),
  cell(0, "crash", { hand: "R", velocity: 110 }),
];

export const MODULE_4 = defineModule(
  {
    id: "m4",
    title: "Chimbal Vivo e Dinâmica",
    description: "Pedal, chimbal aberto, fantasmas e a diferença entre verso e refrão.",
    order: 5,
    unlockStickerId: "sticker-unidade-dinamica",
  },
  [
    {
      id: "hat-pedal-facil",
      title: "Pezinho no chimbal / Pedal Chick",
      description: "O pé esquerdo fecha o chimbal em cada tempo. O chick é curto e seco.",
      badge: "pedal",
      bpmMin: 72,
      bpmTarget: 84,
      from: ["hat-pedal-facil", "hat-pedal-medio"],
    },
    {
      id: "accent-facil",
      title: "Acentos e Fantasmas na Caixa",
      description: "Acento forte e toque fantasma bem baixo, na mesma caixa.",
      badge: "acentos",
      bpmMin: 80,
      bpmTarget: 88,
      from: ["accent-facil", "accent-medio"],
    },
    {
      id: "disco-medio",
      title: "Disco com Chimbal Aberto no Contratempo",
      description: "Four on the floor com o chimbal abrindo no contratempo.",
      badge: "disco",
      bpmMin: 118,
      bpmTarget: 118,
      from: "disco-medio",
    },
    {
      id: "m4-hat-bark",
      title: "Bark de Chimbal no \"e\" do 4",
      description: "Abra o chimbal só no 'e' do 4 e feche de novo no tempo 1.",
      badge: "bark",
      bpmMin: 84,
      bpmTarget: 112,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(hatBark)] },
    },
    {
      id: "pegada-you-could-be-mine",
      title: "Pegada de Música: You Could Be Mine — entrada",
      description: "Descida marcante nos tons com o bumbo conduzindo até o chimbal.",
      badge: "pegada",
      pegada: true,
      bpmMin: 124,
      bpmTarget: 130,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(mineIntro)] },
    },
    {
      id: "m4-sloshy",
      title: "Chimbal Semi-Aberto (Sloshy Rock)",
      description: "Chimbal aberto o tempo todo, som largo, caixa no 2 e no 4.",
      badge: "sloshy",
      bpmMin: 96,
      bpmTarget: 130,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(sloshy)] },
    },
    {
      id: "m4-ghosts",
      title: "Ghost Notes no Backbeat",
      description: "Caixa forte no 2 e no 4, fantasmas baixinhos no meio.",
      badge: "fantasmas",
      bpmMin: 76,
      bpmTarget: 100,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(ghosts)] },
    },
    {
      id: "m4-ride-pedal",
      title: "Condução no Ride + Pedal de Chimbal no 2 e 4",
      description: "Ride na mão direita, chick do pedal junto com a caixa.",
      badge: "ride",
      bpmMin: 80,
      bpmTarget: 110,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(ridePedal)] },
    },
    {
      id: "m4-verse-chorus",
      title: "Dinâmica de Verso e Refrão",
      description: "Dois compassos macios e dois compassos cheios, sem mudar o desenho.",
      badge: "dinâmica",
      bpmMin: 88,
      bpmTarget: 116,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(verseDyn, [0, 1]), layer(chorusDyn, [2, 3])] },
    },
    {
      id: "pegada-come-together",
      title: "Pegada de Música: Come Together — tons e chimbal",
      description: "Surdo conversando com o chimbal, bumbo no meio e caixa no 4.",
      badge: "pegada",
      pegada: true,
      bpmMin: 82,
      bpmTarget: 86,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(comeTogether)] },
    },
    {
      id: "pegada-sunday-bloody-sunday",
      title: "Pegada de Música: Sunday Bloody Sunday — marcha",
      description: "Marcha de caixa com bumbo no 1 e no 3 e crash no tempo 1.",
      badge: "pegada",
      pegada: true,
      bpmMin: 100,
      bpmTarget: 104,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(sundayMarch)] },
    },
  ],
);
