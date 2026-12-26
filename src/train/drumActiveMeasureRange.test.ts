import { describe, expect, it } from "vitest";
import {
  buildMeasureMap,
  drumActiveMeasureRange,
  formatTrainButtonMeta,
} from "./drumActiveMeasureRange";
import type { Note, Score } from "../types/score";

function makeScore(notes: Note[], timeSignature: [number, number] = [4, 4]): Score {
  return {
    version: 1,
    title: "Test Song",
    bpm: 120,
    timeSignature,
    audio: { drums: null, backing: null },
    sections: [
      { id: "intro", name: "Intro", startBar: 0, barCount: 8, kind: "other" },
      { id: "body", name: "Corpo", startBar: 8, barCount: 32, kind: "groove" },
      { id: "outro", name: "Outro", startBar: 40, barCount: 8, kind: "other" },
    ],
    notes,
  };
}

describe("drumActiveMeasureRange", () => {
  it("crops drumless intro (bars 1–8) and drumless outro (bars 41+) to exact drum-active measure span", () => {
    // 0-based bars 8..39 correspond to 1-based measures 9..40.
    const score = makeScore([
      { bar: 8, t: 0, piece: "crash", vel: 115 },
      { bar: 8, t: 0, piece: "kick", vel: 110 },
      { bar: 20, t: 1, piece: "snare", vel: 120 },
      { bar: 39, t: 3.5, piece: "tom_floor", vel: 108 },
    ]);

    const range = drumActiveMeasureRange({
      notes: score.notes,
      timeSignature: score.timeSignature,
    });

    expect(range).toEqual({
      firstDrumMeasure: 8,
      lastDrumMeasure: 39,
      startBeat: 32,
      endBeat: 160,
      measureCount: 32,
    });

    const meta = formatTrainButtonMeta({ selection: null, drumActiveRange: range });
    expect(meta.disabled).toBe(false);
    expect(meta.tooltip).toBe("Treinar música (c. 9–40, só bateria)");
  });

  it("aligns to the downbeat of the measure containing a pickup/anacrusis note", () => {
    // First drum hit is a snare pickup on beat 3.5 of 0-based bar 3 (measure 4).
    const score = makeScore([
      { bar: 3, t: 3.5, piece: "snare", vel: 105 },
      { bar: 4, t: 0, piece: "kick", vel: 115 },
      { bar: 7, t: 2, piece: "snare", vel: 112 },
    ]);

    const range = drumActiveMeasureRange({
      notes: score.notes,
      timeSignature: score.timeSignature,
    });

    expect(range).toEqual({
      firstDrumMeasure: 3,
      lastDrumMeasure: 7,
      startBeat: 12, // Start of bar 3 (preserving the pickup at beat 15.5 inside bar 3)
      endBeat: 32,
      measureCount: 5,
    });
  });

  it("handles time signature changes (4/4 -> 3/4 and 6/8) without assuming fixed 4/4", () => {
    // 480 PPQ:
    // Measures 0..1 are 4/4 (beats 0..4, 4..8)
    // From tick 3840 (beat 8), switches to 3/4 (3 quarters/bar):
    //   Measure 2: [8, 11)
    //   Measure 3: [11, 14)
    // From tick 6720 (beat 14), switches to 6/8 (3 quarters/bar):
    //   Measure 4: [14, 17)
    //   Measure 5: [17, 20)
    const resolution = 480;
    const timeSignatures = [
      { tick: 0, numerator: 4, denominator: 4 },
      { tick: 8 * resolution, numerator: 3, denominator: 4 },
      { tick: 14 * resolution, numerator: 6, denominator: 8 },
    ];

    const notes = [
      // Pickup inside measure 2 (3/4, [8, 11)) at beat 10.5
      { tick: 10.5 * resolution, lane: "snare" },
      // Hit inside measure 5 (6/8, [17, 20)) at beat 18.5
      { tick: 18.5 * resolution, lane: "kick" },
    ];

    const range = drumActiveMeasureRange({
      notes,
      timeSignatures,
      resolution,
    });

    expect(range).toEqual({
      firstDrumMeasure: 2,
      lastDrumMeasure: 5,
      startBeat: 8,
      endBeat: 20,
      measureCount: 4,
    });

    // Also verifies passing an explicit pre-built measureMap produces the exact same result.
    const map = buildMeasureMap(20, timeSignatures, resolution);
    expect(
      drumActiveMeasureRange({
        notes: [
          { beat: 10.5, piece: "snare" },
          { beat: 18.5, piece: "kick" },
        ],
        measureMap: map,
      }),
    ).toEqual(range);
  });

  it("returns null when the chart has zero drum notes and disables Treinar with PT-BR tooltip", () => {
    const emptyScore = makeScore([]);
    const range = drumActiveMeasureRange({
      notes: emptyScore.notes,
      timeSignature: emptyScore.timeSignature,
    });

    expect(range).toBeNull();
    expect(formatTrainButtonMeta({ selection: null, drumActiveRange: range })).toEqual({
      disabled: true,
      tooltip: "Esta música não possui notas de bateria",
      rangeLabel: null,
    });
  });

  it("does not change the detected active range when individual pieces are muted in the bottom dock", () => {
    // Only hi-hat plays in bar 2 and only crash plays in bar 15.
    // Muting hi-hat or crash in the bottom piece dock (enabledPieces) must NEVER shrink the chart's range.
    const fullChartNotes: Note[] = [
      { bar: 2, t: 0, piece: "hihat_closed", vel: 90 },
      { bar: 6, t: 0, piece: "kick", vel: 115 },
      { bar: 6, t: 1, piece: "snare", vel: 118 },
      { bar: 15, t: 0, piece: "crash", vel: 120 },
    ];
    const enabledPiecesOnlyKickSnare = new Set(["kick", "snare"]);
    expect(enabledPiecesOnlyKickSnare.has("hihat_closed")).toBe(false);
    expect(enabledPiecesOnlyKickSnare.has("crash")).toBe(false);

    // Caller passes the full chart notes, independent of enabledPieces.
    const range = drumActiveMeasureRange({
      notes: fullChartNotes,
      timeSignature: [4, 4],
    });

    expect(range).toEqual({
      firstDrumMeasure: 2,
      lastDrumMeasure: 15,
      startBeat: 8,
      endBeat: 64,
      measureCount: 14,
    });

    // Manual selection takes precedence in button tooltip over full-song range.
    const selectedMeta = formatTrainButtonMeta({
      selection: { start: 5, end: 7 },
      drumActiveRange: range,
    });
    expect(selectedMeta).toEqual({
      disabled: false,
      tooltip: "Treinar trecho (c. 6–8)",
      rangeLabel: "c. 6–8",
    });
  });
});
