import {
  canRedo,
  canUndo,
  pushHistory,
  redoHistory,
  seedHistory,
  undoHistory,
  type History,
} from "../editor/history";
import { applyAutoSticking } from "./chartIo";
import {
  DEFAULT_VELOCITY,
  GHOST_VELOCITY,
  STRONG_VELOCITY,
  chartBarCount,
  cloneChart,
  emptyChart,
  type BarSubdivision,
  type SongChart,
  type SongChartNote,
  type StudioVoiceId,
} from "./types";
import { beatFromStep as beatFromBarStep, stepFromBeat as stepFromBarBeat, stepsForBar, timeSecAt } from "./timing";
import type { Hand } from "../types/score";

export type EditorHistory = History<SongChart>;

export function seedEditorHistory(chart: SongChart = emptyChart()): EditorHistory {
  return seedHistory(cloneChart(chart));
}

export function commitChart(history: EditorHistory, next: SongChart): EditorHistory {
  return pushHistory(history, cloneChart(next));
}

export function undoChart(history: EditorHistory): EditorHistory {
  return undoHistory(history);
}

export function redoChart(history: EditorHistory): EditorHistory {
  return redoHistory(history);
}

export { canRedo, canUndo };

export function beatFromStep(step: number, chart?: SongChart, bar = 0): number {
  if (!chart) return Math.round((step / 4) * 1000) / 1000;
  return beatFromBarStep(step, chart, bar);
}

export function stepFromBeat(beat: number, chart?: SongChart, bar = 0): number {
  if (!chart) return Math.round(beat * 4);
  return stepFromBarBeat(beat, chart, bar);
}

function sameCell(chart: SongChart, note: SongChartNote, bar: number, step: number, voice: StudioVoiceId): boolean {
  return note.bar === bar && note.voice === voice && stepFromBeat(note.beat, chart, bar) === step;
}

function retimeNotes(chart: SongChart): SongChart {
  const notes = chart.notes
    .map((note) => ({
      ...note,
      timeSec: timeSecAt(chart, note.bar, note.beat),
    }))
    .sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.voice.localeCompare(b.voice));
  return { ...chart, notes };
}

function withNotes(chart: SongChart, notes: SongChartNote[]): SongChart {
  return retimeNotes({ ...cloneChart(chart), notes });
}

export function findNote(chart: SongChart, bar: number, step: number, voice: StudioVoiceId): SongChartNote | undefined {
  return chart.notes.find((note) => sameCell(chart, note, bar, step, voice));
}

export function addNote(
  chart: SongChart,
  bar: number,
  step: number,
  voice: StudioVoiceId,
  velocity = DEFAULT_VELOCITY,
): SongChart {
  if (findNote(chart, bar, step, voice)) return chart;
  const note: SongChartNote = {
    timeSec: 0,
    bar,
    beat: beatFromStep(step, chart, bar),
    voice,
    velocity,
  };
  return withNotes(chart, [...chart.notes, note]);
}

export function removeNote(chart: SongChart, bar: number, step: number, voice: StudioVoiceId): SongChart {
  return withNotes(
    chart,
    chart.notes.filter((note) => !sameCell(chart, note, bar, step, voice)),
  );
}

export function toggleNote(chart: SongChart, bar: number, step: number, voice: StudioVoiceId): SongChart {
  return findNote(chart, bar, step, voice) ? removeNote(chart, bar, step, voice) : addNote(chart, bar, step, voice);
}

export function cycleNoteVelocity(chart: SongChart, bar: number, step: number, voice: StudioVoiceId): SongChart {
  const current = findNote(chart, bar, step, voice);
  if (!current) return addNote(chart, bar, step, voice, DEFAULT_VELOCITY);
  const nextVel =
    current.velocity >= STRONG_VELOCITY - 5
      ? GHOST_VELOCITY
      : current.velocity >= DEFAULT_VELOCITY - 5
        ? STRONG_VELOCITY
        : DEFAULT_VELOCITY;
  return withNotes(
    chart,
    chart.notes.map((note) => (sameCell(chart, note, bar, step, voice) ? { ...note, velocity: nextVel } : note)),
  );
}

