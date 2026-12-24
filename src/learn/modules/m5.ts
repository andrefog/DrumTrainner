import { defineModule } from "../factory";
import { cell, hatEighths, layer, swingHat, swingRide } from "../patterns";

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

/** Superstition: four-on-the-floor, snare 2 and 4, funky 16th-hat chatter. */
const superstitionHats = [
  cell(0, "hihat", { hand: "R", velocity: 92 }),
  cell(0.5, "hihat", { hand: "R", velocity: 70 }),
  cell(1, "hihat", { hand: "R", velocity: 88 }),
  cell(1.5, "hihat", { hand: "R", velocity: 68 }),
  cell(1.75, "hihat", { hand: "R", velocity: 64 }),
  cell(2, "hihat", { hand: "R", velocity: 90 }),
  cell(2.25, "hihat", { hand: "R", velocity: 62 }),
  cell(2.5, "hihat", { hand: "R", velocity: 70 }),
  cell(3, "hihat", { hand: "R", velocity: 88 }),
  cell(3.5, "hihat", { hand: "R", velocity: 68 }),
  cell(3.75, "hihat", { hand: "R", velocity: 64 }),
];

const superstition = [
  ...superstitionHats,
  cell(0, "kick", { velocity: 116 }),
  cell(1, "kick", { velocity: 112 }),
  cell(2, "kick", { velocity: 114 }),
  cell(3, "kick", { velocity: 112 }),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(1.25, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(2.75, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
];

const superstitionTurn = [
  ...superstitionHats.filter((hit) => hit.quarter !== 3.5),
  cell(3.5, "hihat", { hand: "R", velocity: 104, flags: { open: true } }),
  cell(0, "kick", { velocity: 116 }),
  cell(1, "kick", { velocity: 112 }),
  cell(1.75, "kick", { velocity: 100 }),
  cell(2, "kick", { velocity: 114 }),
  cell(3, "kick", { velocity: 112 }),
  cell(3.75, "kick", { velocity: 98 }),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(2.5, "snare", { hand: "L", velocity: 108 }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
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

/** Rosanna half-time shuffle on the HI-HAT, ghost notes, Bo Diddley kick. */
const rosanna = [
  ...swingHat(4),
  cell(0, "kick", { velocity: 114 }),
  cell(1.667, "kick", { velocity: 100 }),
  cell(3.667, "kick", { velocity: 98 }),
  cell(2, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(0.333, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
  cell(1.333, "snare", { hand: "L", velocity: 38, flags: { ghost: true } }),
  cell(2.333, "snare", { hand: "L", velocity: 42, flags: { ghost: true } }),
  cell(2.667, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
  cell(3.333, "snare", { hand: "L", velocity: 40, flags: { ghost: true } }),
];

/** Three Little Birds one-drop: empty 1, kick+snare together on 3, hats with offbeat openings. */
const threeBirds = [
  cell(0, "hihat", { hand: "R", velocity: 78 }),
  cell(0.5, "hihat", { hand: "R", velocity: 70, flags: { open: true } }),
  cell(1, "hihat", { hand: "R", velocity: 76 }),
  cell(1.5, "hihat", { hand: "R", velocity: 68, flags: { open: true } }),
  cell(2, "hihat", { hand: "R", velocity: 80 }),
  cell(2.5, "hihat", { hand: "R", velocity: 70, flags: { open: true } }),
  cell(3, "hihat", { hand: "R", velocity: 76 }),
  cell(3.5, "hihat", { hand: "R", velocity: 68, flags: { open: true } }),
  cell(2, "kick", { velocity: 112 }),
  cell(2, "snare", { hand: "L", velocity: 114, flags: { accent: true } }),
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
      description: "Bumbo nos quatro tempos, chimbal funk em semicolcheias, caixa no 2 e no 4 e virada com chimbal aberto.",
      badge: "pegada",
      pegada: true,
      bpmMin: 98,
      bpmTarget: 101,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(superstition, [0, 1, 2]), layer(superstitionTurn, [3])] },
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
      description: "Half-time shuffle no chimbal (não no ride): caixa no 3, fantasmas nas tercinas e bumbo 1, 2-let, 4-let.",
      badge: "pegada",
      pegada: true,
      bpmMin: 82,
      bpmTarget: 86,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(rosanna)] },
    },
    {
      id: "pegada-three-little-birds",
      title: "Pegada de Música: Three Little Birds — one-drop",
      description: "One-drop: o tempo 1 fica vazio, bumbo e caixa caem juntos no 3, chimbal abrindo nos contratempos.",
      badge: "pegada",
      pegada: true,
      bpmMin: 72,
      bpmTarget: 74,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(threeBirds)] },
    },
  ],
);
