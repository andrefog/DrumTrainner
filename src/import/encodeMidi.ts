/** Small SMF writer used to build test fixtures. Not part of the player. */

export type EncodedNote = {
  tick: number;
  durationTicks: number;
  note: number;
  velocity: number;
  /** 0–15. Channel 9 is General MIDI drums. */
  channel: number;
};

export type EncodedTrack = {
  name?: string;
  notes: EncodedNote[];
};

export type EncodedMidi = {
  ppq: number;
  tempos: { tick: number; bpm: number }[];
  timeSignatures?: { tick: number; numerator: number; denominator: number }[];
  /** Text meta events written on the first track (for example ENABLE_CHART_DYNAMICS). */
  texts?: { tick: number; text: string }[];
  /** 0 is a single-track file. Defaults to 1 so multi-track fixtures stay format 1. */
  format?: 0 | 1;
  tracks: EncodedTrack[];
};

type Item = { tick: number; order: number; data: number[] };

function vlq(value: number): number[] {
  if (!Number.isInteger(value) || value < 0) throw new Error(`VLQ inválido: ${value}`);
  const bytes = [value & 0x7f];
  let rest = value >> 7;
  while (rest > 0) {
    bytes.push((rest & 0x7f) | 0x80);
    rest >>= 7;
  }
  return bytes.reverse();
}

function meta(type: number, data: number[]): number[] {
  return [0xff, type, ...vlq(data.length), ...data];
}

function textMeta(type: number, text: string): number[] {
  return meta(type, [...new TextEncoder().encode(text)]);
}

function encodeTrack(items: Item[]): Uint8Array {
  const sorted = [...items].sort((a, b) => a.tick - b.tick || a.order - b.order);
  const bytes: number[] = [];
  let last = 0;
  for (const item of sorted) {
    bytes.push(...vlq(item.tick - last), ...item.data);
    last = item.tick;
  }
  bytes.push(...vlq(0), ...meta(0x2f, []));
  return Uint8Array.from(bytes);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length);
  out[0] = type.charCodeAt(0);
  out[1] = type.charCodeAt(1);
  out[2] = type.charCodeAt(2);
  out[3] = type.charCodeAt(3);
  new DataView(out.buffer).setUint32(4, data.length);
  out.set(data, 8);
  return out;
}

export function encodeMidi(spec: EncodedMidi): Uint8Array {
  const tracks = spec.tracks.map((track, index) => {
    const items: Item[] = [];
    if (track.name) items.push({ tick: 0, order: 0, data: textMeta(0x03, track.name) });
    if (index === 0) {
      for (const text of spec.texts ?? []) {
        items.push({ tick: text.tick, order: 0, data: textMeta(0x01, text.text) });
      }
      for (const tempo of spec.tempos) {
        const us = Math.round(60_000_000 / tempo.bpm);
        items.push({
          tick: tempo.tick,
          order: 0,
          data: meta(0x51, [(us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]),
        });
      }
      for (const signature of spec.timeSignatures ?? []) {
        const exponent = Math.round(Math.log2(signature.denominator));
        items.push({
          tick: signature.tick,
          order: 0,
          data: meta(0x58, [signature.numerator, exponent, 24, 8]),
        });
      }
    }
    for (const note of track.notes) {
      const channel = note.channel & 0x0f;
      items.push({
        tick: note.tick,
        order: 2,
        data: [0x90 | channel, note.note & 0x7f, note.velocity & 0x7f],
      });
      items.push({
        tick: note.tick + Math.max(0, note.durationTicks),
        order: 1,
        data: [0x80 | channel, note.note & 0x7f, 0],
      });
    }
    return encodeTrack(items);
  });

  const header = new Uint8Array(14);
  const view = new DataView(header.buffer);
  header.set([0x4d, 0x54, 0x68, 0x64], 0);
  view.setUint32(4, 6);
  view.setUint16(8, spec.format ?? 1);
  view.setUint16(10, tracks.length);
  view.setUint16(12, spec.ppq);

  const parts = [header, ...tracks.map((data) => chunk("MTrk", data))];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
