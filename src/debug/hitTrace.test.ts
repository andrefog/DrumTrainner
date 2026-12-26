import { describe, expect, it } from "vitest";
import { HitTraceRecorder } from "./hitTrace";

describe("HitTraceRecorder (ring buffer & NOTE_MISSED nearby inputs)", () => {
  it("is a no-op when stopped and enforces ring-buffer capacity while tracking dropped count", () => {
    const trace = new HitTraceRecorder(20);
    expect(trace.isRecording()).toBe(false);
    expect(
      trace.recordInput({
        wallMs: 100,
        source: "midi",
        rawStatus: 0x99,
        rawNote: 36,
        velocity: 100,
        channel: 9,
        mappedPiece: "kick",
        stageBlocked: null,
      }),
    ).toBeNull();
    expect(trace.getEvents()).toHaveLength(0);

    trace.start();
    for (let i = 0; i < 25; i++) {
      trace.recordInput({
        wallMs: 1000 + i * 50,
        source: "midi",
        rawStatus: 0x99,
        rawNote: 38,
        velocity: 90,
        channel: 9,
        mappedPiece: "snare",
        stageBlocked: null,
      });
    }

    const snap = trace.getSnapshot();
    expect(snap.eventCount).toBe(20);
    expect(snap.droppedCount).toBe(5);
    expect(snap.counters.totalInputs).toBe(25);
    const events = trace.getEvents();
    expect(events).toHaveLength(20);
    expect(events[0].seq).toBe(6);
    expect(events[19].seq).toBe(25);
  });

  it("attaches nearby raw MIDI inputs within ±200ms onto NOTE_MISSED events and formats a compact summary", () => {
    const trace = new HitTraceRecorder(50);
    trace.setContextProvider(() => ({
      songTitle: "Seven Nation Army",
      bpm: 124,
      mode: "play",
      outputLatencyMs: 0,
      crosstalkEnabled: true,
      minVelocity: 10,
      debounceMs: 25,
    }));
    trace.start();

    // Unrelated early hit (outside ±200ms)
    trace.recordInput({
      wallMs: 500,
      source: "midi",
      rawStatus: 0x99,
      rawNote: 36,
      velocity: 110,
      channel: 9,
      mappedPiece: "kick",
      stageBlocked: null,
    });

    // Simultaneous chord around t=1000ms: kick + floor tom passed, snare blocked by crosstalk
    trace.recordInput({
      wallMs: 1000,
      audioSec: 2.0,
      effectiveBeat: 4,
      source: "midi",
      rawStatus: 0x99,
      rawNote: 36,
      velocity: 118,
      channel: 9,
      mappedPiece: "kick",
      stageBlocked: null,
    });
    trace.annotateJudgment({
      piece: "kick",
      verdict: "perfect",
      deltaMs: 2,
      matchedNoteId: 10,
      expectedAtBeat: ["kick", "snare", "tom_floor"],
    });

    trace.recordInput({
      wallMs: 1008,
      audioSec: 2.008,
      effectiveBeat: 4.01,
      source: "midi",
      rawStatus: 0x99,
      rawNote: 38,
      velocity: 24,
      channel: 9,
      mappedPiece: "snare",
      stageBlocked: "crosstalk",
      filterDetail: { strongPiece: "kick", strongVel: 118, dtMs: 8, ratio: 0.2 },
    });

    // 165ms later, snare note expires as MISS (expected at wallMs=1000)
    const missed = trace.recordNoteMissed({
      wallMs: 1165,
      noteExpectedWallMs: 1000,
      audioSec: 2.165,
      effectiveBeat: 4.33,
      noteId: 11,
      piece: "snare",
      beat: 4,
      expectedChordPieces: ["kick", "snare", "tom_floor"],
    });

    expect(missed).not.toBeNull();
    expect(missed?.nearbyRawInputs).toHaveLength(2);
    expect(missed?.nearbyRawInputs[0].mappedPiece).toBe("kick");
    expect(missed?.nearbyRawInputs[1].mappedPiece).toBe("snare");
    expect(missed?.nearbyRawInputs[1].stageBlocked).toBe("crosstalk");
    expect(missed?.nearbyRawInputs[1].dtFromNoteMs).toBe(8);

    const summary = trace.formatSummaryText();
    expect(summary).toContain("Seven Nation Army");
    expect(summary).toContain("crosstalk=ON");
    expect(summary).toContain("BLOCKED:crosstalk");
    expect(summary).toContain("NOTE_MISSED piece=snare");
    expect(summary).toContain("[kick+snare+tom_floor]");
    expect(summary).toContain("n38(snare v24 +8ms BLOCKED:crosstalk)");

    const parsed = JSON.parse(trace.exportJson());
    expect(parsed.counters.blockedCrosstalk).toBe(1);
    expect(parsed.counters.notesMissed).toBe(1);
    expect(parsed.events).toHaveLength(4);
  });

  it("toggles enabled Trace Mode independently of recording and stops recording when disabled", () => {
    const trace = new HitTraceRecorder(20);
    expect(trace.isEnabled()).toBe(false);
    expect(trace.isRecording()).toBe(false);

    trace.setEnabled(true);
    expect(trace.isEnabled()).toBe(true);
    expect(trace.isRecording()).toBe(false);

    trace.start();
    expect(trace.isEnabled()).toBe(true);
    expect(trace.isRecording()).toBe(true);

    trace.stop();
    expect(trace.isEnabled()).toBe(true);
    expect(trace.isRecording()).toBe(false);

    trace.start();
    trace.setEnabled(false);
    expect(trace.isEnabled()).toBe(false);
    expect(trace.isRecording()).toBe(false);
  });
});
