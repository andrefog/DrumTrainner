import { describe, expect, it } from "vitest";
import { PIECE_ORDER } from "../pieces/mapping";
import { isFullKit, kitAudioChoice, voicedPieces } from "./kitPlayback";

describe("kit audio fallback", () => {
  it("keeps real audio while every piece is selected and falls back to MIDI on partial kits", () => {
    expect(isFullKit(PIECE_ORDER)).toBe(true);
    expect(isFullKit(["kick", "snare"])).toBe(false);
    expect(kitAudioChoice(true, true)).toEqual({ source: "audio", suspendAudio: false, warn: false });
    expect(kitAudioChoice(true, false)).toEqual({ source: "midi", suspendAudio: true, warn: true });
    expect(kitAudioChoice(false, false)).toEqual({ source: "midi", suspendAudio: false, warn: false });
  });

  it("voices only the selected pieces when the kit is partial or guide is on", () => {
    const enabled = ["kick", "snare"] as const;
    expect(voicedPieces({ audioLoaded: true, fullKit: false, guide: false, enabled })).toEqual(["kick", "snare"]);
    expect(voicedPieces({ audioLoaded: true, fullKit: true, guide: false, enabled: PIECE_ORDER })).toEqual([]);
    expect(voicedPieces({ audioLoaded: true, fullKit: true, guide: true, enabled: PIECE_ORDER })).toEqual(PIECE_ORDER);
    expect(voicedPieces({ audioLoaded: false, fullKit: false, guide: true, enabled })).toEqual(["kick", "snare"]);
    expect(voicedPieces({ audioLoaded: false, fullKit: true, guide: false, enabled: PIECE_ORDER })).toEqual([]);
  });
});
