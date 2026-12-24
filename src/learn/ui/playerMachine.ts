import { COPY, stickerById } from "../copy";
import type { RewardEvent } from "../rewards";
import type { SessionSnapshot } from "../session";
import type { AttemptReview } from "../stars";
import type { StarRating } from "../types";

export type MascotMood = "idle" | "listen" | "cheer" | "encourage";

export type PlayerPhase = "ready" | "ouvir" | "sua-vez" | "resultado" | "festa";

export type PlayerView = {
  phase: PlayerPhase;
  mascot: MascotMood;
  prompt: string;
  bpm: number;
  round: number;
  stars: StarRating;
  message: string;
  tempoMessage: string | null;
  /** Adult / Pro only. Null hides the percentage. */
  accuracyLabel: string | null;
  rewardLines: string[];
  again: boolean;
  party: boolean;
  sessionMessage: string | null;
};

export type PlayerEvent =
  | { type: "listen"; bpm: number; round: number; sessionMessage: string | null }
  | { type: "turn" }
  | {
      type: "result";
      review: AttemptReview;
      tempoMessage: string;
      bpm: number;
      rewardLines: string[];
      session: SessionSnapshot;
      pro: boolean;
    }
  | { type: "again" }
  | { type: "rest" }
  | { type: "party" };

export function readyPlayer(bpm: number, prompt: string = COPY.call.idle): PlayerView {
  return {
    phase: "ready",
    mascot: "idle",
    prompt,
    bpm,
    round: 0,
    stars: 0,
    message: "",
    tempoMessage: null,
    accuracyLabel: null,
    rewardLines: [],
    again: false,
    party: false,
    sessionMessage: null,
  };
}

export function celebrateView(): PlayerView {
  return {
    phase: "festa",
    mascot: "cheer",
    prompt: COPY.session.done,
    bpm: 0,
    round: 0,
    stars: 0,
    message: COPY.session.done,
    tempoMessage: null,
    accuracyLabel: null,
    rewardLines: [],
    again: false,
    party: false,
    sessionMessage: null,
  };
}

/** Kid-facing lines for a reward burst. Stickers speak; otherwise the event line. */
export function rewardLines(events: readonly RewardEvent[]): string[] {
  const lines: string[] = [];
  for (const event of events) {
    const sticker = event.stickerId ? stickerById(event.stickerId) : null;
    const line = sticker?.line ?? event.message;
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines;
}

/** Total function: unknown or illegal moves leave the view unchanged. */
export function reducePlayer(view: PlayerView, event: PlayerEvent): PlayerView {
  if (event.type === "rest" || event.type === "party") {
    if (view.phase === "festa") return view;
    return { ...celebrateView(), rewardLines: view.rewardLines, bpm: view.bpm };
  }
  if (event.type === "listen" && (view.phase === "ready" || view.phase === "resultado")) {
    return {
      ...view,
      phase: "ouvir",
      mascot: "listen",
      prompt: COPY.call.listen,
      bpm: event.bpm,
      round: event.round,
      stars: 0,
      message: "",
      tempoMessage: null,
      accuracyLabel: null,
      rewardLines: [],
      again: false,
      party: false,
      sessionMessage: event.sessionMessage,
    };
  }
  if (event.type === "turn" && view.phase === "ouvir") {
    return { ...view, phase: "sua-vez", mascot: "idle", prompt: COPY.call.yourTurn };
  }
  if (event.type === "result" && (view.phase === "sua-vez" || view.phase === "ouvir")) {
    return resultView(view, event);
  }
  if (event.type === "again" && view.again) {
    return {
      ...view,
      phase: "ouvir",
      mascot: "listen",
      prompt: COPY.call.listen,
      stars: 0,
      message: "",
      tempoMessage: null,
      accuracyLabel: null,
      rewardLines: [],
      again: false,
      party: false,
      round: view.round + 1,
    };
  }
  return view;
}

function resultView(view: PlayerView, event: Extract<PlayerEvent, { type: "result" }>): PlayerView {
  const stars = event.review.stars;
  const done = event.session.phase === "done";
  return {
    ...view,
    phase: "resultado",
    mascot: stars >= 1 ? "cheer" : "encourage",
    prompt: event.review.message,
    bpm: event.bpm,
    stars,
    message: event.review.message,
    tempoMessage: event.tempoMessage,
    accuracyLabel: event.pro ? event.review.accuracyLabel : null,
    rewardLines: event.rewardLines,
    again: !done,
    party: done,
    sessionMessage: event.session.message,
  };
}
