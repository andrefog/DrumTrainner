import { Midi } from "@tonejs/midi";
import type { RawHit } from "./drumMap";
import type { SongSection, TempoEvent, TimeSignatureEvent } from "../song/types";

export type MidiTrackData = {
  name: string;
  /** 0–15, as stored in the file. */
  channel: number;
  notes: RawHit[];
};

export type ParsedMidi = {
  ppq: number;
  tempos: TempoEvent[];
  timeSignatures: TimeSignatureEvent[];
  sections: SongSection[];
  dynamics: boolean;
  tracks: MidiTrackData[];
};

export function parseMidiBytes(data: Uint8Array): ParsedMidi {
  let midi: Midi;
  try {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    midi = new Midi(copy);
  } catch {
    throw new Error("Não foi possível ler o arquivo MIDI.");
  }

  const tempos: TempoEvent[] = midi.header.tempos.map((event) => ({
    tick: event.ticks,
    bpm: event.bpm,
  }));
  if (!tempos.length) tempos.push({ tick: 0, bpm: 120 });

  const timeSignatures: TimeSignatureEvent[] = midi.header.timeSignatures.map((event) => ({
    tick: event.ticks,
    numerator: event.timeSignature[0] || 4,
    denominator: event.timeSignature[1] || 4,
  }));
  if (!timeSignatures.length) timeSignatures.push({ tick: 0, numerator: 4, denominator: 4 });

  const sections: SongSection[] = [];
  let dynamics = false;
  for (const meta of midi.header.meta) {
    if (/ENABLE_CHART_DYNAMICS/i.test(meta.text)) dynamics = true;
    const name = midiSectionName(meta.text);
    if (name) sections.push({ tick: meta.ticks, name });
  }

  const tracks: MidiTrackData[] = midi.tracks.map((track) => ({
    name: track.name ?? "",
    channel: track.notes.length ? track.channel : 0,
    notes: track.notes.map((note) => ({
      tick: note.ticks,
      value: note.midi,
      velocity: Math.max(1, Math.round(note.velocity * 127)),
      durationTicks: note.durationTicks,
    })),
  }));

  return {
    ppq: midi.header.ppq || 480,
    tempos,
    timeSignatures,
    sections,
    dynamics,
    tracks,
  };
}

function midiSectionName(text: string): string | null {
  const trimmed = text.trim().replace(/^\[/, "").replace(/\]$/, "");
  const match = /^section\s+(.+)$/i.exec(trimmed);
  return match ? match[1].trim() : null;
}
