import { describe, expect, it } from "vitest";
import { DEFAULT_TRACE_CAPACITY, HitTraceRecorder, MISSED_NEARBY_WINDOW_MS } from "./hitTrace";

describe("HitTraceRecorder (ring buffer & NOTE_MISSED nearby inputs)", () => {
  it("uses 2500 default capacity, ±250ms nearby window, and recordOnlyWhilePlaying=true by default", () => {
    const trace = new HitTraceRecorder();
    expect(DEFAULT_TRACE_CAPACITY).toBe(2500);
    expect(MISSED_NEARBY_WINDOW_MS).toBe(250);
    expect(trace.getSnapshot().capacity).toBe(2500);
    expect(trace.isRecordOnlyWhilePlaying()).toBe(true);
  });

  it("ignores not_playing hits when recordOnlyWhilePlaying is ON so post-song taps never overwrite the run", () => {
    const trace = new HitTraceRecorder(20);
    trace.start();

    // Real song hit while playing
    const played = trace.recordInput({
      wallMs: 1000,
      source: "midi",
      rawStatus: 0x99,
      rawNote: 42,
      velocity: 60,
      channel: 9,
      mappedPiece: "hihat_closed",
      stageBlocked: null,
      isPlaying: true,
    });
    expect(played).not.toBeNull();

    // 30 idle hits after stopping the song -> must be skipped, NOT overwrite the buffer
    for (let i = 0; i < 30; i++) {
      const skipped = trace.recordInput({
        wallMs: 2000 + i * 50,
        source: "midi",
        rawStatus: 0x99,
        rawNote: 42,
        velocity: 80,
        channel: 9,
        mappedPiece: "hihat_closed",
        stageBlocked: null,
        isPlaying: false,
      });
      expect(skipped).toBeNull();
      trace.annotateJudgment({
        piece: "hihat_closed",
        verdict: "no_match",
        rejectReason: "not_playing",
        isPlaying: false,
      });
    }

    const snap = trace.getSnapshot();
    expect(snap.eventCount).toBe(1);
    expect(snap.droppedCount).toBe(0);
    expect(snap.counters.skippedNotPlaying).toBe(30);

    // Turning off recordOnlyWhilePlaying allows idle hits to be recorded
    trace.setRecordOnlyWhilePlaying(false);
    const idleHit = trace.recordInput({
      wallMs: 4000,
      source: "midi",
      rawStatus: 0x99,
      rawNote: 38,
      velocity: 90,
      channel: 9,
      mappedPiece: "snare",
      stageBlocked: null,
      isPlaying: false,
    });
    expect(idleHit).not.toBeNull();
    expect(trace.getSnapshot().eventCount).toBe(2);
  });

  it("computes per-piece stats (byPiece) with median/mean deltaMs, callbackLagMs, and non-NoteOn counters", () => {
    const trace = new HitTraceRecorder(100);
    trace.setContextProvider(() => ({
      songTitle: "Billie Jean",
      bpm: 117,
      mode: "play",
      outputLatencyMs: 269,
      crosstalkEnabled: true,
      minVelocity: 4,
      debounceMs: 25,
      isPlaying: true,
    }));
    trace.start();

    // Non-NoteOn traffic (hi-hat CC4 pedal & NoteOff & Active Sensing)
    trace.recordNonNoteOnMidi("cc4", true);
    trace.recordNonNoteOnMidi("cc4", true);
    trace.recordNonNoteOnMidi("noteOff", true);
    trace.recordNonNoteOnMidi("other", true);

    // 3 hihat_closed hits with deltas [-10, +20, +50] -> median=+20, mean=+20
    const deltas = [-10, 20, 50];
    deltas.forEach((d, idx) => {
      trace.recordInput({
        wallMs: 1000 + idx * 250,
        midiEventTimeStamp: 1000 + idx * 250 - (idx === 2 ? 48 : 2),
        callbackLagMs: idx === 2 ? 48 : 2,
        source: "midi",
        rawStatus: 0x99,
        rawNote: 42,
        velocity: 40,
        channel: 9,
        mappedPiece: "hihat_closed",
        stageBlocked: null,
      });
      trace.annotateJudgment({
        piece: "hihat_closed",
        verdict: idx === 2 ? "good" : "perfect",
        deltaMs: d,
        matchedNoteId: idx + 1,
        expectedAtBeat: ["hihat_closed"],
      });
    });

    // 1 hihat_closed blocked by minVelocity within ±250ms of a missed note (230ms away)
    trace.recordInput({
      wallMs: 2230,
      midiEventTimeStamp: 2228,
      callbackLagMs: 2,
      source: "midi",
      rawStatus: 0x99,
      rawNote: 42,
      velocity: 3,
      channel: 9,
      mappedPiece: "hihat_closed",
      stageBlocked: "minVelocity",
      filterDetail: { minVelocity: 4 },
    });
    const missed = trace.recordNoteMissed({
      wallMs: 2260,
      noteExpectedWallMs: 2000,
      noteId: 99,
      piece: "hihat_closed",
      beat: 8,
      expectedChordPieces: ["hihat_closed", "kick"],
    });
    expect(missed?.nearbyRawInputs).toHaveLength(1);
    expect(missed?.nearbyRawInputs[0].dtFromNoteMs).toBe(230);
    expect(missed?.nearbyRawInputs[0].stageBlocked).toBe("minVelocity");

    const parsed = JSON.parse(trace.exportJson());
    expect(parsed.version).toBe(2);
    expect(parsed.counters.cc4Count).toBe(2);
    expect(parsed.counters.noteOffCount).toBe(1);
    expect(parsed.counters.otherMidiCount).toBe(1);
    expect(parsed.byPiece.hihat_closed).toMatchObject({
      inputs: 4,
      blockedMinVelocity: 1,
      perfect: 2,
      good: 1,
      notesMissed: 1,
      medianDeltaMs: 20,
      meanDeltaMs: 20,
    });

    const summary = trace.formatSummaryText();
    expect(summary).toContain("cc4(pedal)=2");
    expect(summary).toContain("CallbackLag");
    expect(summary).toContain("Por peça (byPiece)");
    expect(summary).toContain("hihat_closed:");
    expect(summary).toContain("Δmed=+20ms Δmean=+20ms");
    expect(summary).toContain("±250ms");
    expect(summary).toContain("BLOCKED:minVelocity");
  });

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
