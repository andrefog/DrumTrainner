import { defineModule } from "../factory";
import { cell, hatEighths, hatSixteenths, layer, swingRide } from "../patterns";

const halfTimeShuffle = [
  ...swingRide(4),
  cell(0, "kick", { velocity: 112 }),
  cell(2, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(1.333, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(2.667, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
  cell(3.333, "snare", { hand: "L", velocity: 44, flags: { ghost: true } }),
];

const blues128 = [
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5].map((quarter, i) =>
    cell(quarter, "ride", { hand: "R", velocity: i % 3 === 0 ? 92 : 70 }),
  ),
  cell(0, "kick", { velocity: 110 }),
  cell(3, "kick", { velocity: 106 }),
  cell(1.5, "snare", { hand: "L", velocity: 114 }),
  cell(4.5, "snare", { hand: "L", velocity: 114 }),
];

const oneDrop = [
  ...hatEighths(),
  cell(2, "kick", { velocity: 114 }),
  cell(2, "snare", { hand: "L", velocity: 116 }),
];

const superstition = [
  ...hatSixteenths(),
  cell(0, "kick", { velocity: 114 }),
  cell(0.75, "kick", { velocity: 96 }),
  cell(1.5, "kick", { velocity: 100 }),
  cell(2.5, "kick", { velocity: 98 }),
  cell(1, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(1.25, "snare", { hand: "L", velocity: 44, flags: { ghost: true } }),
  cell(2.75, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(3, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
];

const jazzRide = [
  cell(0, "ride", { hand: "R", velocity: 96 }),
  cell(1, "ride", { hand: "R", velocity: 88 }),
  cell(1.5, "ride", { hand: "R", velocity: 80 }),
  cell(2, "ride", { hand: "R", velocity: 94 }),
  cell(3, "ride", { hand: "R", velocity: 88 }),
  cell(3.5, "ride", { hand: "R", velocity: 80 }),
  cell(1, "hihat", { velocity: 92, flags: { pedal: true } }),
  cell(3, "hihat", { velocity: 92, flags: { pedal: true } }),
];

const baiao = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 114 }),
  cell(0.75, "kick", { velocity: 96 }),
  cell(2, "kick", { velocity: 110 }),
  cell(1, "snare", { hand: "L", velocity: 100 }),
  cell(2.5, "surdo", { hand: "L", velocity: 108 }),
  cell(3, "snare", { hand: "L", velocity: 112 }),
];

const rosanna = [
  ...swingRide(4),
  cell(0, "kick", { velocity: 114 }),
  cell(1.333, "kick", { velocity: 96 }),
  cell(2, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(0.667, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
  cell(2.667, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(3.333, "snare", { hand: "L", velocity: 44, flags: { ghost: true } }),
];

const threeBirds = [
  ...hatEighths(),
  cell(2, "kick", { velocity: 112 }),
  cell(2, "snare", { hand: "L", velocity: 110 }),
  cell(0.5, "hihat", { hand: "R", velocity: 78, flags: { open: true } }),
];

export const MODULE_5 = defineModule(
  {
    id: "m5",
    title: "Grooves por Estilo",
    description: "Funk, shuffle, blues, reggae, bossa, samba, valsa, 6/8, jazz e baião.",
    order: 6,
    unlockStickerId: "sticker-unidade-estilos",
  },
  [
    {
      id: "funk-facil",
      title: "Funk com Fantasminhas",
      description: "Chimbal miúdo, bumbo sincopado e fantasmas na caixa.",
      badge: "funk",
      bpmMin: 88,
      bpmTarget: 98,
      from: ["funk-facil", "funk-medio"],
    },
    {
      id: "shuffle-facil",
      title: "Shuffle Clássico",
      description: "Ride em tercinas, bumbo e caixa no lugar do rock.",
      badge: "shuffle",
      bpmMin: 96,
      bpmTarget: 108,
      from: ["shuffle-facil", "shuffle-medio"],
    },
    {
      id: "m5-half-shuffle",
      title: "Half-Time Shuffle (Purdie / Rosanna)",
      description: "Caixa no 3, fantasmas no swing e bumbo no 1.",
      badge: "shuffle",
      bpmMin: 76,
      bpmTarget: 96,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(halfTimeShuffle)] },
    },
    {
      id: "m5-blues-128",
      title: "Blues Lento em 12/8",
      description: "Doze colcheias no ride, caixa no 4 e no 10.",
      badge: "12/8",
      bpmMin: 56,
      bpmTarget: 76,
      bars: 4,
      meter: [12, 8],
      chart: { kind: "pattern", layers: [layer(blues128)] },
    },
    {
      id: "m5-one-drop",
      title: "Reggae One-Drop",
      description: "O tempo 1 fica vazio. Bumbo e caixa caem juntos no 3.",
      badge: "reggae",
      bpmMin: 70,
      bpmTarget: 88,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(oneDrop)] },
    },
    {
      id: "bossa-facil",
      title: "Bossa Nova no Kit",
      description: "Ride leve, bumbo e caixa macia, sem pesar a mão.",
      badge: "bossa",
      bpmMin: 112,
      bpmTarget: 124,
      from: ["bossa-facil", "bossa-medio"],
    },
    {
      id: "pegada-superstition",
      title: "Pegada de Música: Superstition — funk",
      description: "Chimbal em semicolcheias, bumbo sincopado e fantasmas no funk.",
      badge: "pegada",
      pegada: true,
      bpmMin: 98,
      bpmTarget: 102,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(superstition)] },
    },
    {
      id: "samba-facil",
      title: "Samba Básico no Kit",
      description: "Telecoteco na caixa, bumbo no 2 e no 4, chimbal em colcheias.",
      badge: "samba",
      bpmMin: 96,
      bpmTarget: 108,
      from: ["samba-facil", "samba-medio"],
    },
    {
      id: "valsa-facil",
      title: "Valsa em 3/4",
      description: "Três tempos: bumbo no 1, caixa no 2 e no 3.",
      badge: "valsa",
      bpmMin: 96,
      bpmTarget: 120,
      meter: [3, 4],
      from: ["valsa-facil", "valsa-medio"],
    },
    {
      id: "seis-facil",
      title: "Balada em 6/8",
      description: "Dois tempos grandes, cada um com três colcheias.",
      badge: "6/8",
      bpmMin: 84,
      bpmTarget: 104,
      meter: [6, 8],
      from: ["seis-facil", "seis-medio"],
    },
    {
      id: "m5-jazz-ride",
      title: "Swing / Jazz Ride Pattern",
      description: "O desenho clássico do ride com o pedal do chimbal no 2 e no 4.",
      badge: "jazz",
      bpmMin: 100,
      bpmTarget: 140,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(jazzRide)] },
    },
    {
      id: "m5-baiao",
      title: "Baião / Groove Latino",
      description: "Bumbo no 1 e no 'a' do 1, surdo no meio, caixa respondendo.",
      badge: "baião",
      bpmMin: 96,
      bpmTarget: 120,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(baiao)] },
    },
    {
      id: "pegada-rosanna",
      title: "Pegada de Música: Rosanna — half-time shuffle",
      description: "Shuffle de meio-tempo com fantasmas e bumbo sincopado.",
      badge: "pegada",
      pegada: true,
      bpmMin: 86,
      bpmTarget: 90,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(rosanna)] },
    },
    {
      id: "pegada-three-little-birds",
      title: "Pegada de Música: Three Little Birds — one-drop",
      description: "One-drop leve: o 1 respira e o 3 segura o groove.",
      badge: "pegada",
      pegada: true,
      bpmMin: 74,
      bpmTarget: 78,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(threeBirds)] },
    },
  ],
);
