import { describe, expect, it } from "vitest";
import { addNote } from "./editorOps";
import { buildPreviewHits, collectLinearWindowHits, collectLoopWindowHits, nextStudioLoopMode } from "./playback";
import { emptyChart } from "./types";

describe("StudioPreview seamless lookahead loop scheduling", () => {
  it("pre-schedules beat 0 of the next loop cycle as soon as the lookahead window crosses loopEnd", () => {
    let chart = emptyChart("Seamless Loop");
    // 1-bar loop (4 beats): kick on beat 0, snare on beat 3.5 (last eighth of the bar)
    chart = addNote(chart, 0, 0, "kick", 115);
    chart = addNote(chart, 0, 14, "snare", 110);
    const hits = buildPreviewHits(chart, 0);

    // Lookahead window starts just before beat 3.5 and crosses beat 4.0 (end of bar 0) into cycle 1 (beat 4.2)
    const due = collectLoopWindowHits(hits, 0, 4, 3.4, 4.2);

    expect(due.map((item) => ({ piece: item.hit.piece, unrolledBeat: item.unrolledBeat }))).toEqual([
      { piece: "snare", unrolledBeat: 3.5 },
      { piece: "kick", unrolledBeat: 4 },
    ]);
  });

  it("never double-fires hits across consecutive non-overlapping lookahead ticks across multiple cycles", () => {
    let chart = emptyChart("Multi-cycle");
    chart = addNote(chart, 0, 0, "kick", 110);
    chart = addNote(chart, 0, 8, "snare", 110);
    const hits = buildPreviewHits(chart, null);

    // Simulate 0.25-beat lookahead ticks from 0 to 12 beats (3 full 4-beat cycles)
    const scheduled: Array<{ piece: string; beat: number }> = [];
    let cursor = -0.001;
    for (let next = 0.25; next <= 12.25; next += 0.25) {
      const batch = collectLoopWindowHits(hits, 0, 4, cursor, next);
      for (const item of batch) {
        scheduled.push({ piece: item.hit.piece, beat: item.unrolledBeat });
      }
      cursor = next;
    }

    expect(scheduled).toEqual([
      { piece: "kick", beat: 0 },
      { piece: "snare", beat: 2 },
      { piece: "kick", beat: 4 },
      { piece: "snare", beat: 6 },
      { piece: "kick", beat: 8 },
      { piece: "snare", beat: 10 },
      { piece: "kick", beat: 12 },
    ]);
  });

  it("supports single-bar loops starting at a non-zero bar cleanly", () => {
    let chart = emptyChart("Bar 2 Loop");
    // Add bar 1 (second bar) notes
    chart = addNote(chart, 1, 0, "crash", 120);
    chart = addNote(chart, 1, 12, "hihat_closed", 95);
    const hits = buildPreviewHits(chart, 1);

    // Bar 1 spans [4, 8); lookahead from 6.9 to 8.15 catches beat 7.0 + next cycle's beat 8.0 (crash)
    const due = collectLoopWindowHits(hits, 4, 8, 6.9, 8.15);
    expect(due.map((item) => ({ piece: item.hit.piece, unrolledBeat: item.unrolledBeat }))).toEqual([
      { piece: "hihat_closed", unrolledBeat: 7 },
      { piece: "crash", unrolledBeat: 8 },
    ]);
  });

  it("cycles Spotify-style 3-state loop mode (off -> all -> bar -> off) and stops linearly when off", () => {
    expect(nextStudioLoopMode("off")).toBe("all");
    expect(nextStudioLoopMode("all")).toBe("bar");
    expect(nextStudioLoopMode("bar")).toBe("off");

    let chart = emptyChart("Linear Stop");
    chart = addNote(chart, 0, 0, "kick", 110);
    chart = addNote(chart, 0, 12, "snare", 105);
    const hits = buildPreviewHits(chart, null);

    // Crossing beat 4.0 in linear (loop off) mode must NOT wrap back to beat 0
    const tail = collectLinearWindowHits(hits, 4, 2.5, 4.5);
    expect(tail.map((item) => ({ piece: item.hit.piece, beat: item.unrolledBeat }))).toEqual([
      { piece: "snare", beat: 3 },
    ]);
  });
});
