import type { Note, PieceId, Score } from "../types/score";

function n(bar: number, t: number, piece: PieceId, vel?: number): Note {
  return { bar, t, piece, vel: vel ?? 100 };
}

/** Classic rock groove: kick on 1+3, snare 2+4, closed HH 8ths */
export function grooveRock(bar: number): Note[] {
  const notes: Note[] = [];
  for (let i = 0; i < 8; i++) notes.push(n(bar, i * 0.5, "hihat_closed", i % 2 === 0 ? 90 : 70));
  notes.push(n(bar, 0, "kick", 110), n(bar, 2, "kick", 105));
  notes.push(n(bar, 1, "snare", 112), n(bar, 3, "snare", 112));
  return notes;
}

export function grooveHardRide(bar: number): Note[] {
  const notes: Note[] = [];
  for (let i = 0; i < 8; i++) notes.push(n(bar, i * 0.5, "ride", i % 2 === 0 ? 95 : 72));
  notes.push(n(bar, 0, "kick", 110), n(bar, 1.5, "kick", 95), n(bar, 2.5, "kick", 100));
  notes.push(n(bar, 1, "snare", 115), n(bar, 3, "snare", 115));
  return notes;
}

export function grooveChorusRide(bar: number): Note[] {
  const notes: Note[] = [];
  for (let i = 0; i < 8; i++) notes.push(n(bar, i * 0.5, "ride", 88));
  notes.push(n(bar, 0, "kick", 112), n(bar, 2, "kick", 108), n(bar, 3.5, "kick", 90));
  notes.push(n(bar, 1, "snare", 118), n(bar, 3, "snare", 118));
  notes.push(n(bar, 1.5, "hihat_open", 80));
  return notes;
}

export function fillVirada(bar: number): Note[] {
  return [
    n(bar, 0, "snare", 100),
    n(bar, 0.5, "tom_high", 105),
    n(bar, 1, "tom_mid", 108),
    n(bar, 1.5, "tom_floor", 110),
    n(bar, 2, "snare", 112),
    n(bar, 2.5, "tom_high", 100),
    n(bar, 3, "tom_floor", 115),
    n(bar, 3.5, "crash", 120),
    n(bar, 3.5, "kick", 120),
  ];
}

export const PRESETS: Record<string, Score> = {
  groove_verso: {
    version: 1,
    title: "Loop: Groove Verso (Rock Clássico)",
    bpm: 100,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "verse", name: "Groove Verso", startBar: 0, barCount: 1, kind: "groove" }],
    notes: grooveRock(0),
  },
  rock_virada: {
    version: 1,
    title: "Rock + Virada (3+1 compassos)",
    bpm: 108,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [
      { id: "v1", name: "Groove Verso", startBar: 0, barCount: 3, kind: "groove" },
      { id: "f1", name: "Virada", startBar: 3, barCount: 1, kind: "fill" },
    ],
    notes: [...grooveRock(0), ...grooveRock(1), ...grooveRock(2), ...fillVirada(3)],
  },
  hard_ride: {
    version: 1,
    title: "Hard Rock Ride (Sincopado)",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "hr", name: "Hard Rock Ride", startBar: 0, barCount: 1, kind: "groove" }],
    notes: grooveHardRide(0),
  },
  musica_completa: {
    version: 1,
    title: "Música Completa (8 compassos)",
    bpm: 112,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [
      { id: "verse", name: "Verso", startBar: 0, barCount: 4, kind: "groove" },
      { id: "chorus", name: "Refrão (Ride)", startBar: 4, barCount: 3, kind: "chorus" },
      { id: "fill", name: "Virada", startBar: 7, barCount: 1, kind: "fill" },
    ],
    notes: [
      ...grooveRock(0),
      ...grooveRock(1),
      ...grooveRock(2),
      ...grooveRock(3),
      ...grooveChorusRide(4),
      ...grooveChorusRide(5),
      ...grooveChorusRide(6),
      ...fillVirada(7),
    ],
  },
  maozinha_simples: {
    version: 1,
    title: "Mãozinhas: toques simples",
    bpm: 80,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "hands", name: "Toques simples", startBar: 0, barCount: 1, kind: "groove" }],
    notes: singleStrokes(0),
  },
  pezinho_pulso: {
    version: 1,
    title: "Pezinho no pulso",
    bpm: 80,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "feet", name: "Semínimas", startBar: 0, barCount: 1, kind: "groove" }],
    notes: kickPulse(0),
  },
};

export function singleStrokes(bar: number): Note[] {
  const notes: Note[] = [];
  for (let i = 0; i < 8; i++) notes.push(n(bar, i * 0.5, "snare", i % 2 === 0 ? 100 : 78));
  return notes;
}

export function kickPulse(bar: number): Note[] {
  return [0, 1, 2, 3].map((beat) => n(bar, beat, "kick", 110));
}
