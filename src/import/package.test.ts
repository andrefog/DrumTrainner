import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { defaultAudioChoice, isSeparateStemAudio, scoreAudioFromChoice } from "./playback";
import { fixtureText } from "./testUtil";
import { openImport } from "./session";

describe("song folder and playback audio", () => {
  it("reads a zip of song.ini + notes.chart + audio and lets song.ini delay win", () => {
    const packed = zipSync({
      "Band/song.ini": strToU8(`[song]
name = Do Zip
artist = Banda Zip
delay = 0.5
`),
      "Band/notes.chart": strToU8(fixtureText("pro-tempo-triplet.chart")),
      "Band/song.ogg": new Uint8Array([1, 2, 3]),
      "Band/drums.ogg": new Uint8Array([4]),
      "Band/no_drums.ogg": new Uint8Array([5]),
      "__MACOSX/._notes.chart": new Uint8Array([0]),
    });
    const session = openImport([{ name: "band.zip", data: packed }]);
    const built = session.build(0, "expert");
    expect(built.song.title).toBe("Do Zip");
    expect(built.song.artist).toBe("Banda Zip");
    expect(built.song.offsetMs).toBe(500);
    expect(built.song.audio).toMatchObject({
      mix: "song.ogg",
      drums: "drums.ogg",
      no_drums: "no_drums.ogg",
    });
    expect(built.warnings.some((warning) => warning.includes("song.ini"))).toBe(true);
    expect(session.audio.map((file) => file.role).sort()).toEqual(["drums", "mix", "no_drums"]);
  });

  it("prefers the full mix, and still plays a drums-only file", () => {
    expect(defaultAudioChoice(["drums", "mix", "no_drums"])).toBe("mix");
    expect(defaultAudioChoice(["drums"])).toBe("drums");
    const mix = scoreAudioFromChoice({ mix: "blob:mix", drums: "blob:drums" }, "mix");
    expect(mix.backing).toBe("blob:mix");
    expect(mix.drums).toBe("blob:drums");
    const onlyDrums = scoreAudioFromChoice({ drums: "blob:drums" }, "drums");
    expect(onlyDrums.backing).toBe("blob:drums");
    expect(onlyDrums.drums).toBeNull();
    expect(scoreAudioFromChoice({}, "none").backing).toBeNull();
  });

  it("plays isolated .sng stems on their own buses and keeps the full mix for later", () => {
    expect(defaultAudioChoice(["drums", "mix", "other", "bass", "vocals"])).toBe("stems");
    const stems = scoreAudioFromChoice(
      {
        drums: "blob:drums",
        mix: "blob:mix",
        other: "blob:guitar",
        bass: "blob:bass",
        vocals: "blob:vox",
      },
      "stems",
    );
    expect(stems).toEqual({
      drums: "blob:drums",
      bass: "blob:bass",
      vocals: "blob:vox",
      other: "blob:guitar",
      backing: "blob:mix",
    });
    expect(isSeparateStemAudio(stems)).toBe(true);
    const mix = scoreAudioFromChoice({ mix: "blob:mix", drums: "blob:drums" }, "mix");
    expect(isSeparateStemAudio(mix)).toBe(false);
  });
});
