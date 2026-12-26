import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { Synth } from "../audio/Synth";
import { hitTrace } from "../debug/hitTrace";
import { HitJudge } from "../judge/HitJudge";
import { ScoreLoop } from "../score/ScoreLoop";
import type { Score } from "../types/score";
import { forEachMidiMessage, InputHub, sanitizeCallbackLagMs } from "./InputHub";

function makeChordScore(pieces: Score["notes"][number]["piece"][]): Score {
  return {
    version: 1,
    title: "Billie Jean (Multi-Message Test)",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "s0", name: "Groove", startBar: 0, barCount: 4, kind: "verse" }],
    notes: pieces.map((piece) => ({ bar: 1, t: 0, piece, vel: 100 })),
  };
}

function setupHarness(score: Score) {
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
  hub.setMinVelocity(4);

  const sendRawPacket = (bytes: number[], timeStamp?: number) => {
    (hub as unknown as { _onMidi: (ev: MIDIMessageEvent) => void })._onMidi({
      data: new Uint8Array(bytes),
      timeStamp: timeStamp ?? performance.now(),
    } as MIDIMessageEvent);
  };

  return {
    clock,
    loop,
    judge,
    hub,
    setTimeSec: (sec: number) => {
      fakeNowSec = sec;
    },
    sendRawPacket,
  };
}

describe("Multi-message MIDI packet parser, status telemetry, and callbackLagMs compensation", () => {
  afterEach(() => {
    hitTrace.stop();
    hitTrace.clear();
    vi.restoreAllMocks();
  });

  it("1. parses [0xF8, 0x99, 42, 60] (MIDI Clock + NoteOn in one packet), firing hihat_closed and recording 0xf8 telemetry", () => {
    const score = makeChordScore(["hihat_closed"]);
    const { judge, sendRawPacket } = setupHarness(score);

    let fakePerfMs = 10_000;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    sendRawPacket([0xf8, 0x99, 42, 60], fakePerfMs);

    expect(judge.perfect).toBe(1);
    const snap = hitTrace.getSnapshot();
    expect(snap.counters.otherMidiCount).toBe(1);
    expect(snap.counters.otherMidiByStatus).toEqual({ "0xf8": 1 });
    expect(snap.counters.multiMessagePackets).toBe(1);
    expect(snap.counters.maxPacketBytes).toBe(4);
    expect(hitTrace.formatSummaryText()).toContain("0xf8:1");
    expect(hitTrace.formatSummaryText()).toContain("pacotesMulti=1, maxBytes=4");
  });

  it("2. parses two simultaneous NoteOns [0x99, 38, 95, 0x99, 42, 70] in one packet, firing both snare and hihat_closed", () => {
    const score = makeChordScore(["snare", "hihat_closed"]);
    const { judge, loop, sendRawPacket } = setupHarness(score);

    let fakePerfMs = 12_000;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    sendRawPacket([0x99, 38, 95, 0x99, 42, 70], fakePerfMs);

    expect(judge.perfect).toBe(2);
    expect(loop.active.every((n) => n.hit)).toBe(true);
    const snap = hitTrace.getSnapshot();
    expect(snap.counters.totalInputs).toBe(2);
    expect(snap.counters.multiMessagePackets).toBe(1);
    expect(snap.counters.maxPacketBytes).toBe(6);
  });

  it("3. parses [0x89, 42, 0, 0x99, 42, 55] (NoteOff + NoteOn together), firing hihat_closed and counting noteOff", () => {
    const score = makeChordScore(["hihat_closed"]);
    const { judge, sendRawPacket } = setupHarness(score);

    let fakePerfMs = 14_000;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    sendRawPacket([0x89, 42, 0, 0x99, 42, 55], fakePerfMs);

    expect(judge.perfect).toBe(1);
    const snap = hitTrace.getSnapshot();
    expect(snap.counters.noteOffCount).toBe(1);
    expect(snap.counters.totalInputs).toBe(1);
    expect(snap.counters.multiMessagePackets).toBe(1);
    expect(snap.counters.maxPacketBytes).toBe(6);
  });

  it("supports Running Status, 2-byte channel messages, SysEx, and interleaved 0xF8 real-time bytes", () => {
    const decoded: Array<[number, number, number]> = [];
    // Running status NoteOn (0x99 38 90 + 42 70), interleaved 0xF8 inside NoteOn, SysEx with 0xFE inside, Program Change (2 bytes)
    const packet = new Uint8Array([
      0x99, 38, 90,
      42, 0xf8, 70,
      0xf0, 0x7e, 0xfe, 0x01, 0xf7,
      0xc9, 5,
    ]);
    const count = forEachMidiMessage(packet, (s, d1, d2) => decoded.push([s, d1, d2]));
    expect(count).toBe(6);
    expect(decoded).toEqual([
      [0x99, 38, 90],
      [0xf8, 0, 0],
      [0x99, 42, 70],
      [0xf0, 0, 0],
      [0xfe, 0, 0],
      [0xc9, 5, 0],
    ]);
  });

  it("4. compensates callbackLagMs (0 < lag <= 100ms) in HitJudge so the 2nd chord note is not penalized", () => {
    const score = makeChordScore(["snare", "hihat_closed"]);
    const { judge, setTimeSec, sendRawPacket } = setupHarness(score);

    // Both notes physically happened at beat 4 (audioSec = 2.000, event.timeStamp = 20_000ms).
    // 1st note arrives with 1ms lag -> delta ~ +1ms.
    // 2nd note runs 15ms later (audioSec = 2.015, performance.now() = 20_015) with same event.timeStamp = 20_000ms.
    // Compensating 15ms lag restores deltaMs back to ~0ms instead of +15ms!
    let fakePerfMs = 20_001;
    vi.spyOn(performance, "now").mockImplementation(() => fakePerfMs);

    hitTrace.clear();
    hitTrace.start();

    setTimeSec(2.001);
    sendRawPacket([0x99, 38, 100], 20_000);

    fakePerfMs = 20_015;
    setTimeSec(2.015);
    sendRawPacket([0x99, 42, 85], 20_000);

    expect(judge.perfect).toBe(2);
    const inputs = hitTrace.getEvents().filter((e) => e.type === "INPUT");
    expect(inputs).toHaveLength(2);
    expect(inputs[0].type === "INPUT" && inputs[0].deltaMs).toBe(0);
    expect(inputs[1].type === "INPUT" && inputs[1].deltaMs).toBe(0);
    expect(inputs[1].type === "INPUT" && inputs[1].callbackLagMs).toBe(15);

    // Sanity check bounds on sanitizeCallbackLagMs
    expect(sanitizeCallbackLagMs(-5)).toBe(0);
    expect(sanitizeCallbackLagMs(0)).toBe(0);
    expect(sanitizeCallbackLagMs(15)).toBe(15);
    expect(sanitizeCallbackLagMs(100)).toBe(100);
    expect(sanitizeCallbackLagMs(101)).toBe(0);
    expect(sanitizeCallbackLagMs(null)).toBe(0);
  });
});
