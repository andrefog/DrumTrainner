import { describe, expect, it } from "vitest";
import { encodeMidi } from "./encodeMidi";
import { gmLane } from "./drumMap";
import { fixtureText, noteAt } from "./testUtil";
import { openImport } from "./session";

const GM_CASES: { note: number; lane: string; open?: boolean; pedal?: boolean }[] = [
  { note: 35, lane: "kick" },
  { note: 36, lane: "kick" },
  { note: 37, lane: "snare" },
  { note: 38, lane: "snare" },
  { note: 40, lane: "snare" },
  { note: 42, lane: "hihat" },
  { note: 44, lane: "hihat", pedal: true },
  { note: 46, lane: "hihat", open: true },
  { note: 48, lane: "tom_a" },
  { note: 50, lane: "tom_a" },
  { note: 45, lane: "tom_m" },
  { note: 47, lane: "tom_m" },
  { note: 41, lane: "surdo" },
  { note: 43, lane: "surdo" },
  { note: 49, lane: "crash" },
  { note: 52, lane: "crash" },
  { note: 55, lane: "crash" },
  { note: 57, lane: "crash" },
  { note: 51, lane: "ride" },
  { note: 53, lane: "ride" },
  { note: 59, lane: "ride" },
];

describe("lane mapping", () => {
  it("maps every General MIDI drum in the contract and reports the rest", () => {
    for (const row of GM_CASES) {
      expect(gmLane(row.note)?.lane).toBe(row.lane);
    }
    expect(gmLane(31)).toBeNull();

    const midi = encodeMidi({
      ppq: 480,
      tempos: [{ tick: 0, bpm: 120 }],
      tracks: [
        {
          name: "Drums",
          notes: [
            ...GM_CASES.map((row, index) => ({
              tick: index * 10,
              durationTicks: 5,
              note: row.note,
              velocity: 100,
              channel: 9,
            })),
            { tick: 0, durationTicks: 5, note: 31, velocity: 40, channel: 9 },
          ],
        },
      ],
    });
    const built = openImport([{ name: "kit.mid", data: midi }]).build(0, "expert");
    expect(built.unmapped.map((item) => item.note)).toEqual([31]);
    for (const row of GM_CASES) {
      const note = built.song.notes.find((item) => item.lane === row.lane && item.flags?.open === (row.open || undefined) && item.flags?.pedal === (row.pedal || undefined));
      expect(note, `lane ${row.lane} for MIDI ${row.note}`).toBeTruthy();
    }
    const open = built.song.notes.find((note) => note.flags?.open);
    const pedal = built.song.notes.find((note) => note.flags?.pedal);
    expect(open?.lane).toBe("hihat");
    expect(pedal?.lane).toBe("hihat");
  });

  it("maps a 4-lane .chart without cymbal markers onto toms", () => {
    const built = openImport([
      { name: "notes.chart", data: new TextEncoder().encode(fixtureText("four-lane.chart")) },
    ]).build(0, "expert");
    expect(built.drumStyle).toBe("4-lane");
    expect(built.song.notes.map((note) => note.lane).sort()).toEqual(
      ["kick", "snare", "surdo", "tom_a", "tom_m"].sort(),
    );
    expect(built.warnings.some((warning) => warning.includes("tons"))).toBe(true);
  });

  it("maps 5-lane Guitar Hero colors onto chimbal, tom, crash, and surdo", () => {
    const built = openImport([
      { name: "notes.chart", data: new TextEncoder().encode(fixtureText("five-lane.chart")) },
    ]).build(0, "expert");
    expect(built.drumStyle).toBe("5-lane");
    expect(noteAt(built.song.notes, 0, "kick").lane).toBe("kick");
    expect(noteAt(built.song.notes, 0, "snare").lane).toBe("snare");
    expect(noteAt(built.song.notes, 0, "hihat").flags?.cymbal).toBe(true);
    expect(noteAt(built.song.notes, 0, "tom_m").flags?.cymbal).toBeUndefined();
    expect(noteAt(built.song.notes, 0, "crash").flags?.cymbal).toBe(true);
    expect(noteAt(built.song.notes, 0, "surdo").flags?.cymbal).toBeUndefined();
  });

  it("keeps an accented yellow cymbal on Chimbal", () => {
    const chart = `[Song]
{
  Name = "Accent"
  Artist = "Fixture"
  Resolution = 192
  Offset = 0
}
[SyncTrack]
{
  0 = B 120000
}
[ExpertDrums]
{
  0 = N 2 0
  0 = N 66 0
  0 = N 35 0
}
`;
    const built = openImport([{ name: "notes.chart", data: new TextEncoder().encode(chart) }]).build(0, "expert");
    const hat = noteAt(built.song.notes, 0, "hihat");
    expect(hat.flags?.accent).toBe(true);
    expect(hat.flags?.cymbal).toBe(true);
    expect(hat.velocity).toBe(127);
  });

  it("reads a 5-lane MIDI without turning yellow into a tom", () => {
    const midi = encodeMidi({
      ppq: 480,
      tempos: [{ tick: 0, bpm: 100 }],
      tracks: [
        {
          name: "PART DRUMS",
          notes: [96, 97, 98, 99, 100, 101].map((note) => ({
            tick: 0,
            durationTicks: 60,
            note,
            velocity: 100,
            channel: 9,
          })),
        },
      ],
    });
    const built = openImport([{ name: "notes.mid", data: midi }]).build(0, "expert");
    expect(built.drumStyle).toBe("5-lane");
    expect(built.laneCounts).toMatchObject({
      kick: 1,
      snare: 1,
      hihat: 1,
      tom_m: 1,
      crash: 1,
      surdo: 1,
      tom_a: 0,
      ride: 0,
    });
  });
});
