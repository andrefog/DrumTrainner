import { describe, expect, it } from "vitest";
import { barFingerprint, barsFromScore, layoutSheet, playheadPlace, sectionCaptions, type SourceBar } from "./compact";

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
  it("collapses two identical bars into repeat barlines with 2x and no simile marks", () => {
    const layout = layoutSheet([groove(), groove()], "compact");
    expect(layout.measures).toHaveLength(1);
    expect(layout.measures[0]).toMatchObject({
      kind: "written",
      repeatStart: true,
      repeatEnd: true,
      repeatCount: 2,
      repeatText: "2x",
    });
    expect(layout.barToMeasure).toEqual([0, 0]);
  });

  it("collapses four identical bars into a single 4x repeat without % marks", () => {
    const layout = layoutSheet([groove(), groove(), groove(), groove()], "compact");
    expect(layout.measures).toHaveLength(1);
    expect(layout.measures[0]).toMatchObject({
      kind: "written",
      repeatStart: true,
      repeatEnd: true,
      repeatCount: 4,
      repeatText: "4x",
    });
    expect(layout.barToMeasure).toEqual([0, 0, 0, 0]);
  });

  it("collapses eight identical bars to 8x", () => {
    const bars = Array.from({ length: 8 }, () => groove("Verso"));
    const layout = layoutSheet(bars, "compact");
    expect(layout.measures).toHaveLength(1);
    expect(layout.measures[0]).toMatchObject({
      kind: "written",
      repeatStart: true,
      repeatEnd: true,
      repeatCount: 8,
      repeatText: "8x",
      section: "Verso",
    });
    expect(layout.barToMeasure).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("encloses a repeated two-bar phrase with repeat barlines and loops playhead back each pass", () => {
    const phrase = [hit("kick", 0, "Verso"), hit("snare", 0, "Verso")];
    const layout = layoutSheet([...phrase, ...phrase, ...phrase, ...phrase], "compact");
    expect(layout.measures).toHaveLength(2);
    expect(layout.measures[0]).toMatchObject({
      kind: "written",
      repeatStart: true,
      repeatEnd: false,
      repeatCount: null,
      repeatText: null,
    });
    expect(layout.measures[1]).toMatchObject({
      kind: "written",
      repeatStart: false,
      repeatEnd: true,
      repeatCount: 4,
      repeatText: "4x",
    });
    expect(layout.barToMeasure).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
  });

  it("writes every bar inside a repeated phrase without % simile marks", () => {
    const a = hit("kick");
    const b = hit("snare");
    const layout = layoutSheet([a, a, b, a, a, b], "compact");
    expect(layout.measures.map((measure) => measure.kind)).toEqual(["written", "written", "written"]);
    expect(layout.measures[0].repeatStart).toBe(true);
    expect(layout.measures[2].repeatEnd).toBe(true);
    expect(layout.measures[2].repeatText).toBe("2x");
    expect(layout.barToMeasure).toEqual([0, 1, 2, 0, 1, 2]);
  });

  it("does not collapse repeats across a section change", () => {
    const layout = layoutSheet(
      [groove("Intro"), groove("Intro"), groove("Verso"), groove("Verso")],
      "compact",
    );
    expect(layout.measures).toHaveLength(2);
    expect(layout.measures[0]).toMatchObject({ section: "Intro", repeatStart: true, repeatEnd: true, repeatText: "2x" });
    expect(layout.measures[1]).toMatchObject({ section: "Verso", repeatStart: true, repeatEnd: true, repeatText: "2x" });
    expect(layout.barToMeasure).toEqual([0, 0, 1, 1]);
  });

  it("writes every bar in the expanded form unchanged", () => {
    const bars = Array.from({ length: 8 }, () => groove());
    const layout = layoutSheet(bars, "expanded");
    expect(layout.measures).toHaveLength(8);
    expect(layout.measures.every((measure) => measure.kind === "written" && !measure.repeatStart && !measure.repeatEnd && measure.repeatText == null)).toBe(true);
    expect(layout.barToMeasure).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps unique bars written out without repeat barlines", () => {
    const layout = layoutSheet([hit("kick"), hit("snare"), hit("crash")], "compact");
    expect(layout.measures.map((measure) => measure.kind)).toEqual(["written", "written", "written"]);
    expect(layout.measures.every((measure) => !measure.repeatStart && !measure.repeatEnd)).toBe(true);
  });

  it("collapses Seven Nation Army's later repeated phrase", () => {
    const rest = hit("crash");
    rest.notes = [];
    const riff = groove("Riff");
    const verse = hit("snare", 1, "Verso");
    const pairA = hit("ride", 0, "Refrão");
    const pairB = hit("kick", 0, "Refrão");
    const fill = hit("crash", 0, "Virada");
    const bars = [
      rest, rest,
      riff, riff, riff, riff,
      verse, verse, verse,
      pairA, pairA, pairB, pairA,
      pairA, pairA, pairB, pairA,
      fill,
    ];
    const layout = layoutSheet(bars, "compact");
    expect(layout.measures.map((measure) => measure.repeatText)).toEqual([
      "2x",
      "4x",
      "3x",
      null,
      null,
      null,
      "2x",
      null,
    ]);
    expect(layout.barToMeasure.slice(9, 17)).toEqual([3, 4, 5, 6, 3, 4, 5, 6]);
    expect(playheadPlace(layout, 13)).toEqual({ measure: 3, pass: 2, times: 2 });
    expect(layoutSheet(bars, "expanded").measures).toHaveLength(bars.length);
  });
});

describe("playhead mapping", () => {
  it("loops the compact cursor back and reports the current pass", () => {
    const layout = layoutSheet(Array.from({ length: 6 }, () => groove()), "compact");
    expect(playheadPlace(layout, 0)).toEqual({ measure: 0, pass: 1, times: 6 });
    expect(playheadPlace(layout, 1)).toEqual({ measure: 0, pass: 2, times: 6 });
    expect(playheadPlace(layout, 5)).toEqual({ measure: 0, pass: 6, times: 6 });
  });

  it("walks a repeated phrase and returns to its first measure", () => {
    const phrase = [hit("kick"), hit("snare")];
    const layout = layoutSheet([...phrase, ...phrase], "compact");
    expect(playheadPlace(layout, 0)).toEqual({ measure: 0, pass: 1, times: 2 });
    expect(playheadPlace(layout, 1)).toEqual({ measure: 1, pass: 1, times: 2 });
    expect(playheadPlace(layout, 2)).toEqual({ measure: 0, pass: 2, times: 2 });
    expect(playheadPlace(layout, 3)).toEqual({ measure: 1, pass: 2, times: 2 });
  });

  it("keeps expanded playback on the written bar", () => {
    const layout = layoutSheet([groove(), groove(), groove()], "expanded");
    expect(playheadPlace(layout, 2)).toEqual({ measure: 2, pass: 1, times: 1 });
  });
});

describe("section captions", () => {
  it("prints a label only when the section changes", () => {
    const layout = layoutSheet(
      [groove("Verso"), groove("Verso"), hit("crash", 0, "Virada")],
      "compact",
    );
    expect(sectionCaptions(layout.measures)).toEqual(["Verso", "Virada"]);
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
