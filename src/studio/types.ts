import type { Hand } from "../types/score";
import type { HighwayVoiceId } from "../theme/types";
import { CANONICAL_HIGHWAY_VOICES } from "../theme/types";

/** Canonical Chart JSON v1.0 voice ids used by the 3D/2D highway (9 voices). */
export const STUDIO_VOICES = CANONICAL_HIGHWAY_VOICES;
export type StudioVoiceId = HighwayVoiceId;

export const CHART_VERSION = "1.0" as const;
export const MIN_BPM = 30;
export const MAX_BPM = 260;
export const MIN_VELOCITY = 1;
export const MAX_VELOCITY = 127;
export const DEFAULT_VELOCITY = 100;
export const STRONG_VELOCITY = 120;
export const GHOST_VELOCITY = 60;

export type SongVisibility = "private" | "public";
export type SongOrigin = "composed" | "recorded" | "adjusted" | "imported";

export type SongChartNote = {
  id?: string;
  timeSec: number;
  bar: number;
  beat: number;
  voice: StudioVoiceId;
  velocity: number;
  sectionId?: string;
  /** Canonical sticking. Present only on hand voices — never on `kick`. */
  hand?: Hand;
  /** Grace-note hand for a flam. Never set on `kick`. */
  graceHand?: Hand;
};

export type BarSubdivision = "sixteenth" | "triplet";

export type BarMeterChange = {
  bar: number;
  numerator: number;
  denominator: number;
};

export type BarTempoChange = {
  bar: number;
  bpm: number;
};

export type BarSubdivisionChange = {
  bar: number;
  subdivision: BarSubdivision;
};

export const METER_PRESETS: ReadonlyArray<readonly [number, number]> = [
  [4, 4],
  [3, 4],
  [2, 4],
  [5, 4],
  [6, 8],
  [7, 4],
  [7, 8],
  [12, 8],
];

export type SongChartSection = {
  id: string;
  name: string;
  type?: string;
  startBar: number;
  endBar: number;
  patternLengthBars?: number;
};

export type SongChartAudio = {
  drumlessUrl?: string | null;
  fullMixUrl?: string | null;
  offsetSec?: number;
};

/**
 * Canonical Chart JSON v1.0 used by official studio songs and the Estúdio module.
 * Compatible with the playback/score engine via `chartToSong` / `chartToScore`.
 */
export type SongChart = {
  version: typeof CHART_VERSION;
  title: string;
  artist: string;
  bpm: number;
  timeSignature: [number, number];
  audio?: SongChartAudio;
  sections: SongChartSection[];
  notes: SongChartNote[];
  /** Optional mid-song meter changes. Bar 0 falls back to `timeSignature`. */
  meters?: BarMeterChange[];
  /** Optional mid-song tempo changes. Bar 0 falls back to `bpm`. */
  tempos?: BarTempoChange[];
  /** Optional per-bar grid subdivision. Defaults to sixteenths. */
  subdivisions?: BarSubdivisionChange[];
};

export type CustomSongRecord = {
  id: string;
  ownerProfileId: string;
  ownerNameSnapshot: string;
  visibility: SongVisibility;
  origin: SongOrigin;
  sourceSongId?: string;
  sourceOwnerNameSnapshot?: string;
  createdAt: number;
  updatedAt: number;
  chart: SongChart;
};

export type StudioProfile = {
  id: string;
  name: string;
  experienceMode?: "kids" | "adult";
  themeId?: string;
};

/** Official/built-in song or a custom record, unified for permission checks. */
export type PermissionSong = {
  id: string;
  official: boolean;
  ownerProfileId: string | null;
  visibility: SongVisibility;
};

export type LibraryFilter = "all" | "mine" | "adjusted" | "public-others";

export type LibrarySong = PermissionSong & {
  title: string;
  artist: string;
  bpm: number;
  barCount: number;
  ownerName: string;
  origin?: SongOrigin;
  sourceSongId?: string;
  sourceOwnerNameSnapshot?: string;
  sourceTitle?: string;
  chart: SongChart;
  record?: CustomSongRecord;
};

export type ChartParseResult =
  | { ok: true; chart: SongChart }
  | { ok: false; errors: string[] };

export const ORIGIN_LABELS: Readonly<Record<SongOrigin, string>> = {
  composed: "Própria",
  recorded: "Gravada",
  adjusted: "Ajustada",
  imported: "Importada",
};

export const SECTION_PRESETS = ["Intro", "Verso", "Refrão", "Virada", "Solo", "Final"] as const;

export const VOICE_LABELS: Readonly<Record<StudioVoiceId, string>> = {
  kick: "Bumbo",
  snare: "Caixa",
  hihat_closed: "Chimbal",
  hihat_open: "Chimbal aberto",
  tom_high: "Tom agudo",
  tom_mid: "Tom médio",
  tom_floor: "Surdo",
  ride: "Ride",
  crash: "Crash",
};

export function isStudioVoice(value: unknown): value is StudioVoiceId {
  return typeof value === "string" && (STUDIO_VOICES as readonly string[]).includes(value);
}

export function isSongVisibility(value: unknown): value is SongVisibility {
  return value === "private" || value === "public";
}

export function isSongOrigin(value: unknown): value is SongOrigin {
  return value === "composed" || value === "recorded" || value === "adjusted" || value === "imported";
}

export function beatsPerBar(timeSignature: readonly [number, number] | readonly number[]): number {
  const numerator = timeSignature[0] || 4;
  const denominator = timeSignature[1] || 4;
  return numerator * (4 / denominator);
}

export function stepsPerBar(timeSignature: readonly [number, number] | readonly number[]): number {
  return Math.max(1, Math.round(beatsPerBar(timeSignature) * 4));
}

export function chartBarCount(chart: SongChart): number {
  let last = 0;
  for (const note of chart.notes) last = Math.max(last, note.bar);
  for (const section of chart.sections) last = Math.max(last, section.endBar);
  return Math.max(1, last + 1);
}

export function newSongId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyChart(title = "Nova música"): SongChart {
  return {
    version: CHART_VERSION,
    title,
    artist: "",
    bpm: 100,
    timeSignature: [4, 4],
    sections: [{ id: "sec_intro", name: "Intro", type: "groove", startBar: 0, endBar: 0 }],
    notes: [],
  };
}

export function cloneChart(chart: SongChart): SongChart {
  return {
    version: CHART_VERSION,
    title: chart.title,
    artist: chart.artist,
    bpm: chart.bpm,
    timeSignature: [chart.timeSignature[0], chart.timeSignature[1]],
    audio: chart.audio
      ? {
          drumlessUrl: chart.audio.drumlessUrl ?? null,
          fullMixUrl: chart.audio.fullMixUrl ?? null,
          offsetSec: chart.audio.offsetSec,
        }
      : undefined,
    sections: chart.sections.map((section) => ({ ...section })),
    notes: chart.notes.map((note) => ({ ...note })),
    meters: chart.meters?.map((item) => ({ ...item })),
    tempos: chart.tempos?.map((item) => ({ ...item })),
    subdivisions: chart.subdivisions?.map((item) => ({ ...item })),
  };
}

export function toPermissionSong(song: LibrarySong | CustomSongRecord | PermissionSong): PermissionSong {
  if ("official" in song) {
    return {
      id: song.id,
      official: song.official,
      ownerProfileId: song.ownerProfileId,
      visibility: song.visibility,
    };
  }
  return {
    id: song.id,
    official: false,
    ownerProfileId: song.ownerProfileId,
    visibility: song.visibility,
  };
}
