import { hit, makeExercise, steps, type Exercise } from "./build";

const four = [4, 4] as const;

/**
 * Foot patterns.
 * There is no separate hi-hat pedal lane: the pedal note shares `hihat_closed`,
 * so the chick exercises use that piece.
 */
export const FEET: readonly Exercise[] = [
  makeExercise({
    id: "kick-pulse-facil",
    category: "feet",
    level: "Fácil",
    title: "Bumbo no pulso",
    badge: "bumbo",
    bpm: 76,
    meter: four,
    section: "Bumbo",
    notes: [0, 1, 2, 3].map((t) => hit(0, t, "kick", 112)),
  }),
  makeExercise({
    id: "kick-8-medio",
    category: "feet",
    level: "Médio",
    title: "Bumbo nas colcheias",
    badge: "bumbo",
    bpm: 80,
    meter: four,
    section: "Bumbo",
    notes: steps(0, "kick", 0.5, 4, (i) => (i % 2 === 0 ? 114 : 90)),
  }),
  makeExercise({
    id: "kick-sync-medio",
    category: "feet",
    level: "Médio",
    title: "Bumbo no contratempo",
    badge: "bumbo",
    bpm: 88,
    meter: four,
    section: "Bumbo",
    notes: [0, 1.5, 2.5, 3.5].map((t) => hit(0, t, "kick", t === 0 ? 114 : 100)),
  }),
  makeExercise({
    id: "hat-pedal-facil",
    category: "feet",
    level: "Fácil",
    title: "Pezinho no chimbal",
    badge: "pedal",
    bpm: 72,
    meter: four,
    section: "Pedal do chimbal",
    notes: [0, 1, 2, 3].map((t) => hit(0, t, "hihat_closed", 100)),
  }),
  makeExercise({
    id: "hat-pedal-medio",
    category: "feet",
    level: "Médio",
    title: "Chimbal com o pé",
    badge: "pedal",
    bpm: 84,
    meter: four,
    section: "Pedal do chimbal",
    notes: [
      ...steps(0, "hihat_closed", 0.5, 4, 96),
      hit(0, 0, "kick", 110),
      hit(0, 2, "kick", 106),
    ],
  }),
  makeExercise({
    id: "kick-snare-facil",
    category: "feet",
    level: "Fácil",
    title: "Bumbo e caixa",
    badge: "independência",
    bpm: 76,
    meter: four,
    section: "Bumbo e caixa",
    notes: [
      hit(0, 0, "kick", 112),
      hit(0, 2, "kick", 108),
      hit(0, 1, "snare", 114, "L"),
      hit(0, 3, "snare", 114, "L"),
    ],
  }),
  makeExercise({
    id: "kick-snare-medio",
    category: "feet",
    level: "Médio",
    title: "Pés e caixa",
    badge: "independência",
    bpm: 92,
    meter: four,
    section: "Bumbo e caixa",
    notes: [
      ...steps(0, "kick", 0.5, 4, (i) => (i % 2 === 0 ? 112 : 88)),
      hit(0, 1, "snare", 116, "L"),
      hit(0, 3, "snare", 116, "L"),
    ],
  }),
];
