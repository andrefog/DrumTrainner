import { STICKERS } from "../copy";
import { defineModule } from "../factory";
import { cell, hatEighths, layer, rideEighths, rockBackbeat } from "../patterns";
import { LEGACY_DRAFTS } from "./legacy";

const arenaKick = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 114 }),
  cell(0.5, "kick", { velocity: 96 }),
  cell(2, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 114 }),
  cell(3, "snare", { hand: "L", velocity: 114 }),
];

/** Billie Jean: tight closed-hat eighths, kick on 1 and 3, dry snare on 2 and 4. */
const billie = [
  ...hatEighths().map((hit) => ({ ...hit, velocity: Number.isInteger(hit.quarter) ? 86 : 64 })),
  cell(0, "kick", { velocity: 112 }),
  cell(2, "kick", { velocity: 110 }),
  cell(1, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 118, flags: { accent: true } }),
];

const rideGroove = [
  ...rideEighths(),
  ...rockBackbeat(),
];

const popSync = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 112 }),
  cell(1.5, "kick", { velocity: 100 }),
  cell(2, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 114 }),
  cell(3, "snare", { hand: "L", velocity: 114 }),
];

const hatThenRideHats = [...hatEighths(), ...rockBackbeat()];
const hatThenRideRide = [...rideEighths(), ...rockBackbeat()];

/** Intro count: Phil Rudd's tight closed-hat eighths before the riff. */
const backInBlackCount = hatEighths().map((hit) => ({
  ...hit,
  velocity: Number.isInteger(hit.quarter) ? 96 : 78,
}));

/** Back in Black pocket: hats in eighths, kick on 1, 2& and 3, snare on 2 and 4. */
const backInBlack = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 120 }),
  cell(1.5, "kick", { velocity: 108 }),
  cell(2, "kick", { velocity: 116 }),
  cell(1, "snare", { hand: "L", velocity: 124, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 124, flags: { accent: true } }),
];

export const MODULE_1 = defineModule(
  {
    id: "m1",
    title: "Grooves Base",
    description: "Rock e pop em colcheias: chimbal, bumbo, caixa e a primeira troca para o ride.",
    order: 2,
    unlockStickerId: STICKERS.unitHats.id,
  },
  [
    LEGACY_DRAFTS["c3-groove"],
    {
      id: "rock-8-facil",
      title: "Rock das colcheias e resposta",
      description: "Groove de rock em colcheias; no segundo compasso o bumbo responde no contratempo.",
      badge: "rock",
      bpmMin: 80,
      bpmTarget: 104,
      from: ["rock-8-facil", "rock-8-medio"],
    },
    {
      id: "m1-arena-kick",
      title: "Bumbo duplo no 1 (Rock de Arena)",
      description: "Dois bumbos no 1 e no 'e' do 1, com o chimbal constante.",
      badge: "arena",
      bpmMin: 76,
      bpmTarget: 108,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(arenaKick)] },
    },
    {
      id: "disco-facil",
      title: "Pista de dança / Four on the Floor",
      description: "Bumbo em todos os tempos, caixa no 2 e no 4, chimbal em colcheias.",
      badge: "disco",
      bpmMin: 108,
      bpmTarget: 108,
      from: "disco-facil",
    },
    {
      id: "kick-8-medio",
      title: "Bumbo nas colcheias",
      description: "O pé direito toca todas as colcheias. Mantenha o pulso igual.",
      badge: "bumbo",
      bpmMin: 80,
      bpmTarget: 80,
      from: "kick-8-medio",
    },
    {
      id: "pegada-billie-jean",
      title: "Pegada de Música: Billie Jean — groove principal",
      description: "Chimbal fechado em colcheias, bumbo no 1 e no 3, caixa seca no 2 e no 4.",
      badge: "pegada",
      pegada: true,
      bpmMin: 114,
      bpmTarget: 117,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(billie)] },
    },
    {
      id: "kick-sync-medio",
      title: "Bumbo no contratempo",
      description: "Bumbo no 1 e nos contratempos. O pé entra no meio do tempo.",
      badge: "bumbo",
      bpmMin: 88,
      bpmTarget: 88,
      from: "kick-sync-medio",
    },
    {
      id: "m1-ride",
      title: "Condução no Ride",
      description: "Migre a mão direita do chimbal para o ride e mantenha o groove.",
      badge: "ride",
      bpmMin: 84,
      bpmTarget: 116,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(rideGroove)] },
    },
    {
      id: "halftime-facil",
      title: "Meio-tempo / Half-Time",
      description: "A caixa cai no 3. O tempo parece mais largo, o pulso continua.",
      badge: "meio-tempo",
      bpmMin: 76,
      bpmTarget: 92,
      from: ["halftime-facil", "halftime-medio"],
    },
    {
      id: "m1-pop-sync",
      title: "Groove Pop com Bumbo Sincopado",
      description: "Bumbo no 1, no 'e' do 2 e no 3. Caixa firme no 2 e no 4.",
      badge: "pop",
      bpmMin: 90,
      bpmTarget: 116,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(popSync)] },
    },
    {
      id: "m1-hat-ride",
      title: "Transição Chimbal para Ride",
      description: "Dois compassos no chimbal e dois no ride, sem tropeçar no tempo 1.",
      badge: "ride",
      bpmMin: 85,
      bpmTarget: 110,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [layer(hatThenRideHats, [0, 1]), layer(hatThenRideRide, [2, 3])],
      },
    },
    {
      id: "pegada-back-in-black",
      title: "Pegada de Música: Back in Black — levada",
      description: "Contagem no chimbal e levada cravada: bumbo no 1, no 'e' do 2 e no 3, caixa no 2 e no 4.",
      badge: "pegada",
      pegada: true,
      bpmMin: 90,
      bpmTarget: 94,
      bars: 4,
      chart: {
        kind: "pattern",
        layers: [layer(backInBlackCount, [0]), layer(backInBlack, [1, 2, 3])],
      },
    },
  ],
);
