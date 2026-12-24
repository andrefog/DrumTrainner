import type { WaitPassage } from "../engine/waitPassage";
import { inferAutoSticking, isFootPiece } from "../notation/sticking";
import { scoreById } from "../score/catalog";
import type { Song } from "../song/types";
import type { ExperienceMode } from "../theme/types";
import type { Score } from "../types/score";
import { officialSongById } from "./catalog";
import { passageToChart, scoreToChart, songToChart } from "./chartConvert";
import { bpmForBar, meterForBar, timeSecAt } from "./timing";
import {
  CHART_VERSION,
  MAX_BPM,
  MIN_BPM,
  chartBarCount,
  cloneChart,
  type BarMeterChange,
  type BarSubdivisionChange,
  type BarTempoChange,
  type CustomSongRecord,
  type LibrarySong,
  type SongChart,
  type SongChartNote,
  type SongChartSection,
} from "./types";

function clampBpm(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 120;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)));
}

export type SliceChartOptions = {
  title?: string;
};

/** 1-based PT-BR bar range label (e.g. "Comp. 1–6" or "Comp. 3"). */
export function formatExcerptRange(startBar: number, endBar: number): string {
  const from = Math.max(0, Math.floor(Math.min(startBar, endBar)));
  const to = Math.max(from, Math.floor(Math.max(startBar, endBar)));
  const first = from + 1;
  const last = to + 1;
  return first === last ? `Comp. ${first}` : `Comp. ${first}–${last}`;
}

/**
 * Pure non-mutating bar slice for an excerpt `[startBar, endBar]` (0-based inclusive):
 * - Reindexes bars to `0 .. (endBar - startBar)` (displayed as bar 1..N)
 * - Recalculates `timeSec` monotonically starting from `0.0s`
 * - Adjusts sections, mid-song tempos, meters, and subdivisions to the excerpt
 * - Preserves `velocity`, `graceHand` (flam), and `hand`; runs auto R/L only for hand notes missing `hand` (never on `kick`)
 * - Detaches/clears full-song audio URLs so audio never plays out of sync over a shifted excerpt
 */
