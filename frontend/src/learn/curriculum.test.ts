import { describe, expect, it } from "vitest";
import { createExercise } from "../editor/templates";
import { inferBarCount } from "../editor/meter";
import { COPY } from "./copy";
import { lessonMeter, lessonScore, lessonSong, songFromPatterns } from "./chart";
import { quartersPerBar } from "../song/time";
import { STARTER_CURRICULUM } from "./content";
import { curriculumIssues, isLessonUnlocked, isUnitUnlocked, lessonById, loadCurriculum } from "./curriculum";
import type { Lesson } from "./types";

function ticks(lessonId: string, lane: string): number[] {
  const lesson = lessonById(STARTER_CURRICULUM, lessonId);
  if (!lesson) throw new Error(lessonId);
  return lessonSong(lesson).notes.filter((note) => note.lane === lane).map((note) => note.tick ?? -1);
}

describe("starter curriculum", () => {
  it("groups the path into nine modules and keeps the original lesson ids", () => {
    expect(STARTER_CURRICULUM.units).toHaveLength(9);
    expect(STARTER_CURRICULUM.lessons).toHaveLength(98);
    expect(STARTER_CURRICULUM.units.map((unit) => unit.id)).toEqual([
      "m0",
      "m1",
      "m2",
      "m3",
      "m4",
      "m5",
      "m6",
      "m7",
      "m8",
    ]);
    expect(STARTER_CURRICULUM.lessons.slice(0, 4).map((lesson) => lesson.title)).toEqual([
      "Sequência de caixa",
      "Colcheias na caixa",
      "Caixa e pausa",
      "Acentos na caixa",
    ]);
    for (const id of ["c1-pulso", "c1-colcheias", "c1-pausas", "c1-acentos", "c2-dupla", "c3-chimbal", "c3-groove", "c4-virada", "c4-crash"]) {
      expect(lessonById(STARTER_CURRICULUM, id)?.id).toBe(id);
    }
    expect(STARTER_CURRICULUM.lessons.filter((lesson) => lesson.pegada)).toHaveLength(23);
    expect(STARTER_CURRICULUM.lessons.every((lesson) => lesson.callAndResponse)).toBe(true);
    expect(STARTER_CURRICULUM.lessons.every((lesson) => lesson.badge.trim().length > 0)).toBe(true);
  });

  it("unlocks the snare pulse and gates the rest on passes and units", () => {
    const none = {};
    expect(isLessonUnlocked(STARTER_CURRICULUM, "c1-pulso", none)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "c1-colcheias", none)).toBe(false);
    expect(isUnitUnlocked(STARTER_CURRICULUM, "m1", none)).toBe(false);
    expect(isUnitUnlocked(STARTER_CURRICULUM, "m2", none)).toBe(false);

    const oneStar = { "c1-pulso": 1 };
    expect(isLessonUnlocked(STARTER_CURRICULUM, "c1-colcheias", oneStar)).toBe(false);

    const pulse = { "c1-pulso": 2 };
    expect(isLessonUnlocked(STARTER_CURRICULUM, "c1-colcheias", pulse)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "c1-pausas", pulse)).toBe(false);

    const snare = { "c1-pulso": 3, "c1-colcheias": 2, "c1-pausas": 2, "c1-acentos": 2 };
    expect(isLessonUnlocked(STARTER_CURRICULUM, "m0-rlrl", snare)).toBe(true);
    expect(isLessonUnlocked(STARTER_CURRICULUM, "c2-dupla", snare)).toBe(false);
    expect(isUnitUnlocked(STARTER_CURRICULUM, "m1", snare)).toBe(false);
  });

  it("rejects a cycle and a missing requirement", () => {
    const kick = stub("a", ["b"]);
    const snare = stub("b", ["a"]);
    const issues = curriculumIssues([unitOf("a", "b")], [kick, snare]);
    expect(issues.some((issue) => issue.includes("ciclo"))).toBe(true);
    expect(curriculumIssues([unitOf("a")], [stub("a", ["missing"])]).some((issue) => issue.includes("ausente"))).toBe(true);
    const blank = stub("a", []);
    blank.badge = "  ";
    expect(curriculumIssues([unitOf("a")], [blank]).some((issue) => issue.includes("medalha"))).toBe(true);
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
      const meter = lessonMeter(lesson);
      expect(song.timeSignatures[0]).toMatchObject({ numerator: meter[0], denominator: meter[1] });
      expect(score.timeSignature).toEqual([quartersPerBar(meter[0], meter[1]), 4]);
      expect(score.notes.every((note) => lesson.pieces.includes(note.piece))).toBe(true);
      expect(new Set(score.notes.map((note) => note.piece))).toEqual(new Set(lesson.pieces));
      expect(score.notes.every((note) => note.bar >= 0 && note.t >= 0)).toBe(true);
    }
  });

  it("keeps open hats, pedal chicks, ghost notes, flams, and odd meters playable", () => {
    const open = lessonScore(lessonById(STARTER_CURRICULUM, "disco-medio")!);
    expect(open.notes.some((note) => note.piece === "hihat_open")).toBe(true);
    const pedal = lessonScore(lessonById(STARTER_CURRICULUM, "hat-pedal-facil")!);
    expect(pedal.notes.some((note) => note.piece === "hihat_pedal")).toBe(true);
    const ghosts = lessonScore(lessonById(STARTER_CURRICULUM, "m4-ghosts")!);
    expect(ghosts.notes.some((note) => note.piece === "snare" && (note.vel ?? 100) <= 52)).toBe(true);
    const flam = lessonScore(lessonById(STARTER_CURRICULUM, "flam-facil")!);
    expect(flam.notes.some((note) => note.graceHand === "R" || note.graceHand === "L")).toBe(true);
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "valsa-facil")!).timeSignatures[0]).toMatchObject({ numerator: 3, denominator: 4 });
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "seis-facil")!).timeSignatures[0]).toMatchObject({ numerator: 6, denominator: 8 });
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "m5-blues-128")!).timeSignatures[0]).toMatchObject({ numerator: 12, denominator: 8 });
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "m8-five-four")!).timeSignatures[0]).toMatchObject({ numerator: 5, denominator: 4 });
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "m8-seven-eight")!).timeSignatures[0]).toMatchObject({ numerator: 7, denominator: 8 });
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "pegada-money")!).timeSignatures[0]).toMatchObject({ numerator: 7, denominator: 4 });
  });

  it("keeps every Pegada de Música on its original id with a recognizable kit pattern", () => {
    const pegadas = STARTER_CURRICULUM.lessons.filter((lesson) => lesson.pegada);
    expect(pegadas.map((lesson) => lesson.id)).toEqual([
      "pegada-we-will-rock-you",
      "pegada-seven-nation-army",
      "pegada-billie-jean",
      "pegada-back-in-black",
      "pegada-teen-spirit-entrada",
      "pegada-teen-spirit-levada",
      "pegada-creep",
      "pegada-enter-sandman",
      "pegada-walk-this-way",
      "pegada-everlong",
      "pegada-you-could-be-mine",
      "pegada-come-together",
      "pegada-sunday-bloody-sunday",
      "pegada-superstition",
      "pegada-rosanna",
      "pegada-three-little-birds",
      "pegada-chop-suey-entrada",
      "pegada-chop-suey-verso",
      "pegada-50-ways",
      "pegada-take-five",
      "pegada-money",
      "pegada-painkiller",
      "pegada-eagle-fly-free",
    ]);

    const quarters = (id: string, piece: string) =>
      lessonScore(lessonById(STARTER_CURRICULUM, id)!)
        .notes.filter((note) => note.bar === 0 && note.piece === piece)
        .map((note) => note.t);

    expect(quarters("pegada-we-will-rock-you", "kick")).toEqual([0, 0.5, 2, 2.5]);
    expect(quarters("pegada-we-will-rock-you", "snare")).toEqual([1, 3]);
    expect(quarters("pegada-billie-jean", "kick")).toEqual([0, 2]);
    expect(quarters("pegada-billie-jean", "snare")).toEqual([1, 3]);
    expect(quarters("pegada-back-in-black", "hihat_closed").length).toBeGreaterThan(0);
    expect(lessonById(STARTER_CURRICULUM, "pegada-back-in-black")?.bpmTarget).toBe(94);
    expect(quarters("pegada-seven-nation-army", "kick")).toEqual([0, 1, 2, 3]);
    expect(quarters("pegada-seven-nation-army", "tom_floor")).toEqual([0, 1, 2, 3]);
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-teen-spirit-entrada")!).notes.filter((note) => note.graceHand === "R")).toHaveLength(4);
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-teen-spirit-levada")!).notes.some((note) => note.piece === "hihat_open")).toBe(
      true,
    );
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-creep")!).notes.some((note) => note.piece === "crash")).toBe(true);
    expect(quarters("pegada-enter-sandman", "tom_floor").length).toBeGreaterThanOrEqual(8);
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-walk-this-way")!).notes.some((note) => note.piece === "hihat_open")).toBe(true);
    expect(quarters("pegada-everlong", "hihat_closed").length).toBeGreaterThanOrEqual(16);
    expect(lessonById(STARTER_CURRICULUM, "pegada-you-could-be-mine")?.bpmTarget).toBe(152);
    expect(quarters("pegada-come-together", "ride")).toEqual([0, 0.5]);
    expect(quarters("pegada-sunday-bloody-sunday", "kick")).toEqual([0, 1, 2, 3]);
    expect(quarters("pegada-superstition", "kick")).toEqual([0, 1, 2, 3]);
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-rosanna")!).notes.some((note) => note.piece === "ride")).toBe(false);
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-rosanna")!).notes.some((note) => note.piece === "hihat_closed")).toBe(true);
    expect(quarters("pegada-three-little-birds", "kick")).toEqual([2]);
    expect(quarters("pegada-three-little-birds", "snare")).toEqual([2]);
    expect(quarters("pegada-chop-suey-entrada", "kick")).toEqual([0, 1, 2, 3]);
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-chop-suey-verso")!).notes.some((note) => note.piece === "hihat_open")).toBe(
      true,
    );
    expect(lessonScore(lessonById(STARTER_CURRICULUM, "pegada-50-ways")!).notes.some((note) => note.piece === "hihat_pedal")).toBe(true);
    expect(lessonSong(lessonById(STARTER_CURRICULUM, "pegada-take-five")!).timeSignatures[0]).toMatchObject({ numerator: 5, denominator: 4 });
    expect(quarters("pegada-money", "snare")).toEqual([1, 3, 5]);
    expect(quarters("pegada-painkiller", "kick")).toHaveLength(16);
    expect(quarters("pegada-eagle-fly-free", "kick")).toHaveLength(16);
  });

  it("keeps Smells Like Teen Spirit entrada on the author's two-bar chart", () => {
    const lesson = lessonById(STARTER_CURRICULUM, "pegada-teen-spirit-entrada");
    if (!lesson) throw new Error("missing pegada-teen-spirit-entrada");
    expect(lesson.bars).toBe(2);
    expect(lesson.title).toBe("Pegada de Música: Smells Like Teen Spirit — entrada");

    const expected = [
      { bar: 0, t: 0, piece: "snare", vel: 100, hand: "R", graceHand: "R", timeSec: 0 },
      { bar: 0, t: 0.25, piece: "kick", vel: 100, timeSec: 0.128 },
      { bar: 0, t: 0.75, piece: "kick", vel: 100, timeSec: 0.385 },
      { bar: 0, t: 1, piece: "snare", vel: 100, hand: "R", graceHand: "R", timeSec: 0.513 },
      { bar: 0, t: 1.25, piece: "kick", vel: 100, timeSec: 0.641 },
      { bar: 0, t: 1.75, piece: "kick", vel: 100, timeSec: 0.897 },
      { bar: 0, t: 2, piece: "snare", vel: 100, hand: "R", graceHand: "R", timeSec: 1.026 },
      { bar: 0, t: 2.25, piece: "kick", vel: 100, timeSec: 1.154 },
      { bar: 0, t: 2.75, piece: "kick", vel: 100, timeSec: 1.41 },
      { bar: 0, t: 3, piece: "snare", vel: 100, hand: "R", graceHand: "R", timeSec: 1.538 },
      { bar: 0, t: 3.5, piece: "kick", vel: 100, timeSec: 1.795 },
      { bar: 1, t: 0, piece: "kick", vel: 100, timeSec: 2.051 },
      { bar: 1, t: 0.75, piece: "kick", vel: 100, timeSec: 2.436 },
      { bar: 1, t: 1, piece: "snare", vel: 100, timeSec: 2.564 },
      { bar: 1, t: 1.75, piece: "snare", vel: 100, timeSec: 2.949 },
      { bar: 1, t: 2, piece: "kick", vel: 100, timeSec: 3.077 },
      { bar: 1, t: 2.25, piece: "snare", vel: 100, timeSec: 3.205 },
      { bar: 1, t: 2.5, piece: "kick", vel: 100, timeSec: 3.333 },
      { bar: 1, t: 2.75, piece: "kick", vel: 100, timeSec: 3.462 },
      { bar: 1, t: 3, piece: "snare", vel: 100, timeSec: 3.59 },
      { bar: 1, t: 3.5, piece: "kick", vel: 100, timeSec: 3.846 },
    ] as const;

    const score = lessonScore(lesson, 117);
    const song = lessonSong(lesson, 117);
    expect(score.notes).toHaveLength(21);
    expect(song.notes).toHaveLength(21);
    expect(Math.max(...score.notes.map((note) => note.bar))).toBe(1);
    expect(score.notes.filter((note) => note.graceHand === "R" && note.hand === "R")).toHaveLength(4);

    const scoreNotes = [...score.notes].sort((a, b) => a.bar - b.bar || a.t - b.t || a.piece.localeCompare(b.piece));
    const songNotes = [...song.notes].sort((a, b) => (a.tick ?? 0) - (b.tick ?? 0) || a.lane.localeCompare(b.lane));
    expected.forEach((want, index) => {
      const got = scoreNotes[index];
      const sung = songNotes[index];
      expect(got).toMatchObject({ bar: want.bar, t: want.t, piece: want.piece, vel: want.vel });
      expect(got?.hand).toBe("hand" in want ? want.hand : undefined);
      expect(got?.graceHand).toBe("graceHand" in want ? want.graceHand : undefined);
      expect(sung?.velocity).toBe(100);
      expect(sung?.time).toBeCloseTo(want.timeSec, 3);
    });
  });

  it("clamps the chart tempo to the lesson range", () => {
    const lesson = lessonById(STARTER_CURRICULUM, "c1-pulso");
    if (!lesson) throw new Error("missing");
    expect(lessonSong(lesson, 40).tempo[0]?.bpm).toBe(60);
    expect(lessonSong(lesson, 200).tempo[0]?.bpm).toBe(80);
  });

  it("places a snare pulse, rests, accents, and hat eighths", () => {
    expect(ticks("c1-pulso", "snare")).toEqual([0, 480, 960, 1440, 1920, 2400, 2880, 3360]);
    expect(ticks("c1-pulso", "kick")).toEqual([]);
    expect(ticks("c1-pausas", "snare")).toEqual([0, 960, 1920, 2880]);
    const accents = lessonSong(lessonById(STARTER_CURRICULUM, "c1-acentos")!).notes;
    expect(accents.map((note) => note.velocity)).toEqual([72, 122, 72, 122, 72, 122, 72, 122]);
    const hats = lessonById(STARTER_CURRICULUM, "c3-chimbal");
    if (!hats) throw new Error("missing");
    const notes = lessonSong(hats).notes;
    expect(notes.map((note) => note.tick)).toEqual([0, 240, 480, 720, 960, 1200, 1440, 1680, 1920, 2160, 2400, 2640, 2880, 3120, 3360, 3600]);
    expect(notes[0]).toMatchObject({ velocity: 90, flags: { cymbal: true } });
    expect(notes[1]).toMatchObject({ velocity: 70, flags: { cymbal: true } });
  });

  it("reuses the editor templates for the combined grooves", () => {
    expect(sameNotes("c2-dupla", "kick-snare")).toBe(true);
    expect(sameNotes("c3-groove", "rock-hats")).toBe(true);
  });

  it("puts a tom fill in bar 3 and a crash with the kick on beat 1", () => {
    const fill = lessonSong(lessonById(STARTER_CURRICULUM, "c4-virada")!);
    const bar2 = fill.notes.filter((note) => (note.tick ?? 0) >= 3840 && (note.tick ?? 0) < 5760);
    expect(bar2.map((note) => note.lane)).toEqual(["tom_a", "tom_a", "tom_m", "surdo"]);
    expect(fill.notes.some((note) => note.lane === "kick" && note.tick === 0)).toBe(true);
    expect(fill.notes.some((note) => note.lane === "kick" && (note.tick ?? 0) >= 3840 && (note.tick ?? 0) < 5760)).toBe(false);

    const crash = lessonSong(lessonById(STARTER_CURRICULUM, "c4-crash")!);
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
  return { id: "u", title: "Unidade", description: "Teste", order: 1, lessonIds: ids, unlockStickerId: null };
}

function stub(id: string, requires: string[]): Lesson {
  return {
    id,
    unitId: "u",
    title: "Toque",
    description: "Um toque.",
    badge: "pulse",
    stickerId: null,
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