export function addBar(chart: SongChart, afterBar?: number): SongChart {
  const count = chartBarCount(chart);
  const insertAt = afterBar == null ? count : Math.min(count, Math.max(0, afterBar + 1));
  const notes = chart.notes.map((note) => (note.bar >= insertAt ? { ...note, bar: note.bar + 1 } : note));
  const sections = chart.sections.map((section) => ({
    ...section,
    startBar: section.startBar >= insertAt ? section.startBar + 1 : section.startBar,
    endBar: section.endBar >= insertAt ? section.endBar + 1 : section.endBar,
  }));
  const shift = <T extends { bar: number }>(list: T[] | undefined) =>
    list?.map((item) => (item.bar >= insertAt ? { ...item, bar: item.bar + 1 } : item));
  const extended = sections.length
    ? sections.map((section, index) =>
        index === sections.length - 1 ? { ...section, endBar: Math.max(section.endBar, insertAt) } : section,
      )
    : [{ id: "sec_main", name: "Música", startBar: 0, endBar: insertAt }];
  return retimeNotes({
    ...cloneChart(chart),
    notes,
    sections: extended,
    meters: shift(chart.meters),
    tempos: shift(chart.tempos),
    subdivisions: shift(chart.subdivisions),
  });
}

export function duplicateBar(chart: SongChart, bar: number): SongChart {
  const expanded = addBar(chart, bar);
  const copies = chart.notes
    .filter((note) => note.bar === bar)
    .map((note) => ({ ...note, bar: bar + 1, id: undefined }));
  const copyChange = <T extends { bar: number }>(list: T[] | undefined) => {
    const source = list?.find((item) => item.bar === bar);
    if (!source) return list;
    return [...(list ?? []).filter((item) => item.bar !== bar + 1), { ...source, bar: bar + 1 }];
  };
  return withNotes(
    {
      ...expanded,
      meters: copyChange(expanded.meters),
      tempos: copyChange(expanded.tempos),
      subdivisions: copyChange(expanded.subdivisions),
    },
    [...expanded.notes.filter((note) => note.bar !== bar + 1), ...copies],
  );
}

export function clearBar(chart: SongChart, bar: number): SongChart {
  return withNotes(
    chart,
    chart.notes.filter((note) => note.bar !== bar),
  );
}

export function removeBar(chart: SongChart, bar: number): SongChart {
  const count = chartBarCount(chart);
  if (count <= 1) return clearBar(chart, 0);
  const notes = chart.notes
    .filter((note) => note.bar !== bar)
    .map((note) => (note.bar > bar ? { ...note, bar: note.bar - 1 } : note));
  const sections = chart.sections
    .map((section) => {
      let startBar = section.startBar;
      let endBar = section.endBar;
      if (startBar > bar) startBar -= 1;
      if (endBar >= bar) endBar = Math.max(startBar, endBar - 1);
      return { ...section, startBar, endBar };
    })
    .filter((section) => section.startBar <= section.endBar);
  const shiftBack = <T extends { bar: number }>(list: T[] | undefined) =>
    list
      ?.filter((item) => item.bar !== bar)
      .map((item) => (item.bar > bar ? { ...item, bar: item.bar - 1 } : item));
  return retimeNotes({
    ...cloneChart(chart),
    notes,
    sections: sections.length ? sections : [{ id: "sec_main", name: "Música", startBar: 0, endBar: 0 }],
    meters: shiftBack(chart.meters),
    tempos: shiftBack(chart.tempos),
    subdivisions: shiftBack(chart.subdivisions),
  });
}

export function setChartMeta(
  chart: SongChart,
  patch: Partial<Pick<SongChart, "title" | "artist" | "bpm" | "timeSignature">>,
): SongChart {
  const next = cloneChart(chart);
  if (patch.title != null) next.title = patch.title;
  if (patch.artist != null) next.artist = patch.artist;
  if (patch.bpm != null) next.bpm = patch.bpm;
  if (patch.timeSignature) next.timeSignature = [patch.timeSignature[0], patch.timeSignature[1]];
  return retimeNotes(next);
}

