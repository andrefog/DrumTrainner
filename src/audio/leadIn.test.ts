import { describe, expect, it } from "vitest";
import { AudioClock } from "./AudioClock";
import { LEAD_IN_SEC, leadingSilenceStartSec, skipIntroStartSec, startPositionSec } from "./leadIn";

const RATE = 22050;

function toneAfter(silenceSec: number): Float32Array {
  const total = silenceSec + 0.5;
  const out = new Float32Array(Math.ceil(total * RATE));
  const at = Math.round(silenceSec * RATE);
  for (let i = at; i < out.length; i++) {
    out[i] = 0.25 * Math.sin((2 * Math.PI * 110 * (i - at)) / RATE);
  }
  return out;
}

describe("leading silence", () => {
  it("stops just before audio that follows 3.5 seconds of dead silence", () => {
    const start = leadingSilenceStartSec(toneAfter(3.5), RATE);
    expect(start).toBeGreaterThanOrEqual(3.2);
    expect(start).toBeLessThanOrEqual(3.3);
  });

  it("stays at the start when the file already has sound", () => {
    expect(leadingSilenceStartSec(toneAfter(0), RATE)).toBe(0);
  });

  it("stays at the start when the buffer is silent or missing", () => {
    expect(leadingSilenceStartSec(new Float32Array(RATE * 2), RATE)).toBe(0);
    expect(leadingSilenceStartSec(null, RATE)).toBe(0);
    expect(leadingSilenceStartSec(toneAfter(1), 0)).toBe(0);
  });
});

describe("start modes", () => {
  const silentThenBass = toneAfter(3.5);

  it("Sem silêncio inicial trims dead air and keeps the opening riff", () => {
    const start = startPositionSec("silence", {
      samples: silentThenBass,
      sampleRate: RATE,
      firstNoteSec: 20,
      offsetSec: 0,
    });
    expect(start).toBeGreaterThanOrEqual(3.2);
    expect(start).toBeLessThanOrEqual(3.3);
  });

  it("Entrada da bateria starts two seconds before the first drum note", () => {
    expect(startPositionSec("drums", {
      samples: silentThenBass,
      sampleRate: RATE,
      firstNoteSec: 10,
      offsetSec: 1.5,
    })).toBe(9.5);
  });

  it("Desde o início stays at 0:00", () => {
    expect(startPositionSec("beginning", {
      samples: silentThenBass,
      sampleRate: RATE,
      firstNoteSec: 10,
      offsetSec: 0,
    })).toBe(0);
  });

  it("Sem silêncio inicial falls back to 0:00 when no audio is loaded", () => {
    expect(startPositionSec("silence", {
      samples: null,
      sampleRate: 0,
      firstNoteSec: 12,
      offsetSec: 0,
    })).toBe(0);
  });
});

describe("skipIntroStartSec", () => {
  it("starts two seconds before a long intro", () => {
    expect(skipIntroStartSec(24, 0)).toBe(24 - LEAD_IN_SEC);
  });

  it("clamps a short intro to the start of the file", () => {
    expect(skipIntroStartSec(1.2, 0)).toBe(0);
  });

  it("stays at the start when the chart has no notes", () => {
    expect(skipIntroStartSec(null, 0.4)).toBe(0);
  });

  it("includes a positive offset so the note and the file stay aligned", () => {
    expect(skipIntroStartSec(10, 1.5)).toBe(9.5);
  });

  it("includes a negative offset and still clamps at zero", () => {
    expect(skipIntroStartSec(10, -3)).toBe(5);
    expect(skipIntroStartSec(1, -0.5)).toBe(0);
  });

  it("parks the clock on that file position", () => {
    const clock = new AudioClock();
    clock.bpm = 120;
    clock.setSongOffsetSec(1.5);
    const start = skipIntroStartSec(10, clock.songOffsetSec);
    clock.cueFilePosition(start);
    expect(clock.paused).toBe(true);
    expect(clock.playing).toBe(false);
    expect(clock.audioTimeForBeat(clock.pausedBeats)).toBeCloseTo(start, 5);
  });
});
