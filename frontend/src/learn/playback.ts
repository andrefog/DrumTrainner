import type { SessionSummary } from "../judge/scoring";
import type { Score } from "../types/score";

/** What the call-and-response loop needs from the trainer. Not the GameEngine class. */
export interface PhrasePlayback {
  /** App plays the phrase with the guide sound. */
  playGuide(score: Score, bpm: number): Promise<void>;
  /** Child plays. Resolves with the judge summary for that phrase. */
  playTurn(score: Score, bpm: number): Promise<SessionSummary>;
  stop(): void;
}

/**
 * Structural slice of GameEngine + AudioClock.
 * `subscribe` is the same HUD channel the trainer already emits.
 */
export type LearnEngine = {
  loadScore(score: Score, once?: boolean): Promise<unknown>;
  subscribe(listener: (hud: { summary: SessionSummary | null; summarySeq: number }) => void): () => void;
  clock: {
    bpm: number;
    setGuide(on: boolean): void;
    play(): Promise<unknown>;
    stop(): void;
  };
};

export function phraseBeats(score: Score): number {
  const perBar = score.timeSignature[0] > 0 ? score.timeSignature[0] : 4;
  let bars = 1;
  for (const note of score.notes) bars = Math.max(bars, note.bar + 1);
  for (const section of score.sections) bars = Math.max(bars, section.startBar + section.barCount);
  return bars * perBar;
}

/** Phrase length plus a short tail so the last hit window can close. */
export function phraseDurationMs(score: Score, bpm: number): number {
  const safe = bpm > 0 ? bpm : 60;
  return Math.round((phraseBeats(score) * 60_000) / safe) + 150;
}

const EMPTY_SUMMARY: SessionSummary = {
  score: 0,
  accuracy: 0,
  perfect: 0,
  good: 0,
  miss: 0,
  maxCombo: 0,
  averageMs: 0,
  tendency: "no tempo",
};

export function phrasePlaybackFromEngine(
  engine: LearnEngine,
  sleep?: (ms: number) => Promise<void>,
): PhrasePlayback {
  const waits = new PhraseWait();
  const wait = sleep ?? ((ms: number) => waits.sleep(ms));
  let stopped = false;
  return {
    async playGuide(score, bpm) {
      stopped = false;
      await engine.loadScore(score, true);
      if (stopped) return;
      engine.clock.bpm = bpm;
      engine.clock.setGuide(true);
      await engine.clock.play();
      await wait(phraseDurationMs(score, bpm));
      if (!stopped) engine.clock.stop();
    },
    async playTurn(score, bpm) {
      stopped = false;
      await engine.loadScore(score, true);
      if (stopped) return { ...EMPTY_SUMMARY };
      engine.clock.bpm = bpm;
      engine.clock.setGuide(false);
      const summary = await captureSummary(engine, () => engine.clock.play(), wait(phraseDurationMs(score, bpm)));
      if (!stopped) engine.clock.stop();
      return summary ?? { ...EMPTY_SUMMARY };
    },
    stop() {
      stopped = true;
      engine.clock.stop();
      waits.cancel();
    },
  };
}

/** One in-flight timer. `stop` ends the listen/play wait without leaving the timeout running. */
class PhraseWait {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private settle: (() => void) | undefined;

  sleep(ms: number): Promise<void> {
    this.cancel();
    return new Promise((resolve) => {
      this.settle = resolve;
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.settle = undefined;
        resolve();
      }, ms);
    });
  }

  cancel() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    const settle = this.settle;
    this.settle = undefined;
    settle?.();
  }
}

async function captureSummary(
  engine: LearnEngine,
  play: () => Promise<unknown>,
  done: Promise<void>,
): Promise<SessionSummary | null> {
  let summary: SessionSummary | null = null;
  let seen = false;
  let seq = -1;
  const unsubscribe = engine.subscribe((hud) => {
    if (!seen) {
      seen = true;
      seq = hud.summarySeq;
      return;
    }
    if (hud.summary && hud.summarySeq !== seq) summary = hud.summary;
  });
  try {
    await play();
    await done;
    return summary;
  } finally {
    unsubscribe();
  }
}
