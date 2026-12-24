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
  /** Milliseconds of count-off that play before the phrase. */
  leadMs(bpm: number): number;
  /** Count-off, then the phrase, on one clock. */
  beginCountedPlay(): Promise<boolean>;
  /** Stop and leave the highway empty on the count-off lead. */
  parkLead(): void;
  clock: {
    bpm: number;
    beatsPerBar: number;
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
      await runPass(engine, score, bpm, true, wait, () => stopped);
    },
    async playTurn(score, bpm) {
      stopped = false;
      const summary = await runPass(engine, score, bpm, false, wait, () => stopped);
      return summary ?? { ...EMPTY_SUMMARY };
    },
    stop() {
      stopped = true;
      engine.parkLead();
      waits.cancel();
    },
  };
}

/** Stop, count in on an empty highway, play the phrase, then park empty again. */
async function runPass(
  engine: LearnEngine,
  score: Score,
  bpm: number,
  guide: boolean,
  wait: (ms: number) => Promise<void>,
  stopped: () => boolean,
): Promise<SessionSummary | null> {
  await engine.loadScore(score, true);
  if (stopped()) return null;
  engine.clock.bpm = bpm;
  engine.clock.beatsPerBar = score.timeSignature[0] || 4;
  engine.clock.setGuide(guide);
  const hold = wait(engine.leadMs(bpm) + phraseDurationMs(score, bpm));
  if (guide) {
    const started = await engine.beginCountedPlay();
    if (!started || stopped()) {
      engine.parkLead();
      return null;
    }
    await hold;
    if (!stopped()) engine.parkLead();
    return null;
  }
  const summary = await captureSummary(engine, () => engine.beginCountedPlay(), hold);
  if (!stopped()) engine.parkLead();
  return summary;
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