export function sliceChartByBars(
  chart: SongChart,
  startBar: number,
  endBar: number,
  options?: SliceChartOptions,
): SongChart {
  const totalBars = chartBarCount(chart);
  const rawMin = Math.min(startBar, endBar);
  const rawMax = Math.max(startBar, endBar);
  const from = Math.max(0, Math.min(totalBars - 1, Math.floor(rawMin)));
  const to = Math.max(from, Math.min(totalBars - 1, Math.floor(rawMax)));
  const barCount = to - from + 1;
  const rangeLabel = formatExcerptRange(from, to);

  const initialBpm = clampBpm(bpmForBar(chart, from));
  const initialMeter = meterForBar(chart, from);

  const tempos: BarTempoChange[] = (chart.tempos ?? [])
    .filter((item) => item.bar > from && item.bar <= to)
    .map((item) => ({ bar: item.bar - from, bpm: clampBpm(item.bpm) }))
    .sort((a, b) => a.bar - b.bar);

  const meters: BarMeterChange[] = (chart.meters ?? [])
    .filter((item) => item.bar > from && item.bar <= to)
    .map((item) => ({
      bar: item.bar - from,
      numerator: item.numerator,
      denominator: item.denominator,
    }))
    .sort((a, b) => a.bar - b.bar);

  const subdivisions: BarSubdivisionChange[] = (chart.subdivisions ?? [])
    .filter((item) => item.bar >= from && item.bar <= to)
    .map((item) => ({ bar: item.bar - from, subdivision: item.subdivision }))
    .sort((a, b) => a.bar - b.bar);

  const sections: SongChartSection[] = [];
  for (const section of chart.sections) {
    if (section.endBar < from || section.startBar > to) continue;
    sections.push({
      ...section,
      name: section.name.trim() || rangeLabel,
      startBar: Math.max(section.startBar, from) - from,
      endBar: Math.min(section.endBar, to) - from,
    });
  }
  sections.sort((a, b) => a.startBar - b.startBar || a.endBar - b.endBar);
  if (sections.length === 0) {
    sections.push({
      id: "sec_excerpt",
      name: rangeLabel,
      type: "groove",
      startBar: 0,
      endBar: barCount - 1,
    });
  } else {
    const lastSection = sections[sections.length - 1];
    if (lastSection && lastSection.endBar < barCount - 1) {
      lastSection.endBar = barCount - 1;
    }
    const firstSection = sections[0];
    if (firstSection && firstSection.startBar > 0) {
      firstSection.startBar = 0;
    }
  }

  const baseTitle = (chart.title || "Música").trim();
  const title = options?.title ?? `${baseTitle} (${rangeLabel})`;

  const rawNotes: SongChartNote[] = chart.notes
    .filter((note) => note.bar >= from && note.bar <= to)
    .map((note, index) => {
      const foot = isFootPiece(note.voice) || note.voice === "kick";
      const out: SongChartNote = {
        id: note.id ?? `slice-${index}`,
        timeSec: 0,
        bar: note.bar - from,
        beat: Math.max(0, note.beat),
        voice: note.voice,
        velocity: Math.max(1, Math.min(127, Math.round(note.velocity || 100))),
      };
      if (note.sectionId) out.sectionId = note.sectionId;
      if (!foot && (note.hand === "R" || note.hand === "L")) out.hand = note.hand;
      if (!foot && (note.graceHand === "R" || note.graceHand === "L")) out.graceHand = note.graceHand;
      return out;
    })
    .sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.voice.localeCompare(b.voice));

  // Only invoke the R/L solver when at least one hand note is missing `hand`; preserve existing hands and never tag `kick`.
  const needsHandSolve = rawNotes.some(
    (note) => !isFootPiece(note.voice) && note.voice !== "kick" && note.hand == null,
  );
  const solvedNotes: SongChartNote[] = needsHandSolve
    ? inferAutoSticking(
        rawNotes.map((note) => ({
          bar: note.bar,
          t: note.beat,
          piece: note.voice,
          vel: note.velocity,
          hand: note.hand,
          graceHand: note.graceHand,
        })),
        { bpm: initialBpm, beatsPerBar: initialMeter[0] * (4 / initialMeter[1]) },
      ).map((solved, index) => {
        const original = rawNotes[index]!;
        const foot = isFootPiece(original.voice) || original.voice === "kick";
        const out: SongChartNote = { ...original };
        if (foot) {
          delete out.hand;
          delete out.graceHand;
        } else if (!out.hand && (solved.hand === "R" || solved.hand === "L")) {
          out.hand = solved.hand;
        }
        return out;
      })
    : rawNotes;

  const draft: SongChart = {
    version: CHART_VERSION,
    title,
    artist: chart.artist,
    bpm: initialBpm,
    timeSignature: [initialMeter[0], initialMeter[1]],
    sections,
    notes: [],
    ...(tempos.length ? { tempos } : {}),
    ...(meters.length ? { meters } : {}),
    ...(subdivisions.length ? { subdivisions } : {}),
  };

  let prevTimeSec = 0;
  draft.notes = solvedNotes.map((note) => {
    const computed = Math.max(0, timeSecAt(draft, note.bar, note.beat));
    const monotonic = computed < prevTimeSec ? prevTimeSec : computed;
    prevTimeSec = monotonic;
    return { ...note, timeSec: monotonic };
  });

  return draft;
}

export type EditInStudioEntryDecision =
  | { action: "prompt-scope"; startBar: number; endBar: number }
  | { action: "open-full" };

/**
 * Decides whether clicking `Editar no Estúdio` should ask the user for scope
 * (excerpt vs. full song) or jump directly to the full song.
 */
