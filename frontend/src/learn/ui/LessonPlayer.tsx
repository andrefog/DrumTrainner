import { useEffect, useMemo, useRef, useState } from "react";
import type { GameEngine } from "../../engine/GameEngine";
import type { CountInView } from "../../train/countIn";
import type { ThemeId } from "../../theme/themes";
import type { CountCharacterId } from "../../ui/countIn/cast";
import { COUNT_CHARACTER_BY_THEME } from "../../ui/countIn/cast";
import { CountInOverlay } from "../../ui/countIn/CountInOverlay";
import { PIECES } from "../../pieces/mapping";
import type { PieceId } from "../../types/score";
import type { SessionSummary } from "../../judge/scoring";
import { lessonScore } from "../chart";
import { phrasePlaybackFromEngine, type PhrasePlayback } from "../playback";
import type { LearnKit } from "../kit";
import type { SessionSnapshot } from "../session";
import { applyTempo, startTempo } from "../tempo";
import type { AttemptReview } from "../stars";
import { COPY } from "../copy";
import type { Lesson } from "../types";
import type { RewardEvent } from "../rewards";
import { DrumPieceIcon } from "../../ui/DrumPieceIcon";
import { glowingPieces } from "./highlight";
import { Mascot } from "./Mascot";
import { readyPlayer, reducePlayer, rewardLines, type PlayerView } from "./playerMachine";
import { Stars } from "./Stars";

