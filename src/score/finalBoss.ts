import { resolvePublicAssetUrl } from "../audio/startScreenTheme";
import type { SessionSummary } from "../judge/scoring";
import { isFootPiece } from "../notation/sticking";
import type { LaneId, NoteFlags, Song, SongNote, SongSection } from "../song/types";
import { parseSong } from "../song/validate";
import { getThemeById, type ExperienceMode, type ThemeId } from "../theme/themes";
import type { ScoreAudio } from "../types/score";
import apexAdultRaw from "./charts/apex-adult.json";
import apexKidsRaw from "./charts/apex-kids.json";
import sunriseAdultRaw from "./charts/sunrise-adult.json";
import sunriseKidsRaw from "./charts/sunrise-kids.json";

export const FINAL_BOSS_ID = "final-boss-sunrise-over-the-tarmac";
export const FINAL_BOSS_TITLE = "Sunrise Over the Tarmac";
export const FINAL_BOSS_BPM = 120;
export const FINAL_BOSS_DRUMLESS_PATH = "audio/sunrise-drumless.mp3";
export const FINAL_BOSS_FULL_PATH = "audio/theme-start.mp3";

export const EXTRA_STAGE_ID = "extra-stage-apex-strike";
export const EXTRA_STAGE_TITLE = "Apex Strike";
export const EXTRA_STAGE_BPM = 120;
export const EXTRA_STAGE_DRUMLESS_PATH = "audio/apex-strike-drumless.mp3";
export const EXTRA_STAGE_FULL_PATH = "audio/apex-strike-full.mp3";

export const FINAL_BOSS_DRUMLESS_URL = resolvePublicAssetUrl(FINAL_BOSS_DRUMLESS_PATH);
export const FINAL_BOSS_FULL_URL = resolvePublicAssetUrl(FINAL_BOSS_FULL_PATH);
export const EXTRA_STAGE_DRUMLESS_URL = resolvePublicAssetUrl(EXTRA_STAGE_DRUMLESS_PATH);
export const EXTRA_STAGE_FULL_URL = resolvePublicAssetUrl(EXTRA_STAGE_FULL_PATH);

export type StudioChartNote = {
  id?: string;
  timeSec: number;
  bar: number;
  beat: number;
  voice: string;
  velocity: number;
  sectionId?: string;
  hand?: string;
};

export type StudioChartSection = {
  id: string;
  name: string;
  type?: string;
  startBar: number;
  endBar: number;
  patternLengthBars?: number;
};

export type StudioChartJson = {
  version: string;
  title: string;
  artist: string;
  bpm: number;
  timeSignature: readonly number[];
  audio: {
    drumlessUrl: string;
    fullMixUrl: string;
    offsetSec: number;
  };
  sections: StudioChartSection[];
  notes: StudioChartNote[];
};

const RESOLUTION = 480;

function voiceToLaneAndFlags(voice: string): { lane: LaneId; flags?: NoteFlags } {
  switch (voice) {
    case "kick":
      return { lane: "kick" };
    case "snare":
      return { lane: "snare" };
    case "hihat_closed":
      return { lane: "hihat", flags: { cymbal: true } };
    case "hihat_open":
      return { lane: "hihat", flags: { cymbal: true, open: true } };
    case "hihat_pedal":
      return { lane: "hihat", flags: { cymbal: true, pedal: true } };
    case "tom_high":
      return { lane: "tom_a" };
    case "tom_mid":
      return { lane: "tom_m" };
    case "tom_floor":
      return { lane: "surdo" };
    case "ride":
      return { lane: "ride", flags: { cymbal: true } };
    case "crash":
    case "crash_2":
      return { lane: "crash", flags: { cymbal: true } };
    default:
      return { lane: "snare" };
  }
}

/**
 * Pure adapter converting Studio Chart v1.0 JSON (from Downloads) into the app's canonical `Song`,
 * preserving every note, section, calibrated offset, and pre-optimized `hand: 'R' | 'L'`.
 */
