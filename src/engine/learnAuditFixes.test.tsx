import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { Synth } from "../audio/Synth";
import { InputHub } from "../input/InputHub";
import { HitJudge } from "../judge/HitJudge";
import { lessonToWaitPassage } from "../learn/chart";
import { STARTER_CURRICULUM } from "../learn/content";
import { lessonById } from "../learn/curriculum";
import { ProgressStore } from "../learn/progress";
import { MemoryStorage } from "../learn/storage";
import { LearnScreen } from "../learn/ui/LearnScreen";
import { DEFAULT_COLORS } from "../pieces/colors";
import { ScoreLoop } from "../score/ScoreLoop";
import { WaitDualRollingStage } from "../ui/wait/WaitDualRollingStage";
import { GameEngine } from "./GameEngine";
import { WaitModeEngine, filterNotesByDifficulty } from "./waitMode";
import type { WaitPassage } from "./waitPassage";

describe("Learn mode & InputHub audit fixes", () => {
  it("1. never locks debounce when a MIDI hit arrives before AudioContext creation and another right after", () => {
    const clock = new AudioClock();
    const synth = new Synth(clock);
    const loop = new ScoreLoop(clock, synth);
    const judge = new HitJudge(clock, synth, loop);
    const hub = new InputHub(clock, judge);

    const received: Array<{ piece: string; vel: number }> = [];
    hub.setHitInterceptor((piece, vel) => received.push({ piece, vel }));
    hub.setDebounceMs(25);
    hub.setMinVelocity(10);

    let fakePerfNow = 120_000; // Tab open for 2 minutes before Play
    const perfSpy = vi.spyOn(performance, "now").mockImplementation(() => fakePerfNow);

    try {
      const sendSnare = (velocity: number) => {
        (hub as unknown as { _onMidi: (ev: MIDIMessageEvent) => void })._onMidi({
          data: new Uint8Array([0x99, 38, velocity]),
        } as MIDIMessageEvent);
      };

      // Hit #1 before AudioContext exists (`clock.ctx === null`)
      expect(clock.ctx).toBeNull();
      sendSnare(95);
      expect(received).toHaveLength(1);

      // AudioContext is now created with currentTime = 0.05s (50ms << 120_000ms!)
      clock.ctx = { currentTime: 0.05, state: "running" } as unknown as AudioContext;

      // Hit #2 arrives 40ms later in real time (> 25ms debounce)
      fakePerfNow += 40;
      sendSnare(98);
      expect(received).toHaveLength(2);
    } finally {
      perfSpy.mockRestore();
    }
  });

  it("2. accepts low-velocity hits (10–11) in WaitModeEngine when passed by InputHub (minVelocity=10)", () => {
    const passage: WaitPassage = {
      title: "Ghost snare",
      bpm: 120,
      beatsPerBar: 4,
      beatUnit: 4,
      sourceStartBar: 0,
      sourceEndBar: 0,
      barCount: 1,
      notes: [
        { bar: 0, beatInBar: 0, absBeat: 0, piece: "snare", vel: 40 },
        { bar: 0, beatInBar: 1, absBeat: 1, piece: "snare", vel: 40 },
      ],
    };

    const wait = new WaitModeEngine(passage, { chordMode: "free", hitWindowPreset: "adult" });
    wait.play(0);

    const h1 = wait.registerHit("snare", 10, 0.0);
    expect(h1.accepted).toBe(true);
    expect(h1.matchedStepId).not.toBeNull();
    expect(h1.judgment).toBe("perfect");

    wait.advance(0.5);
    const h2 = wait.registerHit("snare", 11, 0.5);
    expect(h2.accepted).toBe(true);
    expect(h2.matchedStepId).not.toBeNull();
    expect(h2.judgment).toBe("perfect");
  });

  it("3. matches flams chronologically and preserves explicit flam grace notes in intermediate difficulty", () => {
    const flamLesson = lessonById(STARTER_CURRICULUM, "flam-facil")!;
    const passage = lessonToWaitPassage(flamLesson, 70);

    // Intermediate difficulty must keep explicit grace notes (vel ~40-42) before main strokes
    const intermediateSet = filterNotesByDifficulty(passage.notes, "intermediate");
    const graceNotes = passage.notes.filter((n) => n.vel <= 45);
    expect(graceNotes.length).toBeGreaterThan(0);
    for (const g of graceNotes) {
      expect(intermediateSet.has(g)).toBe(true);
    }

    // Two snare notes 68.6ms apart (beat 0.00 and beat 0.08 at 70 BPM)
    const wait = new WaitModeEngine(passage, {
      bpm: 70,
      chordMode: "free",
      hitWindowPreset: "adult",
    });
    wait.play(0);

    // First strike lands at t = 0.045s (+45ms from grace note at 0.00s, -23.6ms from main note at 0.0686s).
    // Chronological matching MUST consume note #1 (grace) first so note #1 is never orphaned!
    wait.advance(0.045);
    const first = wait.registerHit("snare", 50, 0.045);
    expect(first.matchedStepId).toBe(1);
    expect(first.judgment).toBe("perfect");

    // Second strike lands at t = 0.075s (+6.4ms from main note at 0.0686s) -> consumes note #2!
    wait.advance(0.075);
    const second = wait.registerHit("snare", 118, 0.075);
    expect(second.matchedStepId).toBe(2);
    expect(second.judgment).toBe("perfect");
  });

  it("4. LearnScreen enables all lesson pieces even when snare was muted on the main screen", () => {
    const store = new ProgressStore({ storage: new MemoryStorage() });
    const created = store.create("André", {
      mascotId: "daddy",
      experienceMode: "adult",
      theme: "studio-dark",
    });
    if (!created.ok) throw new Error("Failed to create test player");
    const engine = new GameEngine();

    const html = renderToStaticMarkup(
      <LearnScreen
        progress={store}
        profile={{ activeId: () => created.player.id, activeName: () => "André" }}
        engine={engine}
        colors={DEFAULT_COLORS}
        colored
        initialEnabledPieces={["kick", "hihat_closed"]} // snare intentionally muted on main screen!
        initialMetronome={false}
        noteStyle="instruments"
        onNoteStyle={() => {}}
        experienceMode="adult"
        theme="studio-dark"
        accessory={null}
        controlledLessonId="c1-pulso"
        onClose={() => {}}
      />,
    );

    // Snare piece row must be enabled (not muted) inside the snare rudiment lesson
    expect(html).toContain("Desabilitar Caixa");
    expect(html).not.toContain("Habilitar Caixa");
  });

  it("5. emits visible out-of-window feedback (Cedo / Tarde / Peça desativada) instead of silent no-match", () => {
    const passage: WaitPassage = {
      title: "Pulso na caixa",
      bpm: 120,
      beatsPerBar: 4,
      beatUnit: 4,
      sourceStartBar: 0,
      sourceEndBar: 0,
      barCount: 1,
      notes: [
        { bar: 0, beatInBar: 2, absBeat: 2, piece: "snare", vel: 100 }, // beat 2 -> 1.00s
      ],
    };

    const wait = new WaitModeEngine(passage, { chordMode: "free", hitWindowPreset: "adult" });
    wait.play(0);

    // Hit at t = 0.70s (-300ms early -> outside ±160ms window)
    wait.advance(0.7);
    const early = wait.registerHit("snare", 100, 0.7);
    expect(early.matchedStepId).toBeNull();
    expect(early.outOfWindowHint?.kind).toBe("early");
    expect(early.outOfWindowHint?.label).toBe("Cedo");
    expect(early.outOfWindowHint?.deltaMs).toBe(-300);

    const html = renderToStaticMarkup(
      <WaitDualRollingStage
        wait={wait}
        snap={wait.snapshot()}
        rows={["snare"]}
        flashPiece="snare"
        colors={DEFAULT_COLORS}
        colored
        noteStyle="instruments"
        experienceMode="adult"
        theme="studio-dark"
        showSticking
        useUniversalStickingNotation
        leftHanded={false}
        onPieceHit={() => {}}
        onTogglePiece={() => {}}
      />,
    );
    expect(html).toContain('data-out-of-window-hint="early"');
    expect(html).toContain("Cedo");

    // Disabled piece emits explicit muted_piece hint
    wait.setPieceEnabled("snare", false, 0.75);
    const muted = wait.registerHit("snare", 100, 0.8);
    expect(muted.outOfWindowHint?.kind).toBe("muted_piece");
    expect(muted.outOfWindowHint?.label).toBe("Peça desativada");
  });

  it("6. keeps outputLatencyMs symmetric in WaitMode (no double-shift or clipped beat 0)", () => {
    const passage: WaitPassage = {
      title: "Pulso BT",
      bpm: 120, // 0.5s/beat
      beatsPerBar: 4,
      beatUnit: 4,
      sourceStartBar: 0,
      sourceEndBar: 0,
      barCount: 1,
      notes: [{ bar: 0, beatInBar: 0, absBeat: 0, piece: "snare", vel: 100 }],
    };

    const latencySec = 0.446;
    const tStartAudio = 10.0;
    const wait = new WaitModeEngine(passage, {
      bpm: 120,
      metronome: true,
      chordMode: "free",
      startMode: "count-in",
      countInStyle: "simple",
      hitWindowPreset: "adult",
    });

    // Start at tAudio = 10.0s -> visual time = 9.554s
    wait.beginFromBriefing(tStartAudio - latencySec, latencySec);
    // Label stays hidden during the 446ms preroll before click 1 reaches Bluetooth ears
    expect(wait.countInLabel).toBeNull();

    // Audio click 1 is scheduled right at tAudio = 10.0s (not clipped)
    const clicksAtStart = wait.collectMetronomeClicks(tStartAudio, 0.1, latencySec);
    expect(clicksAtStart).toHaveLength(1);
    expect(clicksAtStart[0].whenSec).toBeCloseTo(10.0, 3);

    // 446ms later (tAudio = 10.446s -> visual time = 10.0s), click 1 reaches ears -> label "1" appears
    wait.advance(10.446 - latencySec);
    expect(wait.countInLabel).toBe("1");

    // 4 beats (2.0s) after click 1 reaches ears -> beat 0 arrives at ears at tAudio = 12.446s (visual time = 12.0s)
    wait.advance(12.446 - latencySec);
    const hit = wait.registerHit("snare", 100, 12.446 - latencySec);
    expect(hit.matchedStepId).toBe(1);
    expect(hit.judgment).toBe("perfect");
    expect(hit.deltaMs).toBe(0);
  });
});
