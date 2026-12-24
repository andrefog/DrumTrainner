import { describe, expect, it } from "vitest";
import { audioRoleForName, isDrumStemSet, pickAudioFiles } from "../import/audioFiles";
import { openImport } from "../import/session";
import { fixtureText } from "../import/testUtil";
import { parseSng, readSngEntry, SngParseError } from "./parseSng";

const MASK = Uint8Array.from({ length: 16 }, (_, i) => 0x35 + i * 7);

describe("sng container", () => {
  it("reads metadata, chart text, and masked audio, and ignores art", () => {
    const chart = new TextEncoder().encode(fixtureText("pro-tempo-triplet.chart"));
    const drums = Uint8Array.from([4, 5, 6]);
    const drumsLayer = Uint8Array.from([9, 9]);
    const mix = Uint8Array.from([1, 2, 3, 4]);
    const guitar = Uint8Array.from([7]);
    const bass = Uint8Array.from([8, 8]);
    const vocals = Uint8Array.from([3]);
    const packed = encodeSng(
      { name: "Do Sng", artist: "Banda Sng", charter: "Ana", delay: "0.5" },
      [
        { name: "notes.chart", data: chart },
        { name: "drums.ogg", data: drums },
        { name: "drums_1.ogg", data: drumsLayer },
        { name: "song.ogg", data: mix },
        { name: "guitar.ogg", data: guitar },
        { name: "bass.ogg", data: bass },
        { name: "vocals.ogg", data: vocals },
        { name: "album.jpg", data: Uint8Array.from([8]) },
        { name: "preview.ogg", data: Uint8Array.from([3, 3]) },
      ],
      MASK,
    );

    const parsed = parseSng(packed);
    expect(parsed.version).toBe(1);
    expect(parsed.metadata).toMatchObject({ name: "Do Sng", artist: "Banda Sng", charter: "Ana", delay: "0.5" });
    const chartEntry = parsed.entries.find((entry) => entry.name === "notes.chart");
    expect(chartEntry).toBeTruthy();
    expect(readSngEntry(packed, parsed.mask, chartEntry!)).toEqual(chart);
    const stored = packed.subarray(chartEntry!.offset, chartEntry!.offset + chartEntry!.size);
    expect(stored).not.toEqual(chart);

    const session = openImport([{ name: "banda.sng", data: packed }]);
    const built = session.build(0, "expert");
    expect(built.song.title).toBe("Do Sng");
    expect(built.song.artist).toBe("Banda Sng");
    expect(built.song.source?.charter).toBe("Ana");
    expect(built.song.offsetMs).toBe(500);
    expect(built.song.notes.length).toBeGreaterThan(0);
    expect(session.audio.map((file) => file.role).sort()).toEqual(["bass", "drums", "mix", "other", "vocals"]);
    expect(session.audio.find((file) => file.role === "drums")?.data).toEqual(drums);
    expect(session.audio.find((file) => file.role === "other")?.data).toEqual(guitar);
    expect(session.audio.some((file) => file.name.includes("album") || file.name.includes("preview"))).toBe(false);
  });

  it("rejects a file that is not SNGPKG, a newer version, and a short header", () => {
    expect(() => parseSng(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(SngParseError);
    const junk = new Uint8Array(30);
    junk.set(new TextEncoder().encode("NOTSNG"));
    expect(() => parseSng(junk)).toThrow(/SNGPKG/);
    const newer = encodeSng({}, [{ name: "notes.chart", data: Uint8Array.from([1]) }], MASK);
    newer[6] = 2;
    expect(() => parseSng(newer)).toThrow(/versão/);
    try {
      parseSng(Uint8Array.from([1, 2, 3]));
    } catch (err) {
      expect(err).toBeInstanceOf(SngParseError);
      expect((err as SngParseError).code).toBe("truncated");
      expect((err as SngParseError).needed).toBe(26);
    }
  });
});

describe("stem names inside a song folder", () => {
  it("maps Clone Hero stem names and keeps the unsuffixed drum file", () => {
    expect(audioRoleForName("Song.opus")).toBe("mix");
    expect(audioRoleForName("drums_1.ogg")).toBe("drums");
    expect(audioRoleForName("guitar.ogg")).toBe("other");
    expect(audioRoleForName("rhythm.ogg")).toBe("other");
    expect(audioRoleForName("vocals_2.ogg")).toBe("vocals");
    expect(audioRoleForName("preview.ogg")).toBeNull();
    expect(audioRoleForName("album.jpg")).toBeNull();

    const picked = pickAudioFiles([
      { name: "drums_1.ogg" },
      { name: "drums.ogg" },
      { name: "song.mp3" },
      { name: "rhythm.ogg" },
      { name: "guitar.ogg" },
      { name: "bass.ogg" },
      { name: "vocals.ogg" },
      { name: "notes.chart" },
    ]);
    expect(picked.map((item) => `${item.role}:${item.file.name}`).sort()).toEqual([
      "bass:bass.ogg",
      "drums:drums.ogg",
      "mix:song.mp3",
      "other:guitar.ogg",
      "vocals:vocals.ogg",
    ]);
    expect(isDrumStemSet(picked.map((item) => item.role))).toBe(true);
    expect(isDrumStemSet(["drums", "mix", "no_drums"])).toBe(false);
    expect(isDrumStemSet(["drums", "no_drums"])).toBe(true);
  });
});

function encodeSng(
  metadata: Record<string, string>,
  files: { name: string; data: Uint8Array }[],
  mask: Uint8Array,
): Uint8Array {
  const pairs = Object.entries(metadata).map(([key, value]) => {
    const keyBytes = new TextEncoder().encode(key);
    const valueBytes = new TextEncoder().encode(value);
    return concat([i32(keyBytes.length), keyBytes, i32(valueBytes.length), valueBytes]);
  });
  const metaBody = concat([u64(pairs.length), ...pairs]);
  const indexBodyLen = 8 + files.reduce((sum, file) => sum + 1 + new TextEncoder().encode(file.name).length + 16, 0);
  let cursor = 50 + metaBody.length + indexBodyLen;
  const metas: Uint8Array[] = [];
  const payloads: Uint8Array[] = [];
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const nameLen = new Uint8Array([name.length]);
    metas.push(concat([nameLen, name, u64(file.data.length), u64(cursor)]));
    payloads.push(maskBytes(file.data, mask));
    cursor += file.data.length;
  }
  const indexBody = concat([u64(files.length), ...metas]);
  const fileBytes = concat(payloads);
  return concat([
    new TextEncoder().encode("SNGPKG"),
    u32(1),
    mask,
    u64(metaBody.length),
    metaBody,
    u64(indexBody.length),
    indexBody,
    u64(fileBytes.length),
    fileBytes,
  ]);
}

function maskBytes(plain: Uint8Array, mask: Uint8Array): Uint8Array {
  const out = new Uint8Array(plain.length);
  for (let i = 0; i < plain.length; i++) out[i] = plain[i]! ^ mask[i & 15]! ^ (i & 0xff);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function u32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function u64(value: number): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(value), true);
  return bytes;
}

function i32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value, true);
  return bytes;
}
