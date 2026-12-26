import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { Synth } from "../audio/Synth";
import { hitTrace } from "../debug/hitTrace";
import { CrosstalkFilter } from "../input/crosstalk";
import { InputHub } from "../input/InputHub";
import { ScoreLoop } from "../score/ScoreLoop";
import type { Score } from "../types/score";
import { HitJudge } from "./HitJudge";

function makeChordScore(pieces: Score["notes"][number]["piece"][]): Score {
  return {
    version: 1,
    title: "Seven Nation Army (Chorus Trio)",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "s0", name: "Chorus", startBar: 0, barCount: 4, kind: "chorus" }],
    notes: pieces.map((piece) => ({ bar: 1, t: 0, piece, vel: 110 })),
  };
}

function setupLiveHarness(score: Score) {
  let fakeNowSec = 2.0; // beat 4 at 120 BPM (0.5s/beat)
  const clock = new AudioClock();
  clock.setBpm(120);
  clock.playing = true;
  clock.paused = false;
  vi.spyOn(clock, "now").mockImplementation(() => fakeNowSec);
  vi.spyOn(clock, "effectiveNow").mockImplementation(() => fakeNowSec);
  vi.spyOn(clock, "currentBeat").mockImplementation(() => fakeNowSec * 2);
  vi.spyOn(clock, "effectiveBeat").mockImplementation(() => fakeNowSec * 2);
  vi.spyOn(clock, "timeForBeat").mockImplementation((beat) => beat * 0.5);
  vi.spyOn(clock, "beatDuration").mockImplementation(() => 0.5);

  const synth = new Synth(clock);
  vi.spyOn(synth, "hit").mockImplementation(() => {});
  vi.spyOn(synth, "padHit").mockImplementation(() => {});

  const loop = new ScoreLoop(clock, synth);
  loop.load(score, true);
  loop.ensureFuture(4);

  const judge = new HitJudge(clock, synth, loop);
  judge.difficulty = "baqueta";
  const hub = new InputHub(clock, judge);
  hub.setDebounceMs(25);
  hub.setMinVelocity(10);
  hub.setCrosstalkFilter(true);

  const setTimeSec = (sec: number) => {
    fakeNowSec = sec;
  };
  const sendMidi = (note: number, velocity: number, status = 0x99, timeStamp?: number) => {
    (hub as unknown as { _onMidi: (ev: MIDIMessageEvent) => void })._onMidi({
      data: new Uint8Array([status, note, velocity]),
      timeStamp: timeStamp ?? performance.now(),
    } as MIDIMessageEvent);
  };

  return { clock, loop, judge, hub, setTimeSec, sendMidi };
}

