import { describe, expect, it } from "vitest";
import { createExercise } from "../editor/templates";
import { inferBarCount } from "../editor/meter";
import { COPY } from "./copy";
import { lessonScore, lessonSong, songFromPatterns } from "./chart";
import { STARTER_CURRICULUM } from "./content";
import { curriculumIssues, isLessonUnlocked, isUnitUnlocked, lessonById, loadCurriculum } from "./curriculum";
import type { Lesson } from "./types";

function ticks(lessonId: string, lane: string): number[] {
  const lesson = lessonById(STARTER_CURRICULUM, lessonId);
  if (!lesson) throw new Error(lessonId);
  return lessonSong(lesson).notes.filter((note) => note.lane === lane).map((note) => note.tick ?? -1);
}

describe("starter curriculum", () => {
  it("groups the original path into three units", () => {
    expect(STARTER_CURRICULUM.units.map((unit) => unit.title)).toEqual([
      "Conhecendo o bumbo",
      "O chimbal entra",
      "Viradas e crash",
    ]);
    expect(STARTER_CURRICULUM.lessons.map((lesson) => lesson.title)).toEqual([
      "Conhecendo o bumbo",
      "Olá caixa",
      "Bumbo e caixa juntos",
      "O chimbal entra",
      "Meu primeiro groove de rock",
      "Viradinha nos toms",
      "Crash no tempo 1",
    ]);
    expect(STARTER_CURRICULUM.lessons.filter((lesson) => lesson.callAndResponse).map((lesson) => lesson.id)).toEqual([
      "u1-bumbo",
      "u1-caixa",
      "u2-chimbal",
      "u3-virada",
    ]);
  });

  it("unlocks the first kick lesson and gates the rest on passes and units", () => {
    const none = {};
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u1-bumbo", none)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u1-caixa", none)).toBe(false);
    expect(isUnitUnlocked(STARTER_CURRICULUM, "u2", none)).toBe(false);
    expect(isUnitUnlocked(STARTER_CURRICULUM, "u3", none)).toBe(false);

    const oneStar = { "u1-bumbo": 1 };
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u1-caixa", oneStar)).toBe(false);

    const kickPassed = { "u1-bumbo": 2 };
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u1-caixa", kickPassed)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u1-juntos", kickPassed)).toBe(false);

    const unit1 = { "u1-bumbo": 3, "u1-caixa": 2, "u1-juntos": 2 };
    expect(isUnitUnlocked(STARTER_CURRICULUM, "u2", unit1)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u2-chimbal", unit1)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u2-rock", unit1)).toBe(false);
    expect(isUnitUnlocked(STARTER_CURRICULUM, "u3", unit1)).toBe(false);

    const throughRock = { ...unit1, "u2-chimbal": 2, "u2-rock": 2 };
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u3-virada", throughRock)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u3-crash", throughRock)).toBe(false);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "u3-crash", { ...throughRock, "u3-virada": 2 })).toBe(true);
  });

  it("rejects a cycle and a missing requirement", () => {
    const kick = stub("a", ["b"]);
    const snare = stub("b", ["a"]);
    const issues = curriculumIssues([unitOf("a", "b")], [kick, snare]);
    expect(issues.some((issue) => issue.includes("ciclo"))).toBe(true);
    expect(curriculumIssues([unitOf("a")], [stub("a", ["missing"])]).some((issue) => issue.includes("ausente"))).toBe(true);
    expect(() => loadCurriculum([unitOf("a", "b")], [kick, snare])).toThrow();
  });
});

