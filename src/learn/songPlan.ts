import { barWidthTicks, inferBarCount } from "../editor/meter";
import { emptySong } from "../editor/document";
import { piecesInSong } from "./chart";
import { STAR_RULES } from "./stars";
import type { Lesson } from "./types";
import type { Song, SongNote } from "../song/types";

export type SongStepKind = "groove" | "fill" | "chain" | "song";

export type SongStep = {
  id: string;
  name: string;
  startBar: number;
  barCount: number;
  kind: SongStepKind;
};

const GROOVE_NAMES = ["Groove do verso", "Groove do refrão"];

/** Split a drum chart into grooves, fills, then a chain and the full song. */
export function planSong(song: Song): SongStep[] {
  const total = inferBarCount(song);
  const marked = markerSegments(song, total);
  const musical = marked ?? patternSegments(song, total);
  const steps = musical.length ? musical : [whole(total)];
  if (steps.length >= 2) {
    steps.push({ id: "chain", name: "Juntando as partes", startBar: 0, barCount: total, kind: "chain" });
  }
  steps.push({ id: "song", name: "Música inteira", startBar: 0, barCount: total, kind: "song" });
  return steps;
}

export function stepUnlocked(step: SongStep, steps: readonly SongStep[], stars: Readonly<Record<string, number>>, minStars = 2): boolean {
  const parts = steps.filter((item) => item.kind === "groove" || item.kind === "fill");
  if (step.kind === "groove" || step.kind === "fill") return true;
  if (step.kind === "chain") return parts.every((part) => (stars[part.id] ?? 0) >= minStars);
  const chain = steps.find((item) => item.kind === "chain");
  if (chain) return (stars[chain.id] ?? 0) >= minStars;
  return parts.every((part) => (stars[part.id] ?? 0) >= minStars);
}

export function songForStep(song: Song, step: SongStep, plan: readonly SongStep[]): Song {
  if (step.kind === "song") return grounded(song, song.title);
  if (step.kind === "chain") {
    const parts = plan.filter((item) => item.kind === "groove" || item.kind === "fill");
    return concatenate(song, parts);
  }
  return sliceSong(song, step.startBar, step.barCount, step.name);
}

export function lessonForStep(song: Song, step: SongStep, plan: readonly SongStep[], songKey: string): Lesson {
  const chart = songForStep(song, step, plan);
  const bpm = Math.round(chart.tempo[0]?.bpm ?? song.tempo[0]?.bpm ?? 120);
  const target = step.kind === "chain" ? Math.max(40, Math.round(bpm * 0.85)) : bpm;
  return {
    id: `${songKey}:${step.id}`,
    unitId: "song",
    title: step.name,
    description: step.kind === "song" ? "A música inteira, do começo ao fim." : "Ouça e toque junto.",
    badge: step.kind === "fill" ? "fill" : "groove",
    stickerId: null,
    pieces: piecesInSong(chart),
    bpmMin: Math.max(40, Math.round(bpm * 0.6)),
    bpmTarget: target,
    bars: Math.max(1, step.barCount),
    chart: { kind: "slice", song: chart },
    goal: { minStars: 2, minAccuracy: STAR_RULES[2], passesAtTarget: 1 },
    callAndResponse: true,
    requires: [],
  };
}

function whole(total: number): SongStep {
  return { id: "bar-0", name: "Groove do verso", startBar: 0, barCount: total, kind: "groove" };
}

function patternSegments(song: Song, total: number): SongStep[] {
  const runs = nonEmptyRuns(song, total);
  const seen = new Map<string, number>();
  for (const run of runs) seen.set(run.print, (seen.get(run.print) ?? 0) + 1);
  const grooveName = new Map<string, string>();
  let grooves = 0;
  let fills = 0;
  return runs.map((run) => {
    const repeated = (seen.get(run.print) ?? 0) > 1 || run.bars >= 2;
    const fill = !repeated;
    if (fill) {
      fills += 1;
      return { id: `bar-${run.start}`, name: `Virada ${fills}`, startBar: run.start, barCount: run.bars, kind: "fill" as const };
    }
    let name = grooveName.get(run.print);
    if (!name) {
      name = grooves < GROOVE_NAMES.length ? GROOVE_NAMES[grooves] : `Groove ${grooves + 1}`;
      grooves += 1;
      grooveName.set(run.print, name);
    }
    return { id: `bar-${run.start}`, name, startBar: run.start, barCount: run.bars, kind: "groove" as const };
  });
}

