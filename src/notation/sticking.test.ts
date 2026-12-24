import { describe, expect, it } from "vitest";
import { lessonScore } from "../learn/chart";
import { STARTER_CURRICULUM } from "../learn/content";
import { defaultPrefs, parsePrefs } from "../profiles/prefs";
import { EXERCISES } from "../train/library";
import { RUDIMENTS } from "../train/library/rudiments";
import type { Note } from "../types/score";
import {
  AUTO_STICKING_TOAST_MESSAGE,
  formatHandLabel,
  formatStickingSequence,
  hasExplicitSticking,
  inferAutoSticking,
  isFootPiece,
  shouldTriggerAutoStickingToast,
} from "./sticking";

describe("formatHandLabel & i18n locale formatting", () => {
  it("returns universal R/L when useUniversalNotation is true (default)", () => {
    expect(formatHandLabel("R")).toBe("R");
    expect(formatHandLabel("L")).toBe("L");
    expect(formatHandLabel("R", { useUniversalNotation: true, locale: "pt-BR" })).toBe("R");
    expect(formatHandLabel("L", { useUniversalNotation: true, locale: "pt-BR" })).toBe("L");
  });

  it("returns localized D/E in pt-BR when useUniversalNotation is false", () => {
    expect(formatHandLabel("R", { useUniversalNotation: false, locale: "pt-BR" })).toBe("D");
    expect(formatHandLabel("L", { useUniversalNotation: false, locale: "pt-BR" })).toBe("E");
    expect(formatHandLabel("R", { useUniversalNotation: false, locale: "en-US" })).toBe("R");
    expect(formatHandLabel("L", { useUniversalNotation: false, locale: "es-ES" })).toBe("I");
  });

  it("supports left-handed mirroring without altering source values", () => {
    expect(formatHandLabel("R", { useUniversalNotation: true, leftHanded: true })).toBe("L");
    expect(formatHandLabel("L", { useUniversalNotation: true, leftHanded: true })).toBe("R");
    expect(formatHandLabel("R", { useUniversalNotation: false, locale: "pt-BR", leftHanded: true })).toBe("E");
    expect(formatHandLabel("L", { useUniversalNotation: false, locale: "pt-BR", leftHanded: true })).toBe("D");
  });

  it("formats grouped sticking sequences cleanly", () => {
    const para = ["R", "L", "R", "R", "L", "R", "L", "L"] as const;
    expect(formatStickingSequence(para, { useUniversalNotation: true })).toBe("R L R R • L R L L");
    expect(formatStickingSequence(para, { useUniversalNotation: false, locale: "pt-BR" })).toBe(
      "D E D D • E D E E",
    );
  });
});

describe("inferAutoSticking", () => {
  it("assigns R to hi-hat, L to snare, and never assigns hands to kick or hihat_pedal", () => {
    const raw: Note[] = [
      { bar: 0, t: 0, piece: "kick", vel: 110 },
      { bar: 0, t: 0, piece: "hihat_closed", vel: 90 },
      { bar: 0, t: 0.5, piece: "hihat_closed", vel: 75 },
      { bar: 0, t: 1, piece: "hihat_closed", vel: 90 },
      { bar: 0, t: 1, piece: "snare", vel: 115 },
      { bar: 0, t: 1.5, piece: "hihat_pedal", vel: 80 },
    ];
    const snapshot = JSON.stringify(raw);
    const out = inferAutoSticking(raw, { bpm: 100, beatsPerBar: 4 });

    // Input must remain completely unmutated
    expect(JSON.stringify(raw)).toBe(snapshot);

    expect(out[0].hand).toBeUndefined(); // kick
    expect(out[1].hand).toBe("R"); // hihat
    expect(out[2].hand).toBe("R"); // hihat
    expect(out[3].hand).toBe("R"); // simultaneous hihat
    expect(out[4].hand).toBe("L"); // simultaneous snare
    expect(out[5].hand).toBeUndefined(); // hihat_pedal
    expect(out[4].stickingOrigin).toBe("auto");
  });

  it("optimizes descending tom fills without crossing L onto floor tom", () => {
    const fill: Note[] = [
      { bar: 0, t: 2, piece: "snare", vel: 108 },
      { bar: 0, t: 2.5, piece: "tom_high", vel: 110 },
      { bar: 0, t: 3, piece: "tom_mid", vel: 112 },
      { bar: 0, t: 3.5, piece: "tom_floor", vel: 116 },
      { bar: 1, t: 0, piece: "crash", vel: 120 },
    ];
    const out = inferAutoSticking(fill, { bpm: 100, beatsPerBar: 4 });
    // Biomechanical Viterbi solver puts R on tom_floor (avoiding unnatural L cross) and exits cleanly to crash with L
    expect(out.map((n) => n.hand)).toEqual(["R", "L", "R", "R", "L"]);
  });

  it("alternates R L R L on fast consecutive 16th-note hi-hat runs", () => {
    const fastHats: Note[] = [0, 0.25, 0.5, 0.75].map((t) => ({
      bar: 0,
      t,
      piece: "hihat_closed",
      vel: 88,
    }));
    const out = inferAutoSticking(fastHats, { bpm: 105, beatsPerBar: 4 });
    expect(out.map((n) => n.hand)).toEqual(["R", "L", "R", "L"]);
  });

  it("uses L on crash if preceded by an ultra-fast R hit on another pad", () => {
    const fastCrash: Note[] = [
      { bar: 0, t: 3.75, piece: "tom_floor", vel: 116 },
      { bar: 1, t: 0, piece: "crash", vel: 120 },
    ];
    const out = inferAutoSticking(fastCrash, { bpm: 120, beatsPerBar: 4 });
    expect(out[0].hand).toBe("R");
    expect(out[1].hand).toBe("L");
  });

  it("preserves explicit sticking intact without overwriting it", () => {
    const mixed: Note[] = [
      { bar: 0, t: 0, piece: "snare", vel: 110, hand: "L" },
      { bar: 0, t: 0.25, piece: "snare", vel: 100, hand: "L" },
      { bar: 0, t: 0.5, piece: "snare", vel: 110 },
    ];
    const out = inferAutoSticking(mixed, { bpm: 90, beatsPerBar: 4 });
    expect(out[0].hand).toBe("L");
    expect(out[0].stickingOrigin).toBe("explicit");
    expect(out[1].hand).toBe("L");
    expect(out[1].stickingOrigin).toBe("explicit");
    expect(out[2].hand).toBe("R");
    expect(out[2].stickingOrigin).toBe("auto");
  });
});

