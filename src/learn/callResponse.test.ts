import { describe, expect, it, vi } from "vitest";
import type { SessionSummary } from "../judge/scoring";
import type { Score } from "../types/score";
import { CallResponse, callPrompt, callStep, idleCall } from "./callResponse";
import { STARTER_CURRICULUM } from "./content";
import { lessonById } from "./curriculum";
import { phraseDurationMs, phrasePlaybackFromEngine, type LearnEngine, type PhrasePlayback } from "./playback";
import type { GoalCriteria } from "./types";

const goal: GoalCriteria = { minStars: 2, minAccuracy: 70, passesAtTarget: 1 };

describe("call and response", () => {
  it("walks ouvir, sua vez, and resultado, then loops", () => {
    let state = idleCall(60);
    expect(callPrompt(state.phase)).toBe("Pronta para começar?");
    state = callStep(state, { type: "start", bpm: 60 });
    expect(state).toMatchObject({ phase: "ouvir", round: 1 });
    expect(callPrompt(state.phase)).toBe("Ouça!");

    expect(callStep(state, { type: "again" })).toBe(state);
    state = callStep(state, { type: "guide-done" });
    expect(state.phase).toBe("sua-vez");
    expect(callPrompt(state.phase)).toBe("Sua vez!");

    state = callStep(state, { type: "turn-done", summary: summary(10, 0, 0), goal });
    expect(state.phase).toBe("resultado");
    expect(state.result?.stars).toBe(3);
    expect(callPrompt(state.phase)).toBe("Olha só");

    state = callStep(state, { type: "again" });
    expect(state).toMatchObject({ phase: "ouvir", round: 2, result: null });
    const stopped = callStep(state, { type: "stop" });
    expect(stopped.phase).toBe("idle");
    expect(callStep(stopped, { type: "stop" })).toBe(stopped);
  });

  it("plays one round through the injected playback and loops", async () => {
    const lesson = lessonById(STARTER_CURRICULUM, "c1-pulso");
    if (!lesson) throw new Error("missing");
    const events: string[] = [];
    const playback: PhrasePlayback = {
      playGuide: async () => {
        events.push("guide");
      },
      playTurn: async () => {
        events.push("turn");
        return summary(8, 0, 2);
      },
      stop: () => events.push("stop"),
    };
    const loop = new CallResponse(playback, lesson, 60);
    const done = await loop.playRound();
    expect(events).toEqual(["guide", "turn"]);
    expect(done.phase).toBe("resultado");
    expect(done.result?.stars).toBe(2);
    expect(done.prompt).toBe("Olha só");
    const next = await loop.playRound();
    expect(next.round).toBe(2);
    expect(events).toEqual(["guide", "turn", "guide", "turn"]);
  });

  it("stops during ouvir and does not ask the child to play", async () => {
    const lesson = lessonById(STARTER_CURRICULUM, "c1-pulso");
    if (!lesson) throw new Error("missing");
    let release: () => void = () => {};
    let turns = 0;
    const playback: PhrasePlayback = {
      playGuide: () => new Promise((resolve) => {
        release = resolve;
      }),
      playTurn: async () => {
        turns += 1;
        return summary(0, 0, 1);
      },
      stop: () => {},
    };
    const loop = new CallResponse(playback, lesson);
    const hung = loop.playRound();
    expect(loop.snapshot.phase).toBe("ouvir");
    loop.stop();
    release();
    expect((await hung).phase).toBe("idle");
    expect(turns).toBe(0);
  });

  it("ignores a second play request while the child is still listening", async () => {
    const lesson = lessonById(STARTER_CURRICULUM, "c1-pulso");
    if (!lesson) throw new Error("missing");
    let release: () => void = () => {};
    const playback: PhrasePlayback = {
      playGuide: () => new Promise((resolve) => {
        release = resolve;
      }),
      playTurn: async () => summary(10, 0, 0),
      stop: () => {},
    };
    const loop = new CallResponse(playback, lesson);
    const first = loop.playRound();
    const second = await loop.playRound();
    expect(second.phase).toBe("ouvir");
    release();
    expect((await first).phase).toBe("resultado");
    expect((await first).result?.stars).toBe(3);
  });
});

describe("engine playback adapter", () => {
  it("turns the guide on to listen and off for the child's turn", async () => {
    const flags: boolean[] = [];
    const slept: number[] = [];
    let listener: ((hud: { summary: SessionSummary | null; summarySeq: number }) => void) | null = null;
    const engine: LearnEngine = {
      loadScore: async () => {},
      subscribe(fn) {
        listener = fn;
        fn({ summary: null, summarySeq: 1 });
        return () => {
          listener = null;
        };
      },
      leadMs: () => 0,
      async beginCountedPlay() {
        await engine.clock.play();
        return true;
      },
      parkLead() {
        engine.clock.stop();
      },
      clock: {
        bpm: 0,
        beatsPerBar: 4,
        setGuide(on) {
          flags.push(on);
        },
        async play() {
          listener?.({ summary: summary(10, 0, 0), summarySeq: 2 });
        },
        stop() {},
      },
    };
    const playback = phrasePlaybackFromEngine(engine, async (ms) => {
      slept.push(ms);
    });
    const score = { ...emptyScore(), bpm: 60 };
    await playback.playGuide(score, 60);
    const heard = await playback.playTurn(score, 60);
    expect(flags).toEqual([true, false]);
    expect(engine.clock.bpm).toBe(60);
    expect(heard.perfect).toBe(10);
    expect(slept[0]).toBe(phraseDurationMs(score, 60));
    expect(phraseDurationMs(score, 60)).toBe(16 * 1000 + 150);
  });

  it("ends a real listen wait when stop is called", async () => {
    vi.useFakeTimers();
    const stopped: string[] = [];
    const engine: LearnEngine = {
      loadScore: async () => {},
      subscribe: () => () => {},
      leadMs: () => 0,
      async beginCountedPlay() {
        await engine.clock.play();
        return true;
      },
      parkLead() {
        engine.clock.stop();
      },
      clock: {
        bpm: 0,
        beatsPerBar: 4,
        setGuide() {},
        async play() {},
        stop() {
          stopped.push("stop");
        },
      },
    };
    try {
      const playback = phrasePlaybackFromEngine(engine);
      const pending = playback.playGuide(emptyScore(), 60);
      await vi.advanceTimersByTimeAsync(0);
      playback.stop();
      await pending;
      expect(stopped).toEqual(["stop"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

function summary(perfect: number, good: number, miss: number): SessionSummary {
  const total = perfect + good + miss;
  return {
    score: 0,
    accuracy: total ? Math.round((100 * (perfect + good * 0.5)) / total) : 0,
    perfect,
    good,
    miss,
    maxCombo: 0,
    averageMs: 0,
    tendency: "no tempo",
  };
}

function emptyScore(): Score {
  return {
    version: 1,
    title: "Frase",
    bpm: 60,
    timeSignature: [4, 4],
    audio: { drums: null, backing: null },
    sections: [{ id: "s", name: "Frase", startBar: 0, barCount: 4, kind: "groove" }],
    notes: [{ bar: 0, t: 0, piece: "kick" }],
  };
}