function markerSegments(song: Song, total: number): SongStep[] | null {
  const width = barWidthTicks(song);
  const points: { bar: number; name: string }[] = [];
  for (const section of song.sections ?? []) {
    const name = section.name.replace(/^section\s+/i, "").trim();
    if (!name) continue;
    const bar = Math.max(0, Math.min(total - 1, Math.floor(section.tick / width)));
    const last = points[points.length - 1];
    if (last?.bar === bar) last.name = name;
    else points.push({ bar, name });
  }
  if (points.length < 2) return null;
  if (points[0].bar > 0) points.unshift({ bar: 0, name: song.title || "Início" });
  let fills = 0;
  return points.map((point, index) => {
    const next = index + 1 < points.length ? points[index + 1].bar : total;
    const barCount = Math.max(1, next - point.bar);
    const kind = markerKind(point.name);
    if (kind === "fill") fills += 1;
    return {
      id: `bar-${point.bar}`,
      name: markerTitle(point.name, kind, fills),
      startBar: point.bar,
      barCount,
      kind,
    };
  });
}

function markerKind(name: string): "groove" | "fill" {
  return /virada|fill|break/i.test(name) ? "fill" : "groove";
}

function markerTitle(name: string, kind: "groove" | "fill", fillNumber: number): string {
  if (kind === "fill") return /virada/i.test(name) ? name : `Virada ${fillNumber}`;
  if (/chorus/i.test(name)) return "Groove do refrão";
  if (/verse/i.test(name)) return "Groove do verso";
  if (/refr[aã]o/i.test(name)) return name;
  if (/verso/i.test(name)) return /groove/i.test(name) ? name : "Groove do verso";
  return name;
}

type Run = { start: number; bars: number; print: string };

function nonEmptyRuns(song: Song, total: number): Run[] {
  const prints: string[] = [];
  for (let bar = 0; bar < total; bar++) prints.push(barPrint(song, bar));
  const runs: Run[] = [];
  for (let bar = 0; bar < prints.length; bar++) {
    const print = prints[bar];
    if (!print) continue;
    const last = runs[runs.length - 1];
    if (last && last.print === print && last.start + last.bars === bar) last.bars += 1;
    else runs.push({ start: bar, bars: 1, print });
  }
  return runs;
}

function barPrint(song: Song, bar: number): string {
  const width = barWidthTicks(song);
  const start = bar * width;
  const end = start + width;
  const cell = width / 16;
  const marks: string[] = [];
  for (const note of song.notes) {
    const tick = note.tick ?? 0;
    if (tick < start || tick >= end) continue;
    const slot = Math.round((tick - start) / cell);
    const open = note.flags?.open ? ":open" : "";
    marks.push(`${note.lane}${open}@${slot}`);
  }
  marks.sort();
  return marks.join("|");
}

export function sliceSong(song: Song, startBar: number, barCount: number, name: string): Song {
  const width = barWidthTicks(song);
  const start = startBar * width;
  const end = start + barCount * width;
  const notes = song.notes
    .filter((note) => (note.tick ?? 0) >= start && (note.tick ?? 0) < end)
    .map((note) => shift(note, start));
  return finish(song, name, notes);
}

function concatenate(song: Song, parts: readonly SongStep[]): Song {
  const width = barWidthTicks(song);
  const notes: SongNote[] = [];
  let cursor = 0;
  for (const part of parts) {
    const start = part.startBar * width;
    const end = start + part.barCount * width;
    for (const note of song.notes) {
      const tick = note.tick ?? 0;
      if (tick < start || tick >= end) continue;
      notes.push(shift(note, start - cursor));
    }
    cursor += part.barCount * width;
  }
  return finish(song, "Juntando as partes", notes);
}

function grounded(song: Song, name: string): Song {
  return finish(song, name, song.notes.map((note) => ({ ...note, time: undefined })));
}

function finish(song: Song, name: string, notes: SongNote[]): Song {
  const meter = song.timeSignatures[0] ?? { tick: 0, numerator: 4, denominator: 4 };
  const bpm = song.tempo[0]?.bpm ?? 120;
  const base = emptySong({
    title: name,
    artist: song.artist,
    bpm,
    numerator: meter.numerator,
    denominator: meter.denominator,
  });
  return {
    ...base,
    resolution: song.resolution > 0 ? song.resolution : base.resolution,
    sections: [{ tick: 0, name }],
    notes,
  };
}

function shift(note: SongNote, delta: number): SongNote {
  return { ...note, tick: Math.max(0, (note.tick ?? 0) - delta), time: undefined };
}