export function LessonPlayer({
  lesson,
  kit,
  engine,
  pro,
  theme,
  countAnimation,
  character,
  accessory = null,
  prepare,
  releaseCanvas,
  session,
  onExit,
  onParty,
  onSaved,
  onRecord,
}: {
  lesson: Lesson;
  kit: LearnKit;
  engine: GameEngine;
  pro: boolean;
  theme: ThemeId;
  countAnimation: boolean;
  character?: CountCharacterId;
  accessory?: "hat" | null;
  prepare: (pieces: readonly PieceId[]) => void;
  releaseCanvas: () => void;
  session: SessionSnapshot;
  onExit: () => void;
  onParty: () => void;
  onSaved: (events: RewardEvent[]) => void;
  /** When set, stars are stored by the caller instead of the lesson trail. */
  onRecord?: (summary: SessionSummary, bpm: number) => void;
}) {
  const castId = character ?? COUNT_CHARACTER_BY_THEME[theme];
  const gameRef = useRef<HTMLCanvasElement>(null);
  const upperRef = useRef<HTMLCanvasElement>(null);
  const callRef = useRef<ReturnType<LearnKit["call"]> | null>(null);
  const tempoRef = useRef(startTempo(lesson));
  const alive = useRef(true);
  const busy = useRef(false);
  const stopFlag = useRef(false);
  const [view, setView] = useState<PlayerView>(() => readyPlayer(lesson.bpmMin, lesson.description));
  const [countIn, setCountIn] = useState<CountInView | null>(null);
  const score = useMemo(() => lessonScore(lesson), [lesson]);
  const hot = useGlow(engine, score, view.phase === "ouvir" || view.phase === "sua-vez");

  useEffect(() => engine.subscribe((hud) => {
    setCountIn((current) => (current === hud.countIn ? current : hud.countIn));
  }), [engine]);

  useEffect(() => {
    alive.current = true;
    stopFlag.current = false;
    prepare(lesson.pieces);
    const game = gameRef.current;
    const upper = upperRef.current;
    if (game && upper) engine.start(game, upper);
    const opening = startTempo(lesson);
    tempoRef.current = opening;
    void engine.loadScore(lessonScore(lesson, opening.bpm), true);
    const raw = phrasePlaybackFromEngine(engine);
    const wrapped: PhrasePlayback = {
      async playGuide(phrase, bpm) {
        await raw.playGuide(phrase, bpm);
      },
      async playTurn(phrase, bpm) {
        if (alive.current) setView((current) => reducePlayer(current, { type: "turn" }));
        const summary = await raw.playTurn(phrase, bpm);
        return fullerSummary(summary, engine.judge.summary());
      },
      stop() {
        raw.stop();
      },
    };
    callRef.current = kit.call(lesson, wrapped, opening.bpm);
    return () => {
      alive.current = false;
      callRef.current?.stop();
      releaseCanvas();
    };
  }, [engine, kit, lesson, prepare, releaseCanvas]);

  const party = view.phase === "resultado" && (view.party || session.phase === "done");
  const again = view.phase === "resultado" && view.again && session.phase !== "done";

  async function runRound() {
    const call = callRef.current;
    if (!call || busy.current || stopFlag.current) return;
    if (kit.session.snapshot().phase === "done") {
      onParty();
      return;
    }
    if (kit.session.snapshot().phase === "idle") kit.session.start();
    busy.current = true;
    setView((current) =>
      reducePlayer(current, {
        type: "listen",
        bpm: tempoRef.current.bpm,
        round: current.round + 1,
        sessionMessage: kit.session.snapshot().message,
      }),
    );
    call.setBpm(tempoRef.current.bpm);
    const snap = await call.playRound();
    busy.current = false;
    if (!alive.current || stopFlag.current || snap.phase !== "resultado" || !snap.result) return;
    const review = snap.result;
    const playedAt = snap.bpm;
    const decision = applyTempo(tempoRef.current, review.passed);
    tempoRef.current = decision.state;
    call.setBpm(decision.state.bpm);
    let lines: string[] = [];
    if (onRecord) onRecord(summaryFrom(review), playedAt);
    else {
      const saved = kit.progress.record(lesson.id, summaryFrom(review), playedAt);
      lines = saved.ok ? rewardLines(saved.events) : [];
      if (saved.ok) onSaved(saved.events);
    }
    setView((current) =>
      reducePlayer(current, {
        type: "result",
        review,
        tempoMessage: decision.message,
        bpm: decision.state.bpm,
        rewardLines: lines,
        session: kit.session.snapshot(),
        pro,
      }),
    );
  }

  function leave(party: boolean) {
    stopFlag.current = true;
    callRef.current?.stop();
    if (party && kit.session.snapshot().phase !== "idle") onParty();
    else onExit();
  }

  return (
    <div className="learn-play" data-phase={view.phase} data-mascot={view.mascot}>
      <header className="learn-top">
        <button type="button" className="learn-chip" onClick={() => leave(false)}>
          {COPY.trail.back}
        </button>
        <h1>{lesson.title}</h1>
        <button type="button" className="learn-chip" onClick={() => leave(true)}>
          {COPY.trail.rest}
        </button>
      </header>
      {session.phase === "wrap-up" || session.phase === "done" ? <p className="learn-banner">{session.message}</p> : null}
      <div className="learn-speak">
        <Mascot mood={view.mascot} />
        <p aria-live="polite">{view.prompt}</p>
      </div>
      <div className="learn-stage-wrap">
        <div className="learn-stage">
          <canvas ref={gameRef} className="learn-canvas" />
          <canvas ref={upperRef} className="learn-upper" />
        </div>
        <div className="learn-pads">
          {lesson.pieces.map((id) => (
            <button
              key={id}
              type="button"
              className={`learn-pad${hot.includes(id) ? " is-hot" : ""}`}
              data-piece={id}
              onPointerDown={(event) => {
                event.preventDefault();
                engine.input.emit(id, 110);
              }}
            >
              <DrumPieceIcon piece={id} size={36} decorative />
              <span>{PIECES[id].label}</span>
            </button>
          ))}
        </div>
        {view.phase === "resultado" ? (
          <div className="learn-result" data-stars={view.stars}>
            <Stars value={view.stars} animate />
            <p className="learn-praise">{view.message}</p>
            {view.tempoMessage ? <p className="learn-tempo">{view.tempoMessage}</p> : null}
            {view.accuracyLabel ? <p className="learn-pro">{view.accuracyLabel}</p> : null}
            {view.rewardLines.length > 0 ? (
              <ul className="learn-loot">
                {view.rewardLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {countIn ? (
          <CountInOverlay
            view={countIn}
            clock={engine.clock}
            character={castId}
            animate={countAnimation}
            accessory={accessory}
          />
        ) : null}
      </div>
      <div className="learn-actions">
        {view.phase === "ready" ? (
          <button type="button" className="learn-go" onClick={(event) => { event.currentTarget.blur(); void runRound(); }}>
            {COPY.trail.play}
          </button>
        ) : null}
        {again ? (
          <button type="button" className="learn-go" onClick={(event) => { event.currentTarget.blur(); void runRound(); }}>
            {COPY.trail.again}
          </button>
        ) : null}
        {party ? (
          <button type="button" className="learn-go" onClick={() => leave(true)}>
            {COPY.trail.party}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function useGlow(engine: GameEngine, score: ReturnType<typeof lessonScore>, on: boolean): PieceId[] {
  const [hot, setHot] = useState<PieceId[]>([]);
  useEffect(() => {
    if (!on) return;
    let frame = 0;
    let last = "";
    const tick = () => {
      const next = glowingPieces(score, engine.clock.currentBeat());
      const key = next.join(",");
      if (key !== last) {
        last = key;
        setHot(next);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine, score, on]);
  return on ? hot : [];
}

function fullerSummary(captured: SessionSummary, live: SessionSummary): SessionSummary {
  const capturedTotal = captured.perfect + captured.good + captured.miss;
  const liveTotal = live.perfect + live.good + live.miss;
  return liveTotal > capturedTotal ? live : captured;
}

function summaryFrom(review: AttemptReview): SessionSummary {
  return {
    score: 0,
    accuracy: review.accuracy,
    perfect: review.perfect,
    good: review.good,
    miss: review.miss,
    maxCombo: 0,
    averageMs: 0,
    tendency: "no tempo",
  };
}