describe("Simultaneous chords (doubles/trios), CrosstalkFilter protection, and HitTrace", () => {
  afterEach(() => {
    hitTrace.stop();
    hitTrace.clear();
    vi.restoreAllMocks();
  });

  it("scores all 2 and 3 simultaneous notes on the same beat cleanly in HitJudge (baqueta & estepario)", () => {
    const score = makeChordScore(["kick", "snare", "tom_floor"]);
    const { judge, loop } = setupLiveHarness(score);

    judge.registerInput("kick", 115, "midi");
    judge.registerInput("tom_floor", 112, "midi");
    judge.registerInput("snare", 95, "midi");

    expect(judge.perfect).toBe(3);
    expect(judge.miss).toBe(0);
    expect(loop.active.every((n) => n.hit)).toBe(true);
  });

  it("protects a soft 3rd chord note from CrosstalkFilter when the chart expects it, while still blocking unexpected crosstalk", () => {
    // Seven Nation Army-style trio at beat 4: kick + tom_floor + snare
    const score = makeChordScore(["kick", "tom_floor", "snare"]);
    const { judge, hub, sendMidi } = setupLiveHarness(score);

    let fakePerfMs = 5000;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    // 1. Strong kick (36) + strong floor tom (43) arrive at t=0ms and t=4ms
    sendMidi(36, 118);
    fakePerfMs += 4;
    sendMidi(43, 110);
    // 2. Softer snare (38, vel=24 <= weakMaxVel 28, ratio=0.20 <= 0.35) arrives at t=8ms
    //    Normally CrosstalkFilter would drop it, BUT snare IS expected on beat 4 -> MUST PASS!
    fakePerfMs += 4;
    sendMidi(38, 24);

    // 3. Unexpected weak crash (49, vel=20) arrives at t=12ms (NOT in chart chord) -> MUST BE BLOCKED!
    fakePerfMs += 4;
    sendMidi(49, 20);

    expect(judge.perfect).toBe(3);
    expect(judge.miss).toBe(0);

    const events = hitTrace.getEvents();
    const snareEv = events.find((e) => e.type === "INPUT" && e.mappedPiece === "snare");
    const crashEv = events.find((e) => e.type === "INPUT" && e.mappedPiece === "crash");

    expect(snareEv?.type).toBe("INPUT");
    if (snareEv?.type === "INPUT") {
      expect(snareEv.stageBlocked).toBeNull();
      expect(snareEv.crosstalkBypassed).toBe(true);
      expect(snareEv.verdict).toBe("perfect");
      expect(snareEv.expectedAtBeat).toEqual(expect.arrayContaining(["kick", "tom_floor", "snare"]));
    }

    expect(crashEv?.type).toBe("INPUT");
    if (crashEv?.type === "INPUT") {
      expect(crashEv.stageBlocked).toBe("crosstalk");
      expect(crashEv.filterDetail?.strongPiece).toBe("kick");
      expect(crashEv.filterDetail?.strongVel).toBe(118);
      expect(crashEv.filterDetail?.dtMs).toBe(12);
    }

    // With crosstalk filter disabled via toggle, weak crash is NOT blocked by crosstalk.
    hub.setCrosstalkFilter(false);
    fakePerfMs += 30;
    sendMidi(49, 20);
    const afterOff = hitTrace.getEvents()[hitTrace.getEvents().length - 1];
    expect(afterOff.type).toBe("INPUT");
    if (afterOff.type === "INPUT") {
      expect(afterOff.stageBlocked).toBeNull();
    }
  });

  it("CrosstalkFilter.evaluateDetailed exposes strongPiece, strongVel, dtMs, and ratio accurately", () => {
    const filter = new CrosstalkFilter();
    expect(filter.evaluateDetailed("kick", 120, 1000).reason).toBeNull();
    const res = filter.evaluateDetailed("snare", 24, 1010);
    expect(res.reason).toBe("crosstalk");
    expect(res.detail).toMatchObject({
      crosstalkReason: "crosstalk",
      strongPiece: "kick",
      strongVel: 120,
      dtMs: 10,
      ratio: 0.2,
    });

    // When expected-note predicate returns true, crosstalk is bypassed cleanly
    const bypassed = filter.evaluateDetailed("snare", 24, 1012, (p) => p === "snare");
    expect(bypassed.reason).toBeNull();
    expect(bypassed.bypassedForExpectedNote).toBe(true);
  });

  it("logs NOTE_MISSED with nearby raw inputs (±200ms) when the 3rd note of a trio expires unhit", () => {
    const score = makeChordScore(["kick", "tom_floor", "snare"]);
    const { judge, setTimeSec, sendMidi } = setupLiveHarness(score);

    let fakePerfMs = 10_000;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    // Only kick & tom_floor arrive; snare pad never sends MIDI (or sends below minVelocity)
    sendMidi(36, 115);
    fakePerfMs += 5;
    sendMidi(43, 110);
    fakePerfMs += 5;
    sendMidi(38, 6); // dropped by minVelocity < 10

    // Advance clock past poorMs (> 160ms) so snare expires as MISS
    fakePerfMs += 170;
    setTimeSec(2.18);
    judge.scanMisses();

    expect(judge.perfect).toBe(2);
    expect(judge.miss).toBe(1);

    const missedEvents = hitTrace.getEvents().filter((e) => e.type === "NOTE_MISSED");
    expect(missedEvents).toHaveLength(1);
    const miss = missedEvents[0];
    expect(miss.piece).toBe("snare");
    expect(miss.expectedChordPieces).toEqual(expect.arrayContaining(["kick", "tom_floor", "snare"]));
    expect(miss.nearbyRawInputs.some((r) => r.rawNote === 38 && r.stageBlocked === "minVelocity")).toBe(true);
  });

  it("records midiEventTimeStamp, callbackLagMs, and non-NoteOn CC4/other MIDI counters in InputHub", () => {
    const score = makeChordScore(["hihat_closed"]);
    const { hub, sendMidi } = setupLiveHarness(score);

    let fakePerfMs = 20_000;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    // Hi-hat pedal CC4 message (0xB9, controller=4, value=64)
    sendMidi(4, 64, 0xb9, fakePerfMs - 1);
    // NoteOff (0x89)
    sendMidi(42, 0, 0x89, fakePerfMs - 1);
    // 1-byte Active Sensing (0xFE)
    (hub as unknown as { _onMidi: (ev: MIDIMessageEvent) => void })._onMidi({
      data: new Uint8Array([0xfe]),
      timeStamp: fakePerfMs,
    } as MIDIMessageEvent);
    // Real hi-hat hit delayed 45ms in browser callback queue
    sendMidi(42, 70, 0x99, fakePerfMs - 45);

    const snap = hitTrace.getSnapshot();
    expect(snap.counters.cc4Count).toBe(1);
    expect(snap.counters.noteOffCount).toBe(1);
    expect(snap.counters.otherMidiCount).toBe(1);

    const inputEv = hitTrace.getEvents().find((e) => e.type === "INPUT");
    expect(inputEv?.type).toBe("INPUT");
    if (inputEv?.type === "INPUT") {
      expect(inputEv.midiEventTimeStamp).toBe(19_955);
      expect(inputEv.callbackLagMs).toBe(45);
    }
  });
});