export function studioChartToSong(raw: StudioChartJson, difficulty: string): Song {
  const num = raw.timeSignature?.[0] || 4;
  const den = raw.timeSignature?.[1] || 4;
  const bpb = num * (4 / den);
  const offsetSec = Number.isFinite(raw.audio?.offsetSec) ? raw.audio.offsetSec : 0;
  const offsetMs = Math.round(offsetSec * 1000);
  const drumlessUrl = resolvePublicAssetUrl(raw.audio.drumlessUrl);
  const fullMixUrl = resolvePublicAssetUrl(raw.audio.fullMixUrl);

  const notes: SongNote[] = raw.notes
    .map((n) => {
      const { lane, flags } = voiceToLaneAndFlags(n.voice);
      const totalBeats = n.bar * bpb + n.beat;
      const tick = Math.round(totalBeats * RESOLUTION);
      const time = Math.round((n.timeSec + offsetSec) * 1000) / 1000;
      const out: SongNote = {
        tick,
        time,
        lane,
        velocity: Math.max(1, Math.min(127, Math.round(n.velocity || 100))),
      };
      if (flags) out.flags = flags;
      if (!isFootPiece(n.voice) && (n.hand === "R" || n.hand === "L")) {
        out.hand = n.hand;
      }
      return out;
    })
    .sort((a, b) => (a.tick ?? 0) - (b.tick ?? 0) || a.lane.localeCompare(b.lane));

  const sections: SongSection[] = raw.sections.map((sec) => ({
    tick: Math.max(0, Math.round(sec.startBar * bpb * RESOLUTION)),
    name: sec.name,
  }));

  const candidate: Song = {
    version: 1,
    title: raw.title,
    artist: raw.artist,
    resolution: RESOLUTION,
    offsetMs,
    tempo: [{ tick: 0, bpm: raw.bpm }],
    timeSignatures: [{ tick: 0, numerator: num, denominator: den }],
    audio: {
      backing: drumlessUrl,
      no_drums: drumlessUrl,
      mix: fullMixUrl,
    },
    sections,
    notes,
    source: {
      format: "song",
      trackName: "Drums",
      difficulty,
      drumStyle: "pro",
      charter: raw.artist,
    },
  };

  const parsed = parseSong(candidate);
  if (!parsed.ok) {
    throw new Error(`Invalid studio chart (${raw.title}): ${parsed.errors.join("; ")}`);
  }
  return parsed.song;
}

/** Final Boss: Sunrise Over the Tarmac (Adult full + Kids adapted). */
export const FINAL_BOSS_ADULT_SONG: Song = studioChartToSong(sunriseAdultRaw, "expert");
export const FINAL_BOSS_KIDS_SONG: Song = studioChartToSong(sunriseKidsRaw, "easy");

/** Secret Extra Stage: Apex Strike (Adult full + Kids adapted). */
export const EXTRA_STAGE_ADULT_SONG: Song = studioChartToSong(apexAdultRaw, "expert");
export const EXTRA_STAGE_KIDS_SONG: Song = studioChartToSong(apexKidsRaw, "easy");

/** Drumless accompaniment audio routed to the accompaniment bus. */
export const FINAL_BOSS_AUDIO: ScoreAudio = {
  backing: FINAL_BOSS_DRUMLESS_URL,
  drums: null,
};

export const EXTRA_STAGE_AUDIO: ScoreAudio = {
  backing: EXTRA_STAGE_DRUMLESS_URL,
  drums: null,
};

export function finalBossSongForExperienceMode(mode: ExperienceMode): Song {
  return mode === "kids" ? FINAL_BOSS_KIDS_SONG : FINAL_BOSS_ADULT_SONG;
}

export function extraStageSongForExperienceMode(mode: ExperienceMode): Song {
  return mode === "kids" ? EXTRA_STAGE_KIDS_SONG : EXTRA_STAGE_ADULT_SONG;
}

export function finalBossSongForTheme(theme: ThemeId | string): Song {
  return getThemeById(theme).category === "kids" ? FINAL_BOSS_KIDS_SONG : FINAL_BOSS_ADULT_SONG;
}

export function extraStageSongForTheme(theme: ThemeId | string): Song {
  return getThemeById(theme).category === "kids" ? EXTRA_STAGE_KIDS_SONG : EXTRA_STAGE_ADULT_SONG;
}

export function isFinalBossTitle(title: string): boolean {
  return /sunrise over the tarmac|final boss/i.test(title);
}

export function isExtraStageTitle(title: string): boolean {
  return /apex strike|extra stage/i.test(title);
}

/**
 * Pure unlock rule for the secret EXTRA STAGE:
 * Requires a 100% PERFECT clear of the FINAL BOSS (100% accuracy, zero `good` early/late hits,
 * zero `miss`, and every expected note of the chart hit as `perfect`).
 */
export function isPerfectFinalBossClear(
  summary: SessionSummary,
  expectedTotalNotes?: number,
): boolean {
  if (summary.accuracy !== 100) return false;
  if (summary.perfect <= 0) return false;
  if (summary.good !== 0 || (summary.poor ?? 0) !== 0 || summary.miss !== 0) return false;
  if (expectedTotalNotes !== undefined && expectedTotalNotes > 0 && summary.perfect < expectedTotalNotes) {
    return false;
  }
  return true;
}

/**
 * Encourages the mascot's "rock" expression during Drum Solo sections
 * or high combos (>= 16) in the Final Boss or Extra Stage.
 */
export function shouldBoostFinalBossRockMood(params: {
  songTitle: string;
  sectionName: string;
  combo: number;
  playing: boolean;
}): boolean {
  if (!params.playing) return false;
  if (!isFinalBossTitle(params.songTitle) && !isExtraStageTitle(params.songTitle)) return false;
  if (/solo/i.test(params.sectionName)) return true;
  return params.combo >= 16;
}