export function decideEditInStudioEntry(
  selection: { start: number; end: number } | null | undefined,
): EditInStudioEntryDecision {
  if (!selection) return { action: "open-full" };
  const startBar = Math.max(0, Math.floor(Math.min(selection.start, selection.end)));
  const endBar = Math.max(startBar, Math.floor(Math.max(selection.start, selection.end)));
  return { action: "prompt-scope", startBar, endBar };
}

export type ActiveSongSourceInput = {
  studioSong?: LibrarySong | null;
  song?: Song | null;
  score?: Score | null;
  presetId?: string | null;
  fallbackPassage?: WaitPassage | null;
  experienceMode?: ExperienceMode;
  extraStageUnlocked?: boolean;
  sourceSongId?: string;
};

export type ResolvedActiveSongSource = {
  chart: SongChart;
  title: string;
  artist: string;
  displayTitle: string;
  sourceSongId?: string;
  sourceOwnerNameSnapshot?: string;
  sourceAuthorLabel: string;
  ownedRecord?: CustomSongRecord | null;
};

/**
 * Resolves the currently active song in memory (custom Studio chart, external/Chorus Encore song,
 * local file, official preset, or standalone training passage) without relying solely on fixed IDs.
 */
export function resolveActiveStudioSource(input: ActiveSongSourceInput): ResolvedActiveSongSource | null {
  if (input.studioSong) {
    const song = input.studioSong;
    const chart = cloneChart(song.chart);
    const displayTitle = chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
    return {
      chart,
      title: chart.title,
      artist: chart.artist,
      displayTitle,
      sourceSongId: song.id,
      sourceOwnerNameSnapshot: song.official ? undefined : song.ownerName,
      sourceAuthorLabel: song.official ? "a música oficial" : song.ownerName || "outro perfil",
      ownedRecord: song.record ?? null,
    };
  }

  if (input.song) {
    const chart = songToChart(input.song);
    const displayTitle = chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
    return {
      chart,
      title: chart.title,
      artist: chart.artist,
      displayTitle,
      sourceSongId: input.sourceSongId ?? `song:${displayTitle}`,
      sourceAuthorLabel: input.song.source?.charter || chart.artist || "a música carregada",
    };
  }

  if (input.score) {
    const chart = scoreToChart(input.score);
    const displayTitle = chart.artist ? `${chart.artist} — ${chart.title}` : chart.title;
    return {
      chart,
      title: chart.title,
      artist: chart.artist,
      displayTitle,
      sourceSongId: input.sourceSongId ?? (input.presetId ? `preset:${input.presetId}` : `score:${chart.title}`),
      sourceAuthorLabel: input.presetId ? "a música oficial" : "a música carregada",
    };
  }

  if (input.presetId) {
    const official = officialSongById(
      `preset:${input.presetId}`,
      input.experienceMode ?? "adult",
      Boolean(input.extraStageUnlocked),
    );
    if (official) {
      const chart = cloneChart(official.chart);
      return {
        chart,
        title: chart.title,
        artist: chart.artist,
        displayTitle: chart.title,
        sourceSongId: official.id,
        sourceAuthorLabel: "a música oficial",
      };
    }
    const preset = scoreById(input.presetId);
    if (preset) {
      const chart = scoreToChart(preset);
      return {
        chart,
        title: chart.title,
        artist: chart.artist,
        displayTitle: chart.title,
        sourceSongId: `preset:${input.presetId}`,
        sourceAuthorLabel: "a música oficial",
      };
    }
  }

  if (input.fallbackPassage) {
    const chart = passageToChart(input.fallbackPassage);
    return {
      chart,
      title: chart.title,
      artist: "",
      displayTitle: chart.title,
      sourceSongId: input.sourceSongId ?? `practice:${input.fallbackPassage.title}`,
      sourceAuthorLabel: "o treino atual",
    };
  }

  return null;
}
