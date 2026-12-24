import { describe, expect, it } from "vitest";
import { AudioDesk } from "./AudioDesk";

describe("AudioDesk", () => {
  it("nudges the chart offset in milliseconds and clamps the drum volume", () => {
    const desk = new AudioDesk({ wasm: true, isolated: true, gpu: false });
    expect(desk.keepFour).toBe(true);
    expect(desk.adoptOffset(250)).toBe(250);
    expect(desk.nudgeOffset(-10)).toBe(240);
    expect(desk.nudgeOffset(1.4)).toBe(241);
    expect(desk.setDrumsVolumePercent(140)).toBe(1);
    expect(desk.setDrumsVolumePercent(-5)).toBe(0);
    expect(desk.setFullMix(true)).toBe(true);
  });

  it("names the loaded audio for the main-screen pill", () => {
    const desk = new AudioDesk({ wasm: true, isolated: false, gpu: false });
    expect(desk.audioPill()).toBe("Sem áudio");
    desk.noteChartAudio("song.opus");
    expect(desk.audioPill()).toBe("song.opus");
    desk.separatedFile = "Seven Nation Army.mp3";
    expect(desk.audioPill()).toBe("Separado · Seven Nation Army.mp3");
    desk.clearLoadedAudio();
    expect(desk.audioPill()).toBe("Sem áudio");
    expect(desk.fullMix).toBe(false);
  });

  it("explains a browser that cannot run the separator", () => {
    const desk = new AudioDesk({ wasm: false, isolated: false, gpu: false });
    expect(desk.support.ok).toBe(false);
    expect(desk.support.blocked).toMatch(/WebAssembly/);
  });
});
