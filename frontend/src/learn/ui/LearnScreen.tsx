import { useEffect, useRef, useState } from "react";
import type { GameEngine } from "../../engine/GameEngine";
import type { ThemeId } from "../../theme/themes";
import type { CountCharacterId } from "../../ui/countIn/cast";
import type { PieceId } from "../../types/score";
import { lessonById } from "../curriculum";
import type { LearnKit } from "../kit";
import type { ActiveProfileProvider } from "../profile";
import type { ProgressStore } from "../progress";
import type { RewardEvent } from "../rewards";
import { useLearnKit } from "../useLearnKit";
import { LessonPlayer } from "./LessonPlayer";
import { Party } from "./Party";
import { rewardLines } from "./playerMachine";
import { buildTrail } from "./trail";
import { TrailMap, type TrailPane } from "./TrailMap";
import "./learn.css";

type Pane = { kind: TrailPane } | { kind: "play"; lessonId: string } | { kind: "party" };

export function LearnScreen({
  progress,
  profile,
  engine,
  pro,
  theme,
  countAnimation,
  character,
  accessory,
  prepare,
  releaseCanvas,
  restoreSong,
  onClose,
}: {
  progress: ProgressStore;
  profile: ActiveProfileProvider;
  engine: GameEngine;
  pro: boolean;
  theme: ThemeId;
  countAnimation: boolean;
  character: CountCharacterId;
  accessory: "hat" | null;
  prepare: (pieces: readonly PieceId[]) => void;
  releaseCanvas: () => void;
  restoreSong: () => void;
  onClose: () => void;
}) {
  const kit = useLearnKit({ progress });
  useEffect(() => {
    const id = profile.activeId();
    if (id && progress.active()?.id !== id) progress.select(id);
  }, [progress, profile]);
  const [pane, setPane] = useState<Pane>({ kind: "path" });
  const [loot, setLoot] = useState<string[]>([]);
  const [session, setSession] = useState(() => kit.session.snapshot());
  const dirty = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const snap = kit.session.snapshot();
      setSession(snap);
      if (snap.phase !== "done") return;
      setPane((current) => (current.kind === "play" || current.kind === "party" ? current : { kind: "party" }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [kit]);

  useEffect(() => () => {
    if (dirty.current) restoreSong();
  }, [restoreSong]);

  const name = profile.activeName() || progress.active()?.name || "";
  const model = buildTrail(kit.progress.cards(), {
    name,
    streak: kit.progress.streak().streak,
    ownedStickers: kit.progress.stickers(),
  });

  function openLesson(lessonId: string) {
    if (kit.session.snapshot().phase === "done") {
      setPane({ kind: "party" });
      return;
    }
    dirty.current = true;
    setPane({ kind: "play", lessonId });
  }

  function remember(events: RewardEvent[]) {
    const lines = rewardLines(events);
    if (!lines.length) return;
    setLoot((current) => {
      const next = [...current];
      for (const line of lines) if (!next.includes(line)) next.push(line);
      return next;
    });
  }

  function rest() {
    if (kit.session.snapshot().phase === "idle") onClose();
    else setPane({ kind: "party" });
  }

  return (
    <div className="learn-screen" data-screen="learn">
      {pane.kind === "play" ? (
        <PlayLesson
          kit={kit}
          engine={engine}
          pro={pro}
          theme={theme}
          countAnimation={countAnimation}
          character={character}
          accessory={accessory}
          prepare={prepare}
          releaseCanvas={releaseCanvas}
          session={session}
          lessonId={pane.lessonId}
          onExit={() => setPane({ kind: "path" })}
          onParty={() => setPane({ kind: "party" })}
          onSaved={remember}
        />
      ) : null}
      {pane.kind === "party" ? <Party lines={loot} streak={model.streak} onClose={onClose} /> : null}
      {pane.kind !== "play" && pane.kind !== "party" ? (
        <TrailMap
          model={model}
          pane={pane.kind}
          session={session}
          onPane={(kind) => setPane({ kind })}
          onPlay={openLesson}
          onClose={onClose}
          onRest={rest}
          accessory={accessory}
        />
      ) : null}
    </div>
  );
}

function PlayLesson({
  kit,
  lessonId,
  ...rest
}: {
  kit: LearnKit;
  lessonId: string;
  engine: GameEngine;
  pro: boolean;
  theme: ThemeId;
  countAnimation: boolean;
  character: CountCharacterId;
  accessory: "hat" | null;
  prepare: (pieces: readonly PieceId[]) => void;
  releaseCanvas: () => void;
  session: ReturnType<LearnKit["session"]["snapshot"]>;
  onExit: () => void;
  onParty: () => void;
  onSaved: (events: RewardEvent[]) => void;
}) {
  const lesson = lessonById(kit.catalog, lessonId);
  if (!lesson) return null;
  return <LessonPlayer lesson={lesson} kit={kit} {...rest} />;
}
