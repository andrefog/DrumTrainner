import { describe, expect, it } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { planStemStart } from "../audio/stemSync";
import type { Synth } from "../audio/Synth";
import { GameEngine } from "../engine/GameEngine";
import { ScoreLoop } from "../score/ScoreLoop";
import type { Score } from "../types/score";
import {
  beatForSheetBar,
  beatInMeasureFromX,
  decideSheetClickAction,
  loopSpanForBars,
  shouldDisableLoopOnSeek,
} from "./sheetSeek";

function makeMultiBarScore(barCount: number): Score {
  return {
    version: 1,
    title: "Sheet Seek Test",
    bpm: 120,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "main", name: "Main", startBar: 0, barCount, kind: "groove" }],
    notes: Array.from({ length: barCount }, (_, bar) => ({
      bar,
      t: 0,
      piece: "kick" as const,
      vel: 100,
    })),
  };
}

describe("sheetSeek helpers", () => {
  it("computes exact downbeat beat index for a 0-based bar", () => {
    expect(beatForSheetBar(0, 4)).toBe(0);
    expect(beatForSheetBar(5, 4)).toBe(20);
    expect(beatForSheetBar(3, 3)).toBe(9);
    expect(beatForSheetBar(-2, 4)).toBe(0);
  });

  it("computes accurate loop bounds from tempo maps and chart offset", () => {
    const clock = new AudioClock();
    clock.setTransport({
      tempos: [
        { beat: 0, bpm: 120 }, // 0.5s/beat -> bar 0 = [0, 2s], bar 1 = [2, 4s]
        { beat: 8, bpm: 60 },  // 1.0s/beat -> bar 2 = [4, 8s]
      ],
      offsetSec: 0.5,
    });
    const span = loopSpanForBars(2, 1, 4, (beat) => clock.audioTimeForBeat(beat), 120);
    expect(span).toEqual({ aSec: 2.5, bSec: 8.5 });
  });

  it("disables an active loop only when seeking outside its span", () => {
    const active = { aSec: 4, bSec: 8, enabled: true };
    expect(shouldDisableLoopOnSeek(active, 4)).toBe(false);
    expect(shouldDisableLoopOnSeek(active, 6)).toBe(false);
    expect(shouldDisableLoopOnSeek(active, 2)).toBe(true);
    expect(shouldDisableLoopOnSeek(active, 8)).toBe(true);
    expect(shouldDisableLoopOnSeek(active, 12)).toBe(true);

    const inactive = { aSec: 4, bSec: 8, enabled: false };
    expect(shouldDisableLoopOnSeek(inactive, 12)).toBe(false);
  });

  it("seeks AudioClock and ScoreLoop directly to a target bar without spawning earlier bars", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    clock.beatsPerBar = 4;
    clock.ctx = { currentTime: 10, state: "running" } as AudioContext;
    clock.playing = true;
    clock.paused = false;

    const loop = new ScoreLoop(clock, {} as Synth);
    loop.load(makeMultiBarScore(20), true);

    const targetBar = 10;
    const beat = beatForSheetBar(targetBar, clock.beatsPerBar);
    clock.seekBeat(beat, true);
    loop.resetQueue(targetBar);
    loop.ensureFuture(beat);

    expect(clock.playing).toBe(true);
    expect(clock.paused).toBe(false);
    expect(clock.pausedBeats).toBe(40);
    expect(loop.active.length).toBeGreaterThan(0);
    expect(loop.active.every((note) => note.absBar >= targetBar)).toBe(true);
  });

  it("parks cleanly when seeking while paused so next Play starts from the clicked bar", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    clock.beatsPerBar = 4;
    clock.playing = false;
    clock.paused = false;

    clock.seekBeat(beatForSheetBar(6, 4), false);

    expect(clock.playing).toBe(false);
    expect(clock.paused).toBe(true);
    expect(clock.pausedBeats).toBe(24);
  });

  it("replays from the exact selection start without rewinding 2 bars for classic count-in", async () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { setTimeout, clearTimeout };
    const engine = new GameEngine();
    try {
      let fakeTime = 10;
      engine.clock.ctx = {
        get currentTime() {
          return fakeTime;
        },
        state: "running",
        resume: async () => {},
      } as unknown as AudioContext;
      engine.clock.bpm = 120; // 2s per 4/4 bar
      engine.clock.beatsPerBar = 4;
      engine.loop.load(makeMultiBarScore(20), true);
      engine.setCountInStyle("classic"); // 2-bar count-in enabled

      // Mark bars 10..13 (aSec = 20s, bSec = 28s) with Loop OFF and seek to bar 10 (beat 40)
      engine.setLoop({ aSec: 20, bSec: 28, enabled: false });
      engine.seekToBar(10);

      // First Play starts directly at beat 40 (bar 10), not beat 32 (bar 8)
      await engine.togglePlay();
      expect(engine.clock.playing).toBe(true);
      expect(engine.clock.paused).toBe(false);
      expect(engine.clock.pausedBeats).toBe(40);
      expect(engine.clock.currentBeat()).toBe(40);

      // Advance to the end of bar 13 (beat 56 -> 28s) and trigger clock tick
      fakeTime += 8;
      expect(engine.clock.currentBeat()).toBeCloseTo(56, 3);
      (engine as unknown as { onClockTick(): void }).onClockTick();

      // Stopped silently without score summary, parked back at bar 10 (beat 40)
      expect(engine.clock.playing).toBe(false);
      expect(engine.clock.paused).toBe(true);
      expect(engine.clock.pausedBeats).toBe(40);
      expect(engine.snapshot().summary).toBeNull();

      // Pressing Play again starts at exact beat 40 (bar 10), never 2 bars earlier (beat 32)
      await engine.togglePlay();
      expect(engine.clock.playing).toBe(true);
      expect(engine.clock.paused).toBe(false);
      expect(engine.clock.pausedBeats).toBe(40);
      expect(engine.clock.currentBeat()).toBe(40);
    } finally {
      engine.clock.stop();
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it("schedules stems at silentBeforeBeat when a mid-song count-in is active", () => {
    const clock = new AudioClock();
    clock.bpm = 120; // 0.5s/beat
    clock.beatsPerBar = 4;
    clock.ctx = { currentTime: 10, state: "running" } as AudioContext;
    clock.pausedBeats = 32; // lead beat (bar 8)
    clock.origin = 10;
    clock.silentBeforeBeat = 40; // downbeat of target bar 10 (4s later)

    const anchorBeat = clock.silentBeforeBeat;
    const plan = planStemStart({
      filePos: clock.audioTimeForBeat(anchorBeat),
      rate: 1,
      audioNow: 10,
      beatTime: clock.timeForBeat(anchorBeat),
      durations: [120],
      stretchReady: true,
    });
    expect(plan.offsetSec).toBe(20); // bar 10 in audio file, not bar 8 (16s)
    expect(plan.when).toBe(14);      // starts 4s later when count-in finishes
  });

  it("moves playhead on 1st click without selecting bar, selects bar on 2nd click in same bar, and deselects on 3rd", () => {
    // 1st click on bar 3 while playhead is at bar 0 -> seek ONLY (no selection)
    const first = decideSheetClickAction({
      clickedStartBar: 3,
      clickedEndBar: 3,
      clickedBeatInBar: 1.5,
      currentPlayheadBeat: 0,
      beatsPerBar: 4,
      lastSeekedBar: null,
      selection: null,
    });
    expect(first).toEqual({ kind: "seek", bar: 3, beatInBar: 1.5, keepSelection: false });

    // 2nd click on bar 3 now that playhead sits in bar 3 -> select bar 3
    const second = decideSheetClickAction({
      clickedStartBar: 3,
      clickedEndBar: 3,
      clickedBeatInBar: 2,
      currentPlayheadBeat: 13.5,
      beatsPerBar: 4,
      lastSeekedBar: 3,
      selection: null,
    });
    expect(second).toEqual({ kind: "select-bar", start: 3, end: 3 });

    // 3rd click on already-selected bar 3 -> deselect and seek
    const third = decideSheetClickAction({
      clickedStartBar: 3,
      clickedEndBar: 3,
      clickedBeatInBar: 0.5,
      currentPlayheadBeat: 12,
      beatsPerBar: 4,
      lastSeekedBar: null,
      selection: { start: 3, end: 3 },
    });
    expect(third).toEqual({ kind: "seek", bar: 3, beatInBar: 0.5, keepSelection: false });

    // Initial click on bar 0 at beat 0 still seeks without immediately locking bar 0
    const initialBar0 = decideSheetClickAction({
      clickedStartBar: 0,
      clickedEndBar: 0,
      clickedBeatInBar: 2,
      currentPlayheadBeat: 0,
      beatsPerBar: 4,
      lastSeekedBar: null,
      selection: null,
    });
    expect(initialBar0).toEqual({ kind: "seek", bar: 0, beatInBar: 2, keepSelection: false });
  });

  it("maps measure click X to nearest note beat when within tap tolerance", () => {
    const snapped = beatInMeasureFromX(115, 220, 220, 4, [0, 1, 2, 3]);
    expect(snapped).toBe(2);
  });
});
