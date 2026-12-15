import { useMemo, useState } from "react";
import type { GameEngine } from "../../engine/GameEngine";
import type { ThemeId } from "../../theme/themes";
import type { PieceId } from "../../types/score";
import { songIdentity } from "../../charts/library";
import { COPY } from "../copy";
import type { ProgressStore } from "../progress";
import { lessonForStep, planSong, stepUnlocked, type SongStep } from "../songPlan";
import { useLearnKit } from "../useLearnKit";
import type { Song } from "../../song/types";
import { LessonPlayer } from "./LessonPlayer";
import { Stars } from "./Stars";

export function SongLearn({
  song,
  progress,
  engine,
  pro,
  theme,
  countAnimation,
  prepare,
  releaseCanvas,
  onClose,
}: {
  song: Song;
  progress: ProgressStore;
  engine: GameEngine;
  pro: boolean;
  theme: ThemeId;
  countAnimation: boolean;
  prepare: (pieces: readonly PieceId[]) => void;
  releaseCanvas: () => void;
  onClose: () => void;
}) {
  const kit = useLearnKit({ progress });
  const plan = useMemo(() => planSong(song), [song]);
  const key = songIdentity(song.artist, song.title);
  const [stepId, setStepId] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  const stars = kit.progress.songStars(key);
  void rev;
  const step = plan.find((item) => item.id === stepId) ?? null;
  const lesson = step ? lessonForStep(song, step, plan, key) : null;

  if (lesson && step) {
    return (
      <div className="learn-screen" data-screen="song-learn">
        <LessonPlayer
          lesson={lesson}
          kit={kit}
          engine={engine}
          pro={pro}
          theme={theme}
          countAnimation={countAnimation}
          prepare={prepare}
          releaseCanvas={releaseCanvas}
          session={kit.session.snapshot()}
          onExit={() => setStepId(null)}
          onParty={() => setStepId(null)}
          onSaved={() => {}}
          onRecord={(summary, bpm) => {
            kit.progress.recordSong(key, step.id, lesson, summary, bpm);
            setRev((value) => value + 1);
          }}
        />
      </div>
    );
  }

  return (
    <div className="learn-screen" data-screen="song-learn">
      <div className="learn-home">
        <header className="learn-top">
          <button type="button" className="learn-chip" onClick={onClose}>
            {COPY.trail.back}
          </button>
          <div className="learn-hello">
            <h1>{COPY.song.learnThis}</h1>
            <p>{song.artist ? `${song.artist} — ${song.title}` : song.title}</p>
          </div>
        </header>
        {song.notes.length === 0 ? <p className="learn-banner">{COPY.song.empty}</p> : null}
        <ol className="song-steps">
          {plan.map((item) => (
            <StepRow
              key={item.id}
              step={item}
              stars={stars[item.id] ?? 0}
              open={stepUnlocked(item, plan, stars)}
              onPlay={() => setStepId(item.id)}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

function StepRow({
  step,
  stars,
  open,
  onPlay,
}: {
  step: SongStep;
  stars: number;
  open: boolean;
  onPlay: () => void;
}) {
  return (
    <li className="song-step" data-kind={step.kind} data-open={open ? "yes" : "no"}>
      <div>
        <strong>{step.name}</strong>
        <Stars value={stars as 0 | 1 | 2 | 3} />
      </div>
      <button type="button" className="learn-chip" disabled={!open} onClick={onPlay}>
        {open ? COPY.song.practice : COPY.song.locked}
      </button>
    </li>
  );
}
