import { describe, expect, it } from "vitest";
import { ChartImport } from "./ChartImport";
import { presentDifficulties, songForChoice } from "./chartChoice";
import { melodicPartsFromChart } from "../audio/instrumentParts";
import { fixtureBytes } from "./testUtil";
import { openImport } from "./session";

const CHART = `[Song]
{
  Resolution = 192
  Name = "Teste"
}
[SyncTrack]
{
  0 = B 120000
  0 = TS 4
}
[ExpertDrums]
{
  0 = N 0 0
  192 = N 1 0
}
[EasyDrums]
{
  0 = N 0 0
}
[ExpertSingle]
{
  0 = N 0 0
  192 = N 2 96
}
[ExpertDoubleBass]
{
  0 = N 1 0
}
`;

describe("difficulty and track rebuild the song", () => {
  it("rebuilds a Rock Band chart when the difficulty changes", () => {
    const importer = new ChartImport();
    importer.load([{ name: "notes.mid", data: fixtureBytes("rb-tempo-triplet.mid") }]);
    const expert = importer.songForDisk();
    importer.setDifficulty("expert+");
    const plus = importer.songForDisk();
    expect(expert?.source?.difficulty).toBe("expert");
    expect(plus?.source?.difficulty).toBe("expert+");
    expect(plus!.notes.length).toBeGreaterThan(expert!.notes.length);
    expect(presentDifficulties(importer.session!, importer.track)).toEqual(
      expect.arrayContaining(["expert", "expert+"]),
    );
  });

  it("rebuilds a General MIDI file when another instrument track is chosen", () => {
    const importer = new ChartImport();
    importer.load([{ name: "band.mid", data: fixtureBytes("gm-tempo-triplet.mid") }]);
    const drums = importer.songForDisk();
    const piano = importer.session!.tracks.find((track) => track.name === "Piano");
    expect(piano).toBeTruthy();
    importer.setTrack(piano!.index);
    const rebuilt = importer.songForDisk();
    expect(rebuilt?.source?.trackName).toBe("Piano");
    expect(rebuilt!.notes).not.toEqual(drums!.notes);
    expect(songForChoice(importer.session!, piano!.index, "expert").source?.trackName).toBe("Piano");
  });

  it("keeps guitar and bass from a chart that has no audio", () => {
    const bytes = new TextEncoder().encode(CHART);
    const session = openImport([{ name: "notes.chart", data: bytes }]);
    expect(presentDifficulties(session, 0)).toEqual(["easy", "expert"]);
    expect(songForChoice(session, 0, "expert").notes.length).toBeGreaterThan(songForChoice(session, 0, "easy").notes.length);
    const parts = melodicPartsFromChart(CHART, 192, "expert");
    expect(parts.map((part) => part.label).sort()).toEqual(["Baixo", "Guitarra"]);
    expect(parts.find((part) => part.label === "Guitarra")!.notes[1].beat).toBeCloseTo(1);
    expect(session.melodic("easy", 0)).toEqual([]);
  });
});
