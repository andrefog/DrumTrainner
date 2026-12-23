import { defineModule } from "../factory";
import { altHands, cell, hatEighths, layer, rideEighths, rockBackbeat, sixteenthTripletOffsets } from "../patterns";

const hatBark = [
  ...hatEighths().filter((hit) => hit.quarter !== 3.5),
  cell(3.5, "hihat", { hand: "R", velocity: 108, flags: { open: true } }),
  ...rockBackbeat(),
];

/**
 * You Could Be Mine intro: 16th-note quad around the toms, kick on every quarter,
 * snare accents answering the toms — not a slow descending scale.
 */
const mineIntro = [
  ...[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map((quarter, i) => {
    const lane = i < 4 ? "tom_a" : i < 8 ? "tom_m" : i < 12 ? "surdo" : i < 14 ? "tom_a" : "tom_m";
    return cell(quarter, lane, { hand: altHands(i), velocity: i % 4 === 0 ? 118 : 104 });
  }),
  cell(0, "kick", { velocity: 116 }),
  cell(1, "kick", { velocity: 114 }),
  cell(2, "kick", { velocity: 116 }),
  cell(3, "kick", { velocity: 114 }),
  cell(1, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 120, flags: { accent: true } }),
];

const mineGroove = [
  cell(0, "crash", { hand: "R", velocity: 122 }),
  ...hatEighths().slice(1),
  cell(0, "kick", { velocity: 118 }),
  cell(1.5, "kick", { velocity: 108 }),
  cell(2, "kick", { velocity: 114 }),
  cell(1, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
  cell(3, "snare", { hand: "L", velocity: 122, flags: { accent: true } }),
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

/**
 * Come Together intro/verse lick: ride+kick eighths on 1, hi-hat ruff on 2,
 * 16th-triplet tom run, then high-tom/floor-tom ruff on 4.
 */
const comeTogether = (() => {
  const trip = sixteenthTripletOffsets();
  const cells = [
    cell(0, "ride", { hand: "R", velocity: 100 }),
    cell(0, "kick", { velocity: 112 }),
    cell(0.5, "ride", { hand: "R", velocity: 88 }),
    cell(0.5, "kick", { velocity: 104 }),
  ];
  const hatHands: Array<"L" | "R"> = ["L", "R", "L", "R"];
  [trip[0], trip[1], trip[2], 0.5].forEach((offset, i) => {
    cells.push(cell(1 + offset, "hihat", { hand: hatHands[i], velocity: i === 3 ? 108 : 78 }));
  });
  trip.forEach((offset, i) => {
    cells.push(cell(2 + offset, i === 5 ? "tom_m" : "tom_a", { hand: hatHands[i % 2], velocity: i === 5 ? 110 : 96 }));
  });
  const ruffLanes = ["tom_a", "surdo", "tom_a", "surdo"] as const;
  [trip[0], trip[1], trip[2], 0.5].forEach((offset, i) => {
    cells.push(
      cell(3 + offset, ruffLanes[i], {
        hand: hatHands[i],
        velocity: i === 3 ? 118 : 94,
        flags: i === 3 ? { accent: true } : undefined,
      }),
    );
  });
  return cells;
})();

/**
 * Sunday Bloody Sunday: RLRL 16ths moving between hat and snare,
 * kick on every quarter, open-hat bark on 4&.
 * Snare accents: 1, 1a, 2&, 3, 4 plus the two-note pickups.
 */
const sundayMarch = (() => {
  const snareAt = new Set([0, 0.75, 1.5, 2, 3, 3.75]);
  const cells = [0, 1, 2, 3].map((beat) => cell(beat, "kick", { velocity: 114 }));
  for (let i = 0; i < 16; i += 1) {
    const quarter = i * 0.25;
    const hand = altHands(i);
    if (snareAt.has(quarter)) {
      cells.push(
        cell(quarter, "snare", {
          hand,
          velocity: quarter === 0 || quarter === 2 || quarter === 3 ? 120 : 108,
          flags: quarter === 0 || quarter === 2 || quarter === 3 ? { accent: true } : undefined,
        }),
      );
    } else if (quarter === 3.5) {
      cells.push(cell(quarter, "hihat", { hand, velocity: 108, flags: { open: true } }));
    } else {
      cells.push(cell(quarter, "hihat", { hand, velocity: Number.isInteger(quarter) ? 86 : 68 }));
    }
  }
  return cells;
})();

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
      description: "Quad em semicolcheias nos tons, bumbo em cada tempo e caixa marcada, no andamento da faixa.",
      badge: "pegada",
      pegada: true,
      bpmMin: 146,
      bpmTarget: 152,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(mineIntro, [0, 1]), layer(mineGroove, [2, 3])] },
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
      description: "Ride e bumbo no 1, rufo de chimbal no 2 e a descida dos tons em tercinas de semicolcheia.",
      badge: "pegada",
      pegada: true,
      bpmMin: 80,
      bpmTarget: 82,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(comeTogether)] },
    },
    {
      id: "pegada-sunday-bloody-sunday",
      title: "Pegada de Música: Sunday Bloody Sunday — marcha",
      description: "Marcha militar: caixa em 1, 1a, 2&, 3 e 4, bumbo em cada tempo e chimbal aberto no 'e' do 4.",
      badge: "pegada",
      pegada: true,
      bpmMin: 100,
      bpmTarget: 102,
      bars: 4,
      chart: { kind: "pattern", layers: [layer(sundayMarch)] },
    },
  ],
);