export function upsertSection(chart: SongChart, bar: number, name: string): SongChart {
  const next = cloneChart(chart);
  const trimmed = name.trim() || "Seção";
  const existing = next.sections.find((section) => bar >= section.startBar && bar <= section.endBar);
  if (existing && existing.startBar === bar) {
    existing.name = trimmed;
    return next;
  }
  const id = `sec_${bar}_${trimmed.toLowerCase().replace(/\s+/g, "_")}`;
  const kept = next.sections.flatMap((section) => {
    if (bar > section.startBar && bar <= section.endBar) {
      return [
        { ...section, endBar: bar - 1 },
        { id, name: trimmed, type: "groove", startBar: bar, endBar: section.endBar },
      ];
    }
    if (section.startBar === bar) return [{ ...section, name: trimmed }];
    return [section];
  });
  if (!kept.some((section) => section.startBar === bar)) {
    kept.push({ id, name: trimmed, type: "groove", startBar: bar, endBar: bar });
  }
  kept.sort((a, b) => a.startBar - b.startBar);
  next.sections = kept;
  return next;
}

export function autoStickChart(chart: SongChart): SongChart {
  return applyAutoSticking(chart);
}

export function setManualHand(
  chart: SongChart,
  bar: number,
  step: number,
  voice: StudioVoiceId,
  hand: Hand,
): SongChart {
  if (voice === "kick") return chart;
  const current = findNote(chart, bar, step, voice);
  if (!current) {
    const added = addNote(chart, bar, step, voice);
    return setManualHand(added, bar, step, voice, hand);
  }
  return withNotes(
    chart,
    chart.notes.map((note) =>
      sameCell(chart, note, bar, step, voice) ? { ...note, hand, graceHand: note.graceHand } : note,
    ),
  );
}

export function cycleManualHand(chart: SongChart, bar: number, step: number, voice: StudioVoiceId): SongChart {
  if (voice === "kick") return chart;
  const current = findNote(chart, bar, step, voice);
  const next: Hand = current?.hand === "R" ? "L" : "R";
  return setManualHand(chart, bar, step, voice, next);
}

export function toggleFlam(chart: SongChart, bar: number, step: number, voice: StudioVoiceId): SongChart {
  if (voice === "kick") return chart;
  const current = findNote(chart, bar, step, voice);
  if (!current) {
    const added = addNote(chart, bar, step, voice);
    return toggleFlam(added, bar, step, voice);
  }
  return withNotes(
    chart,
    chart.notes.map((note) => {
      if (!sameCell(chart, note, bar, step, voice)) return note;
      if (note.graceHand) {
        const copy = { ...note };
        delete copy.graceHand;
        return copy;
      }
      const grace: Hand = note.hand === "R" ? "L" : "R";
      return { ...note, hand: note.hand ?? "R", graceHand: grace };
    }),
  );
}

function upsertChange<T extends { bar: number }>(list: T[] | undefined, next: T): T[] {
  const kept = (list ?? []).filter((item) => item.bar !== next.bar);
  kept.push(next);
  kept.sort((a, b) => a.bar - b.bar);
  return kept;
}

export function setBarMeter(chart: SongChart, bar: number, numerator: number, denominator: number): SongChart {
  const next = cloneChart(chart);
  if (bar <= 0) next.timeSignature = [numerator, denominator];
  next.meters = upsertChange(next.meters, { bar, numerator, denominator });
  return retimeNotes(next);
}

export function setBarBpm(chart: SongChart, bar: number, bpm: number): SongChart {
  const next = cloneChart(chart);
  const safe = Math.max(30, Math.min(260, Math.round(bpm)));
  if (bar <= 0) next.bpm = safe;
  next.tempos = upsertChange(next.tempos, { bar, bpm: safe });
  return retimeNotes(next);
}

export function setBarSubdivision(chart: SongChart, bar: number, subdivision: BarSubdivision): SongChart {
  const next = cloneChart(chart);
  next.subdivisions = upsertChange(next.subdivisions, { bar, subdivision });
  return next;
}

export function gridSize(chart: SongChart, bar = 0): { bars: number; steps: number } {
  return { bars: chartBarCount(chart), steps: stepsForBar(chart, bar) };
}
