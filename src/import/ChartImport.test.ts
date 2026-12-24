import { describe, expect, it } from "vitest";
import { ChartImport } from "./ChartImport";
import { fixtureBytes, fixtureText } from "./testUtil";

describe("ChartImport", () => {
  it("loads a .chart, defaults to Expert, and switches difficulty", () => {
    const importer = new ChartImport();
    importer.load([
      { name: "notes.chart", data: new TextEncoder().encode(fixtureText("pro-tempo-triplet.chart")) },
    ]);
    expect(importer.error).toBe("");
    expect(importer.difficulty).toBe("expert");
    expect(importer.pill()).toContain("Triplet Tempo");
    const expert = importer.built();
    expect(expert && "built" in expert && expert.built.song.notes).toHaveLength(8);

    importer.setDifficulty("expert+");
    const plus = importer.built();
    expect(plus && "built" in plus && plus.built.song.notes.some((note) => note.lane === "kick" && note.tick === 384)).toBe(true);
  });

  it("picks the drum track on a General MIDI file and reports an unmapped note", () => {
    const importer = new ChartImport();
    importer.load([{ name: "gm-tempo-triplet.mid", data: fixtureBytes("gm-tempo-triplet.mid") }]);
    expect(importer.session?.kind).toBe("gm-midi");
    expect(importer.session?.tracks.some((track) => track.name === "Drums")).toBe(true);
    const built = importer.built();
    expect(built && "built" in built && built.built.unmapped.some((item) => item.note === 31)).toBe(true);
  });

  it("keeps a readable status when the file is not a chart", () => {
    const importer = new ChartImport();
    importer.load([{ name: "vazio.txt", data: new TextEncoder().encode("nada") }]);
    expect(importer.session).toBeNull();
    expect(importer.error.length).toBeGreaterThan(0);
    expect(importer.pill()).toBe("Chart com erro");
  });
});
