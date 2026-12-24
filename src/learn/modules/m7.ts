import { defineModule } from "../factory";
import { cell, hatEighths, layer, rideEighths } from "../patterns";

const footOstinato = [
  cell(0, "kick", { velocity: 112 }),
  cell(0.5, "hihat", { velocity: 92, flags: { pedal: true } }),
  cell(1, "kick", { velocity: 108 }),
  cell(1.5, "hihat", { velocity: 92, flags: { pedal: true } }),
  cell(2, "kick", { velocity: 112 }),
  cell(2.5, "hihat", { velocity: 92, flags: { pedal: true } }),
  cell(3, "kick", { velocity: 108 }),
  cell(3.5, "hihat", { velocity: 92, flags: { pedal: true } }),
  cell(1, "snare", { hand: "L", velocity: 110 }),
  cell(3, "snare", { hand: "L", velocity: 110 }),
];

const sambaFeet = [
  cell(0, "kick", { velocity: 108 }),
  cell(0.5, "hihat", { velocity: 88, flags: { pedal: true } }),
  cell(1, "kick", { velocity: 112 }),
  cell(1.5, "hihat", { velocity: 88, flags: { pedal: true } }),
  cell(2, "kick", { velocity: 104 }),
  cell(2.5, "hihat", { velocity: 88, flags: { pedal: true } }),
  cell(3, "kick", { velocity: 112 }),
  cell(3.5, "hihat", { velocity: 88, flags: { pedal: true } }),
  cell(0.5, "snare", { hand: "L", velocity: 86 }),
  cell(1.5, "snare", { hand: "R", velocity: 80 }),
  cell(2, "snare", { hand: "L", velocity: 112, flags: { accent: true } }),
  cell(3.5, "snare", { hand: "R", velocity: 84 }),
];

const chopVerse = [
  cell(0, "kick", { velocity: 116 }),
  cell(0.25, "kick", { velocity: 100 }),
  cell(0.5, "kick", { velocity: 104 }),
  cell(0, "crash", { hand: "R", velocity: 118 }),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(1.5, "kick", { velocity: 108 }),
  cell(1.75, "kick", { velocity: 100 }),
  cell(2, "kick", { velocity: 114 }),
  cell(2, "hihat", { hand: "R", velocity: 90 }),
  cell(2.5, "hihat", { hand: "R", velocity: 74 }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(3.5, "kick", { velocity: 102 }),
];

const kickPerm = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 112 }),
  cell(0.25, "kick", { velocity: 90 }),
  cell(0.75, "kick", { velocity: 92 }),
  cell(1.5, "kick", { velocity: 96 }),
  cell(2.25, "kick", { velocity: 94 }),
  cell(3, "kick", { velocity: 108 }),
  cell(1, "snare", { hand: "L", velocity: 114 }),
  cell(3, "snare", { hand: "L", velocity: 114 }),
];

const displacedBackbeat = [
  ...hatEighths(),
  cell(0, "kick", { velocity: 112 }),
  cell(2, "kick", { velocity: 108 }),
  cell(1.5, "snare", { hand: "L", velocity: 116 }),
  cell(3.5, "snare", { hand: "L", velocity: 116 }),
];

const jazzComping = [
  ...rideEighths().filter((_, i) => i % 2 === 0 || i === 3 || i === 7),
  cell(1, "hihat", { velocity: 90, flags: { pedal: true } }),
  cell(3, "hihat", { velocity: 90, flags: { pedal: true } }),
  cell(0.5, "snare", { hand: "L", velocity: 70 }),
  cell(2.5, "kick", { velocity: 88 }),
  cell(3.5, "snare", { hand: "L", velocity: 76 }),
];

const fiftyWays = [
  cell(0, "snare", { hand: "R", velocity: 100 }),
  cell(0.5, "snare", { hand: "L", velocity: 78 }),
  cell(1, "snare", { hand: "R", velocity: 112, flags: { accent: true } }),
  cell(1.5, "snare", { hand: "L", velocity: 76 }),
  cell(2, "snare", { hand: "R", velocity: 96 }),
  cell(2.5, "snare", { hand: "L", velocity: 78 }),
  cell(3, "snare", { hand: "R", velocity: 112, flags: { accent: true } }),
  cell(3.5, "snare", { hand: "L", velocity: 80 }),
  cell(0, "kick", { velocity: 110 }),
  cell(2, "kick", { velocity: 106 }),
  cell(0, "hihat", { hand: "R", velocity: 84 }),
  cell(2, "hihat", { hand: "R", velocity: 80 }),
];

export const MODULE_7 = defineModule(
  {
    id: "m7",
    title: "Independência e Coordenação Avançada",
    description: "Pés em ostinato, samba, bumbo em semicolcheias e jazz a quatro membros.",
    order: 8,
    unlockStickerId: "sticker-unidade-independencia",
  },
  [
    {
      id: "kick-snare-medio",
      title: "Pés e Caixa — Independência Inicial",
      description: "Bumbo em colcheias com a caixa no 2 e no 4.",
      badge: "independência",
      bpmMin: 92,
      bpmTarget: 92,
      from: "kick-snare-medio",
    },
    {
      id: "m7-foot-ostinato",
      title: "Ostinato de Pés (Bumbo + Chimbal Alternados)",
      description: "Bumbo e pedal do chimbal se revezam enquanto a caixa segura o 2 e o 4.",
      badge: "pés",
      bpmMin: 76,
      bpmTarget: 104,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(footOstinato)] },
    },
    {
      id: "m7-samba-feet",
      title: "Ostinato de Samba nos Pés + Melodia na Caixa",
      description: "Os pés repetem o samba; a caixa desenha a melodia por cima.",
      badge: "samba",
      bpmMin: 84,
      bpmTarget: 112,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(sambaFeet)] },
    },
    {
      id: "pegada-chop-suey-verso",
      title: "Pegada de Música: Chop Suey! — groove do verso",
      description: "Rajadas de bumbo contra caixa e pratos, com trocas rápidas de seção.",
      badge: "pegada",
      pegada: true,
      bpmMin: 124,
      bpmTarget: 128,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(chopVerse)] },
    },
    {
      id: "m7-kick-perm",
      title: "Permutações de Semicolcheias no Bumbo",
      description: "O bumbo visita o 1, o 'e', o 'a' e outros cantos do tempo.",
      badge: "bumbo",
      bpmMin: 76,
      bpmTarget: 100,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(kickPerm)] },
    },
    {
      id: "m7-displaced-backbeat",
      title: "Deslocamento de Caixa (Backbeat Deslocado)",
      description: "A caixa sai do 2 e do 4 e cai no contratempo seguinte.",
      badge: "deslocada",
      bpmMin: 80,
      bpmTarget: 108,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(displacedBackbeat)] },
    },
    {
      id: "m7-jazz-comping",
      title: "Independência 4 Membros — Comping no Jazz",
      description: "Ride, pedal no 2 e 4, e conversas leves de bumbo e caixa.",
      badge: "jazz",
      bpmMin: 96,
      bpmTarget: 130,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(jazzComping)] },
    },
    {
      id: "pegada-50-ways",
      title: "Pegada de Música: 50 Ways to Leave Your Lover — marcha",
      description: "Marcha de caixa com bumbo e chimbal marcando o passo.",
      badge: "pegada",
      pegada: true,
      bpmMin: 104,
      bpmTarget: 108,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(fiftyWays)] },
    },
  ],
);