describe("generated lesson charts", () => {
  it("builds a valid song and score for every lesson, with the declared pieces", () => {
    for (const lesson of STARTER_CURRICULUM.lessons) {
      const song = lessonSong(lesson);
      const score = lessonScore(lesson, lesson.bpmTarget);
      expect(song.version).toBe(1);
      expect(song.title).toBe(lesson.title);
      expect(song.notes.length).toBeGreaterThan(0);
      expect(inferBarCount(song)).toBe(lesson.bars);
      expect(song.tempo[0]?.bpm).toBe(lesson.bpmMin);
      expect(score.bpm).toBe(lesson.bpmTarget);
      expect(score.timeSignature).toEqual([4, 4]);
      expect(score.notes.every((note) => lesson.pieces.includes(note.piece))).toBe(true);
      expect(new Set(score.notes.map((note) => note.piece))).toEqual(new Set(lesson.pieces));
    }
  });

  it("clamps the chart tempo to the lesson range", () => {
    const lesson = lessonById(STARTER_CURRICULUM, "u1-bumbo");
    if (!lesson) throw new Error("missing");
    expect(lessonSong(lesson, 40).tempo[0]?.bpm).toBe(60);
    expect(lessonSong(lesson, 200).tempo[0]?.bpm).toBe(80);
  });

  it("places quarter-note kicks, snare on 2 and 4, and hat eighths", () => {
    expect(ticks("u1-bumbo", "kick")).toEqual([0, 480, 960, 1440, 1920, 2400, 2880, 3360, 3840, 4320, 4800, 5280, 5760, 6240, 6720, 7200]);
    expect(ticks("u1-bumbo", "snare")).toEqual([]);
    expect(ticks("u1-caixa", "snare")).toEqual([480, 1440, 2400, 3360, 4320, 5280, 6240, 7200]);
    expect(ticks("u1-caixa", "kick")).toEqual([]);
    const hats = lessonById(STARTER_CURRICULUM, "u2-chimbal");
    if (!hats) throw new Error("missing");
    const notes = lessonSong(hats).notes;
    expect(notes.map((note) => note.tick)).toEqual([0, 240, 480, 720, 960, 1200, 1440, 1680, 1920, 2160, 2400, 2640, 2880, 3120, 3360, 3600]);
    expect(notes[0]).toMatchObject({ velocity: 90, flags: { cymbal: true } });
    expect(notes[1]).toMatchObject({ velocity: 70, flags: { cymbal: true } });
  });

  it("reuses the editor templates for the combined grooves", () => {
    expect(sameNotes("u1-juntos", "kick-snare")).toBe(true);
    expect(sameNotes("u2-rock", "rock-hats")).toBe(true);
  });

  it("puts a tom fill in bar 3 and a crash with the kick on beat 1", () => {
    const fill = lessonSong(lessonById(STARTER_CURRICULUM, "u3-virada")!);
    const bar2 = fill.notes.filter((note) => (note.tick ?? 0) >= 3840 && (note.tick ?? 0) < 5760);
    expect(bar2.map((note) => note.lane)).toEqual(["tom_a", "tom_a", "tom_m", "surdo"]);
    expect(fill.notes.some((note) => note.lane === "kick" && note.tick === 0)).toBe(true);
    expect(fill.notes.some((note) => note.lane === "kick" && (note.tick ?? 0) >= 3840 && (note.tick ?? 0) < 5760)).toBe(false);

    const crash = lessonSong(lessonById(STARTER_CURRICULUM, "u3-crash")!);
    const downbeats = crash.notes.filter((note) => (note.tick ?? 0) % 1920 === 0);
    expect(downbeats.map((note) => note.lane)).toEqual(["kick", "crash", "kick", "crash", "kick", "crash", "kick", "crash"]);
    expect(downbeats.filter((note) => note.lane === "crash").every((note) => note.flags?.cymbal)).toBe(true);
  });

  it("keeps the louder note when two hits land on the same pad", () => {
    const song = songFromPatterns({
      title: "Duplicada",
      bpm: 60,
      bars: 1,
      layers: [
        { cells: [{ quarter: 0, lane: "kick", velocity: 40 }] },
        { cells: [{ quarter: 0, lane: "kick", velocity: 90 }] },
      ],
    });
    expect(song.notes).toHaveLength(1);
    expect(song.notes[0]?.velocity).toBe(90);
  });
});

function sameNotes(lessonId: string, template: "kick-snare" | "rock-hats"): boolean {
  const lesson = lessonById(STARTER_CURRICULUM, lessonId);
  if (!lesson) return false;
  const song = lessonSong(lesson);
  const doc = createExercise({
    title: lesson.title,
    artist: COPY.artist,
    bpm: lesson.bpmMin,
    numerator: 4,
    denominator: 4,
    bars: lesson.bars,
    template,
  });
  const stamp = (notes: { lane: string; tick?: number; velocity: number }[]) =>
    notes.map((note) => `${note.lane}:${note.tick}:${note.velocity}`).sort().join("|");
  return stamp(song.notes) === stamp(doc.song.notes);
}

function unitOf(...ids: string[]) {
  return { id: "u", title: "Unidade", description: "Teste", order: 1, lessonIds: ids };
}

function stub(id: string, requires: string[]): Lesson {
  return {
    id,
    unitId: "u",
    title: "Toque",
    description: "Um toque.",
    pieces: ["kick"],
    bpmMin: 60,
    bpmTarget: 60,
    bars: 1,
    chart: { kind: "pattern", layers: [{ cells: [{ quarter: 0, lane: "kick" }] }] },
    goal: { minStars: 2, minAccuracy: 70, passesAtTarget: 1 },
    callAndResponse: false,
    requires,
  };
}
