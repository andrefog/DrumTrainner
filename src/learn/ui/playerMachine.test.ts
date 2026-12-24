import { describe, expect, it } from "vitest";
import { COPY, STICKERS } from "../copy";
import type { RewardEvent } from "../rewards";
import type { SessionSnapshot } from "../session";
import { rateAttempt } from "../stars";
import type { GoalCriteria } from "../types";
import { celebrateView, readyPlayer, reducePlayer, rewardLines } from "./playerMachine";

const goal: GoalCriteria = { minStars: 2, minAccuracy: 70, passesAtTarget: 1 };

describe("lesson player", () => {
  it("walks ready, ouça, sua vez, and a cheering result", () => {
    let view = readyPlayer(60, "Um toque da caixa em cada tempo.");
    expect(view).toMatchObject({ phase: "ready", mascot: "idle", prompt: "Um toque da caixa em cada tempo." });

    view = reducePlayer(view, { type: "listen", bpm: 60, round: 1, sessionMessage: null });
    expect(view).toMatchObject({ phase: "ouvir", mascot: "listen", prompt: COPY.call.listen, round: 1 });

    expect(reducePlayer(view, { type: "again" })).toBe(view);
    view = reducePlayer(view, { type: "turn" });
    expect(view).toMatchObject({ phase: "sua-vez", mascot: "idle", prompt: COPY.call.yourTurn });

    view = reducePlayer(view, {
      type: "result",
      review: rateAttempt(counts(8, 0, 0), goal),
      tempoMessage: "Mandou bem! Agora um pouquinho mais rápido: 64.",
      bpm: 64,
      rewardLines: [STICKERS.caixa.line],
      session: session("running"),
      pro: false,
    });
    expect(view.phase).toBe("resultado");
    expect(view.mascot).toBe("cheer");
    expect(view.stars).toBe(3);
    expect(view.again).toBe(true);
    expect(view.party).toBe(false);
    expect(view.accuracyLabel).toBeNull();
    expect(view.message.includes("%")).toBe(false);
    expect(view.prompt).toBe(view.message);
    expect(view.rewardLines).toEqual([STICKERS.caixa.line]);
    expect(view.bpm).toBe(64);
    const next = reducePlayer(view, { type: "again" });
    expect(next).toMatchObject({ phase: "ouvir", mascot: "listen", round: 2, stars: 0, again: false });
  });

  it("encourages a miss and hides the percentage unless Pro is on", () => {
    const listening = reducePlayer(readyPlayer(60), { type: "listen", bpm: 60, round: 1, sessionMessage: null });
    const turn = reducePlayer(listening, { type: "turn" });
    const missed = reducePlayer(turn, {
      type: "result",
      review: rateAttempt(counts(0, 0, 8), goal),
      tempoMessage: "Sem pressa.",
      bpm: 60,
      rewardLines: [],
      session: session("running"),
      pro: false,
    });
    expect(missed.mascot).toBe("encourage");
    expect(missed.stars).toBe(0);
    expect(missed.accuracyLabel).toBeNull();

    const adult = reducePlayer(turn, {
      type: "result",
      review: rateAttempt(counts(8, 0, 0), goal),
      tempoMessage: "Chegou.",
      bpm: 80,
      rewardLines: [],
      session: session("wrap-up"),
      pro: true,
    });
    expect(adult.accuracyLabel).toBe(COPY.pro.accuracy(100));
    expect(adult.sessionMessage).toBe(COPY.session.wrapUp);
    expect(adult.message.includes("%")).toBe(false);
  });

  it("ends the session on the celebration instead of another round", () => {
    const turn = reducePlayer(
      reducePlayer(readyPlayer(60), { type: "listen", bpm: 60, round: 1, sessionMessage: null }),
      { type: "turn" },
    );
    const done = reducePlayer(turn, {
      type: "result",
      review: rateAttempt(counts(6, 0, 2), goal),
      tempoMessage: "Seguimos.",
      bpm: 60,
      rewardLines: ["Adesivo!"],
      session: session("done"),
      pro: false,
    });
    expect(done.again).toBe(false);
    expect(done.party).toBe(true);
    expect(reducePlayer(done, { type: "again" })).toBe(done);

    const festa = reducePlayer(done, { type: "rest" });
    expect(festa.phase).toBe("festa");
    expect(festa.mascot).toBe("cheer");
    expect(festa.prompt).toBe(COPY.session.done);
    expect(festa.rewardLines).toEqual(["Adesivo!"]);
    expect(reducePlayer(festa, { type: "party" })).toBe(festa);
  });

  it("can rest straight from the listen step", () => {
    const listening = reducePlayer(readyPlayer(60), { type: "listen", bpm: 72, round: 1, sessionMessage: null });
    const festa = reducePlayer(listening, { type: "rest" });
    expect(festa).toMatchObject({ phase: "festa", mascot: "cheer", bpm: 72 });
    expect(celebrateView().prompt).toBe(COPY.session.done);
  });

  it("prefers the sticker line and skips duplicates", () => {
    const events: RewardEvent[] = [
      { kind: "lesson-complete", message: "Lição pronta: Caixa.", mascot: "O mascote bate palminhas.", stickerId: STICKERS.caixa.id, lessonId: "c1-pulso", unitId: null },
      { kind: "three-stars", message: "Três estrelas!", mascot: "O mascote dá um pulo.", stickerId: STICKERS.threeStars.id, lessonId: "c1-pulso", unitId: null },
      { kind: "three-stars", message: "Três estrelas!", mascot: "O mascote dá um pulo.", stickerId: STICKERS.threeStars.id, lessonId: "c1-pulso", unitId: null },
    ];
    expect(rewardLines(events)).toEqual([STICKERS.caixa.line, STICKERS.threeStars.line]);
    expect(rewardLines(events).every((line) => !line.includes("%"))).toBe(true);
  });
});

function session(phase: SessionSnapshot["phase"]): SessionSnapshot {
  return {
    phase,
    elapsedSec: 0,
    remainingSec: phase === "done" ? 0 : 40,
    limitSec: 480,
    minutes: 8,
    message: phase === "done" ? COPY.session.done : phase === "wrap-up" ? COPY.session.wrapUp : null,
  };
}

function counts(perfect: number, good: number, miss: number) {
  const total = perfect + good + miss;
  return {
    score: 0,
    accuracy: total ? Math.round((100 * (perfect + good * 0.5)) / total) : 0,
    perfect,
    good,
    miss,
    maxCombo: 0,
    averageMs: 0,
    tendency: "no tempo" as const,
  };
}
