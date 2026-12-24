import { describe, expect, it, vi } from "vitest";
import { PIECE_ORDER } from "../pieces/mapping";
import { AudioClock } from "./AudioClock";
import { isFullKit, kitAudioChoice, voicedPieces } from "./kitPlayback";
import { StemMixer } from "./StemMixer";

describe("kit audio fallback & stem preservation", () => {
  it("keeps real audio while every piece is selected and falls back to MIDI only when stems are not separated", () => {
    expect(isFullKit(PIECE_ORDER)).toBe(true);
    expect(isFullKit(["kick", "snare"])).toBe(false);
    expect(kitAudioChoice(true, true)).toEqual({ source: "audio", suspendAudio: false, warn: false });
    expect(kitAudioChoice(true, false, false)).toEqual({ source: "midi", suspendAudio: true, warn: true });
    // Separated stems: NEVER suspend vocals/guitar/bass — only replace the drum stem
    expect(kitAudioChoice(true, false, true)).toEqual({
      source: "audio",
      suspendAudio: false,
      replaceDrumStemOnly: true,
      warn: false,
    });
    expect(kitAudioChoice(false, false)).toEqual({ source: "midi", suspendAudio: false, warn: false });
  });

  it("voices only the selected pieces when the drum channel is active and stays silent when drums are muted", () => {
    const enabled = ["kick", "snare"] as const;
    expect(voicedPieces({ audioLoaded: true, fullKit: false, guide: false, enabled, drumsChannelOn: true })).toEqual([
      "kick",
      "snare",
    ]);
    // Drum channel muted -> disabling a piece must NOT turn WAV drum replacement on
    expect(voicedPieces({ audioLoaded: true, fullKit: false, guide: false, enabled, drumsChannelOn: false })).toEqual([]);
    expect(voicedPieces({ audioLoaded: true, fullKit: false, guide: true, enabled, drumsChannelOn: false })).toEqual([]);
    expect(voicedPieces({ audioLoaded: true, fullKit: true, guide: false, enabled: PIECE_ORDER })).toEqual([]);
    expect(voicedPieces({ audioLoaded: true, fullKit: true, guide: true, enabled: PIECE_ORDER })).toEqual(PIECE_ORDER);
    expect(voicedPieces({ audioLoaded: false, fullKit: false, guide: true, enabled })).toEqual(["kick", "snare"]);
    expect(voicedPieces({ audioLoaded: false, fullKit: true, guide: false, enabled: PIECE_ORDER })).toEqual([]);
  });

  it("reconnects StemMixer audio automatically when unsuspending during active playback", () => {
    const clock = new AudioClock();
    clock.playing = true;
    clock.paused = false;
    const mixer = new StemMixer(clock);
    const syncSpy = vi.spyOn(mixer, "syncToTransport").mockImplementation(() => {});

    mixer.setSuspended(true);
    expect(syncSpy).not.toHaveBeenCalled();

    // Re-enabling all pieces unsuspends StemMixer and must immediately resync transport
    mixer.setSuspended(false);
    expect(syncSpy).toHaveBeenCalledTimes(1);
  });
});
