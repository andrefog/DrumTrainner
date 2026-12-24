import { CallResponse } from "./callResponse";
import { lessonScore, lessonSong } from "./chart";
import { STARTER_CURRICULUM } from "./content";
import type { PhrasePlayback } from "./playback";
import { ProgressStore } from "./progress";
import { RewardBus } from "./rewards";
import { rateAttempt } from "./stars";
import { SessionTimer, sessionLimitSec } from "./session";
import { learnLocalStorage, type KeyValueStorage } from "./storage";
import { startTempo } from "./tempo";
import type { Curriculum, Lesson } from "./types";

export type LearnKit = {
  catalog: Curriculum;
  progress: ProgressStore;
  rewards: RewardBus;
  session: SessionTimer;
  song: typeof lessonSong;
  score: typeof lessonScore;
  rate: typeof rateAttempt;
  tempo: typeof startTempo;
  call: (lesson: Lesson, playback: PhrasePlayback, bpm?: number) => CallResponse;
};

export function createLearnKit(options: {
  storage?: KeyValueStorage;
  /** App-wide store. When set, the kit does not open a second copy. */
  progress?: ProgressStore;
  catalog?: Curriculum;
  now?: () => Date;
  id?: () => string;
  sessionMinutes?: number;
} = {}): LearnKit {
  const rewards = new RewardBus();
  const catalog = options.progress?.catalog ?? options.catalog ?? STARTER_CURRICULUM;
  const progress = options.progress ?? new ProgressStore({
    storage: options.storage ?? learnLocalStorage,
    catalog,
    rewards,
    now: options.now,
    id: options.id,
  });
  const session = new SessionTimer(undefined, sessionLimitSec(options.sessionMinutes));
  return {
    catalog,
    progress,
    rewards,
    session,
    song: lessonSong,
    score: lessonScore,
    rate: rateAttempt,
    tempo: startTempo,
    call: (lesson, playback, bpm) => new CallResponse(playback, lesson, bpm),
  };
}