describe("pedagogical sticking coverage in Drills and Learn", () => {
  it("populates exact canonical sticking on all Rudiments (including Paradiddle, Singles, Doubles, Flams)", () => {
    for (const rudiment of RUDIMENTS) {
      expect(hasExplicitSticking(rudiment.score.notes), rudiment.id).toBe(true);
      for (const note of rudiment.score.notes) {
        expect(note.hand, `${rudiment.id} @ ${note.t}`).toMatch(/^[RL]$/);
      }
    }

    const single = RUDIMENTS.find((r) => r.id === "single-facil")!;
    expect(single.score.notes.map((n) => n.hand)).toEqual(["R", "L", "R", "L", "R", "L", "R", "L"]);

    const double = RUDIMENTS.find((r) => r.id === "double-facil")!;
    expect(double.score.notes.map((n) => n.hand)).toEqual(["R", "R", "L", "L", "R", "R", "L", "L"]);

    const paradiddle = RUDIMENTS.find((r) => r.id === "paradiddle-facil")!;
    expect(paradiddle.score.notes.map((n) => n.hand)).toEqual(["R", "L", "R", "R", "L", "R", "L", "L"]);

    const flam = RUDIMENTS.find((r) => r.id === "flam-facil")!;
    const mainStrokes = flam.score.notes.filter((n) => n.graceHand != null);
    expect(mainStrokes.map((n) => n.hand)).toEqual(["R", "L", "R", "L"]);
    expect(mainStrokes.map((n) => n.graceHand)).toEqual(["L", "R", "L", "R"]);
  });

  it("never assigns hands to foot pieces across all drills and all Learn lessons", () => {
    for (const ex of EXERCISES) {
      for (const note of ex.score.notes) {
        if (isFootPiece(note.piece)) {
          expect(note.hand, `${ex.id} foot note`).toBeUndefined();
        }
      }
    }

    for (const lesson of STARTER_CURRICULUM.lessons) {
      const score = lessonScore(lesson);
      const handNotes = score.notes.filter((note) => !isFootPiece(note.piece));
      if (handNotes.length) expect(hasExplicitSticking(score.notes), lesson.id).toBe(true);
      for (const note of score.notes) {
        if (isFootPiece(note.piece)) {
          expect(note.hand, `${lesson.id} foot note`).toBeUndefined();
        } else if (lesson.id === "pegada-teen-spirit-entrada" && note.bar === 1 && note.piece === "snare") {
          expect(note.hand, `${lesson.id} author chart leaves bar 1 snare hands open`).toBeUndefined();
        } else {
          expect(note.hand, `${lesson.id} hand note`).toMatch(/^[RL]$/);
        }
      }
    }
  });
});

describe("Auto-Sticking toast trigger & persisted preference", () => {
  it("triggers toast ONLY when transitioning OFF -> ON (never when disabling)", () => {
    expect(shouldTriggerAutoStickingToast(false, true)).toBe(true);
    expect(shouldTriggerAutoStickingToast(true, false)).toBe(false);
    expect(shouldTriggerAutoStickingToast(false, false)).toBe(false);
    expect(shouldTriggerAutoStickingToast(true, true)).toBe(false);
    expect(AUTO_STICKING_TOAST_MESSAGE).toBe(
      "As indicações de mãos são geradas automaticamente com base em regras e podem não estar 100% corretas.",
    );
  });

  it("defaults useUniversalStickingNotation to true and persists boolean values", () => {
    expect(defaultPrefs("kid").useUniversalStickingNotation).toBe(true);
    expect(defaultPrefs("adult").useUniversalStickingNotation).toBe(true);
    expect(parsePrefs({ useUniversalStickingNotation: false }, "adult").useUniversalStickingNotation).toBe(false);
    expect(parsePrefs({ useUniversalStickingNotation: true }, "kid").useUniversalStickingNotation).toBe(true);
  });
});
