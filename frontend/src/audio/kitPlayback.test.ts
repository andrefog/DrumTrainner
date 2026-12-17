import { describe, expect, it } from "vitest";
import { PIECE_ORDER } from "../pieces/mapping";
import { isFullKit, kitAudioChoice, voicedPieces } from "./kitPlayback";

describe("kit audio fallback", () => {
  it("keeps the mp3 only while every piece is selected", () => {
    expect(isFullKit(PIECE_ORDER)).toBe(true);
    expect(isFullKit(["kick", "snare"])).toBe(false);
    expect(kitAudioChoice(true, true)).toEqual({ source: "audio", suspendAudio: false, warn: false });
    expect(kitAudioChoice(true, true, false)).toEqual({ source: "midi", suspendAudio: true, warn: false });
    expect(kitAudioChoice(true, false)).toEqual({ source: "midi", suspendAudio: true, warn: true });
    expect(kitAudioChoice(false, false)).toEqual({ source: "midi", suspendAudio: false, warn: false });
  });

  it("voices only the selected pieces, and switches to MIDI whenever tempo differs from original", () => {
    const enabled = ["kick", "snare"] as const;
    expect(voicedPieces({ audioLoaded: true, fullKit: false, guide: false, enabled })).toEqual(["kick", "snare"]);
    expect(voicedPieces({ audioLoaded: true, fullKit: true, guide: false, enabled: PIECE_ORDER })).toEqual([]);
    expect(voicedPieces({ audioLoaded: true, fullKit: true, guide: false, enabled: PIECE_ORDER, originalSpeed: false })).toEqual(PIECE_ORDER);
    expect(voicedPieces({ audioLoaded: false, fullKit: false, guide: true, enabled })).toEqual(["kick", "snare"]);
    expect(voicedPieces({ audioLoaded: false, fullKit: true, guide: false, enabled: PIECE_ORDER })).toEqual([]);
  });
});
