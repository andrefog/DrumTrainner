import { describe, expect, it } from "vitest";
import { barFingerprint, barsFromScore, layoutSheet, sectionCaptions, type SourceBar } from "./compact";

function hit(piece: string, t = 0, section: string | null = null): SourceBar {
  return { notes: [{ piece, t }], section };
}

function groove(section: string | null = null): SourceBar {
  return {
    notes: [
      { piece: "kick", t: 0 },
      { piece: "snare", t: 1 },
      { piece: "hihat_closed", t: 0 },
      { piece: "hihat_closed", t: 0.5 },
    ],
    section,
  };
}

describe("bar fingerprints", () => {
  it("ignores note order and sub-tick drift", () => {
    const a = barFingerprint([
      { piece: "snare", t: 1 },
      { piece: "kick", t: 0 },
    ]);
    const b = barFingerprint([
      { piece: "kick", t: 0.0004 },
      { piece: "snare", t: 1.0004 },
    ]);
    expect(a).toBe(b);
  });
});

describe("compact notation", () => {
  it("turns two identical bars into a simile mark", () => {
    const layout = layoutSheet([groove(), groove()], "compact");
    expect(layout.measures.map((measure) => measure.kind)).toEqual(["written", "simile"]);
    expect(layout.barToMeasure).toEqual([0, 1]);
    expect(layout.measures[1].repeatText).toBeNull();
  });

  it("uses simile marks for a short identical run", () => {
    const layout = layoutSheet([groove(), groove(), groove(), groove()], "compact");
    expect(layout.measures.map((measure) => measure.kind)).toEqual(["written", "simile", "simile", "simile"]);
  });

  it("collapses eight identical bars to repeat 8X", () => {
    const bars = Array.from({ length: 8 }, () => groove("Verso"));
    const layout = layoutSheet(bars, "compact");
    expect(layout.measures).toHaveLength(1);
    expect(layout.measures[0]).toMatchObject({
      kind: "written",
      repeatStart: true,
      repeatEnd: true,
      repeatText: "repeat 8X",
      section: "Verso",
    });
    expect(layout.barToMeasure).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("brackets a two-bar phrase that repeats", () => {
    const phrase = [hit("kick", 0, "Verso"), hit("snare", 0, "Verso")];
    const layout = layoutSheet([...phrase, ...phrase, ...phrase, ...phrase], "compact");
    expect(layout.measures).toHaveLength(2);
    expect(layout.measures[0].repeatStart).toBe(true);
    expect(layout.measures[1].repeatEnd).toBe(true);
    expect(layout.measures[1].repeatText).toBe("repeat 4X");
    expect(layout.barToMeasure).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
  });

  it("marks identical bars inside a repeated phrase with similes", () => {
    const a = hit("kick");
    const b = hit("snare");
    const layout = layoutSheet([a, a, b, a, a, b], "compact");
    expect(layout.measures.map((measure) => measure.kind)).toEqual(["written", "simile", "written"]);
    expect(layout.measures[0].repeatStart).toBe(true);
    expect(layout.measures[2].repeatText).toBe("repeat 2X");
    expect(layout.barToMeasure).toEqual([0, 1, 2, 0, 1, 2]);
  });

  it("writes every bar in the expanded form", () => {
    const bars = Array.from({ length: 8 }, () => groove());
    const layout = layoutSheet(bars, "expanded");
    expect(layout.measures).toHaveLength(8);
    expect(layout.measures.every((measure) => measure.kind === "written" && measure.repeatText == null)).toBe(true);
    expect(layout.barToMeasure).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps a unique bar written out", () => {
    const layout = layoutSheet([hit("kick"), hit("snare"), hit("crash")], "compact");
    expect(layout.measures.map((measure) => measure.kind)).toEqual(["written", "written", "written"]);
    expect(layout.measures.every((measure) => !measure.repeatStart)).toBe(true);
  });
});

describe("section captions", () => {
  it("prints a label only when the section changes", () => {
    const layout = layoutSheet(
      [groove("Verso"), groove("Verso"), hit("crash", 0, "Virada")],
      "compact",
    );
    expect(sectionCaptions(layout.measures)).toEqual(["Verso", null, "Virada"]);
  });
});

describe("barsFromScore", () => {
  it("groups notes under their section", () => {
    const bars = barsFromScore({
      notes: [
        { bar: 0, t: 0, piece: "kick" },
        { bar: 1, t: 2, piece: "snare" },
      ],
      sections: [
        { name: "Verso", startBar: 0, barCount: 1 },
        { name: "Refrão", startBar: 1, barCount: 1 },
      ],
    });
    expect(bars).toHaveLength(2);
    expect(bars[0].section).toBe("Verso");
    expect(bars[0].notes).toEqual([{ piece: "kick", t: 0 }]);
    expect(bars[1].section).toBe("Refrão");
    expect(bars[1].notes[0].piece).toBe("snare");
  });
});
