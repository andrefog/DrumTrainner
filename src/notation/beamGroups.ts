/** Horizontal beam grouping for eighth and sixteenth notes, grouped by beat. */

export type BeamableNote = {
  t: number;
  voice: string;
  x: number;
  stemX: number;
  stemTop: number;
  stemDown: boolean;
};

export type BeamGroup = {
  voice: string;
  beat: number;
  notes: BeamableNote[];
  levels: 1 | 2;
};

const EPS = 0.04;

function near(value: number, target: number): boolean {
  return Math.abs(value - target) <= EPS;
}

function isEighthOrFiner(delta: number): boolean {
  return near(delta, 0.25) || near(delta, 0.5) || near(delta, 1 / 3) || near(delta, 2 / 3);
}

/**
 * Group consecutive same-voice notes that fall inside one beat
 * (`1 e & a`) so the editor staff can draw traditional beams.
 */
export function groupBeamsByBeat(notes: readonly BeamableNote[], beatsPerBar: number): BeamGroup[] {
  const span = Math.max(1, beatsPerBar);
  const byVoice = new Map<string, BeamableNote[]>();
  for (const note of notes) {
    const list = byVoice.get(note.voice);
    if (list) list.push(note);
    else byVoice.set(note.voice, [note]);
  }

  const groups: BeamGroup[] = [];
  for (const [voice, voiceNotes] of byVoice) {
    const sorted = [...voiceNotes].sort((a, b) => a.t - b.t);
    let current: BeamableNote[] = [];
    let currentBeat = -1;

    const flush = () => {
      if (current.length < 2) {
        current = [];
        return;
      }
      const sixteenths = current.some((note, index) => {
        const next = current[index + 1];
        return next != null && near(next.t - note.t, 0.25);
      });
      groups.push({
        voice,
        beat: currentBeat,
        notes: current,
        levels: sixteenths ? 2 : 1,
      });
      current = [];
    };

    for (let i = 0; i < sorted.length; i++) {
      const note = sorted[i];
      const beat = Math.min(span - 1, Math.max(0, Math.floor(note.t + EPS)));
      const prev = current[current.length - 1];
      const joins =
        prev != null &&
        beat === currentBeat &&
        isEighthOrFiner(note.t - prev.t);
      if (!joins) flush();
      if (current.length === 0) currentBeat = beat;
      current.push(note);
    }
    flush();
  }
  return groups;
}
