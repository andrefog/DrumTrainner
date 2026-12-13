import { encodeMidi } from "../../import/encodeMidi";
import type { LaneId, Song, SongNote } from "../../song/types";

const GM: Record<LaneId, number> = {
  kick: 36,
  snare: 38,
  hihat: 42,
  tom_a: 48,
  tom_m: 47,
  surdo: 43,
  crash: 49,
  ride: 51,
};

/** SMF with a tempo map and channel-10 General MIDI drums. */
export function songToMidi(song: Song): Uint8Array {
  const notes = song.notes
    .filter((note) => note.tick != null)
    .map((note) => ({
      tick: Math.max(0, Math.round(note.tick ?? 0)),
      durationTicks: 1,
      note: gmNote(note),
      velocity: Math.max(1, Math.min(127, Math.round(note.velocity))),
      channel: 9,
    }));
  return encodeMidi({
    ppq: song.resolution > 0 ? song.resolution : 480,
    format: 0,
    tempos: song.tempo.map((event) => ({ tick: event.tick, bpm: event.bpm })),
    timeSignatures: song.timeSignatures.map((event) => ({
      tick: event.tick,
      numerator: event.numerator,
      denominator: event.denominator,
    })),
    texts: (song.sections ?? []).map((section) => ({ tick: section.tick, text: `section ${section.name}` })),
    tracks: [{ name: "Drums", notes }],
  });
}

function gmNote(note: SongNote): number {
  if (note.lane === "hihat" && note.flags?.pedal) return 44;
  if (note.lane === "hihat" && note.flags?.open) return 46;
  return GM[note.lane];
}
