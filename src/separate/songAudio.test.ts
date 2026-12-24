import { describe, expect, it } from "vitest";
import { parseSong } from "../song/validate";
import { applyOffset, chartAudioRefs, shellSong, withStemRefs } from "./songAudio";
import type { Song } from "../song/types";

const song: Song = {
  version: 1,
  title: "Faixa",
  artist: "Banda",
  resolution: 480,
  offsetMs: 0,
  tempo: [{ tick: 0, bpm: 120 }],
  timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
  notes: [{ tick: 480, lane: "snare", velocity: 100, time: 0.5 }],
  audio: { mix: "blob:http://local/abc", backing: "song.ogg" },
};

describe("song.json stem references", () => {
  it("keeps file names and never writes blob URLs or audio bytes", () => {
    const audio = chartAudioRefs(song.audio, "musica.mp3");
    expect(audio).toEqual({
      backing: "song.ogg",
      mix: "musica.mp3",
      no_drums: "no_drums",
      drums: "drums",
    });
    const json = JSON.stringify(withStemRefs(song, "musica.mp3"));
    expect(json).not.toContain("blob:");
    expect(json).not.toContain("data:");
    expect(json).toContain('"no_drums":"no_drums"');
    expect(json).toContain('"drums":"drums"');
  });

  it("shifts note times with offsetMs and leaves ticks alone", () => {
    const shifted = applyOffset(song, 250);
    expect(shifted.offsetMs).toBe(250);
    expect(shifted.notes[0]?.tick).toBe(480);
    expect(shifted.notes[0]?.time).toBeCloseTo(0.75, 5);
    const parsed = parseSong(JSON.parse(JSON.stringify(shifted)));
    expect(parsed.ok).toBe(true);
  });

  it("builds a chart-only shell when the user separates audio without a chart", () => {
    const shell = shellSong("ensaio.wav");
    expect(shell.notes).toEqual([]);
    expect(shell.audio?.mix).toBe("ensaio.wav");
    expect(shell.audio?.drums).toBe("drums");
    expect(JSON.stringify(shell).length).toBeLessThan(2000);
  });
});
