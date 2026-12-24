import type { AudioClock } from "../audio/AudioClock";
import type { Synth } from "../audio/Synth";
import type { StemMixer } from "../audio/StemMixer";
import type { HitJudge } from "../judge/HitJudge";
import type { ScoreLoop } from "../score/ScoreLoop";
import { CountInGate } from "../train/CountInGate";
import {
  countInBeatsPerBar,
  countInClicks,
  countInSpanBeats,
  type CountInStyle,
  type CountInView,
} from "../train/countIn";

export type CountHost = {
  clock: AudioClock;
  synth: Synth;
  stems: StemMixer;
  loop: ScoreLoop;
  judge: HitJudge;
  gate: CountInGate;
  leadParked: boolean;
  phraseAnchor: number | null;
  finished: boolean;
};

export type CountResult = {
  error: string | null;
  leadParked: boolean;
  phraseAnchor: number | null;
  finished: boolean;
};

/**
 * Build and arm the stick count-off. The click list is `countInClicks`;
 * each click is placed with the audio clock, not a timer.
 */
export async function conductCountIn(host: CountHost, emit: () => void): Promise<CountResult> {
  const { clock, synth, stems, loop, judge, gate } = host;
  let leadParked = host.leadParked;
  let phraseAnchor = host.phraseAnchor;
  let finished = host.finished;
  const ctx = clock.ensure();
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      gate.stopCounting();
      return { error: "O navegador bloqueou o áudio. Clique em Play outra vez.", leadParked, phraseAnchor, finished };
    }
  }
  if (ctx.state !== "running") {
    gate.stopCounting();
    return { error: "O navegador bloqueou o áudio. Clique em Play outra vez.", leadParked, phraseAnchor, finished };
  }
  const beats = countInBeatsPerBar(clock.beatsPerBar);
  const span = countInSpanBeats(beats, gate.style);
  if (span <= 0) {
    leadParked = false;
    await clock.play();
    emit();
    return { error: stems.playbackError, leadParked, phraseAnchor, finished };
  }
  const songBeat = leadParked && phraseAnchor != null ? phraseAnchor : clock.pausedBeats;
  leadParked = false;
  phraseAnchor = null;
  const lead = songBeat - span;
  const startBar = Math.max(0, Math.floor(songBeat / Math.max(1, clock.beatsPerBar)));
  synth.cancelSticks();
  clock.cueBeat(lead);
  loop.resetQueue(startBar);
  judge.reset();
  loop.ensureFuture(lead);
  gate.counting = true;
  finished = false;
  clock.silentBeforeBeat = songBeat;
  const started = await clock.play();
  if (!started) {
    gate.stopCounting();
    clock.silentBeforeBeat = null;
    emit();
    return { error: "O navegador bloqueou o áudio. Clique em Play outra vez.", leadParked, phraseAnchor, finished };
  }
  const origin = clock.timeForBeat(lead);
  const beatSec = clock.timeForBeat(lead + 1) - origin;
  const clicks = countInClicks(beats, gate.style).map((click) => ({
    ...click,
    when: clock.timeForBeat(lead + click.beat),
  }));
  for (const click of clicks) synth.stick(click.when, click.accent);
  const view: CountInView = {
    clicks,
    origin,
    beatSec,
    downbeat: clock.timeForBeat(songBeat),
    spanBeats: span,
    beatsPerBar: beats,
    style: gate.style === "simple" ? "simple" : "classic",
  };
  gate.arm(view);
  emit();
  return { error: stems.playbackError, leadParked, phraseAnchor, finished };
}

export function countInLeadMs(beatsPerBar: number, style: CountInStyle, bpm: number): number {
  const span = countInSpanBeats(beatsPerBar, style);
  const tempo = bpm > 0 ? bpm : 60;
  return (span * 60_000) / tempo;
}
