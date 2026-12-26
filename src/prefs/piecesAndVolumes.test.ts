import { describe, expect, it } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { KIT_PROFILES } from "../input/kitProfile";
import { ProgressStore } from "../learn/progress";
import { MemoryStorage } from "../learn/storage";
import { PIECE_ORDER } from "../pieces/mapping";
import { piecesInScore, visibleLanes } from "../render/laneLayout";
import {
  GlobalSettingsStore,
  defaultMixerVolumesPatch,
} from "./globalSettings";

describe("Per-profile enabledPieces isolation (tom_mid bug) & full audio volume persistence", () => {
  it("keeps tom_mid enabled on Adult profile when playing a song without tom_mid and switching between profiles", () => {
    const storage = new MemoryStorage();
    const store = new ProgressStore({ storage });

    const adultRes = store.create("André", { experienceMode: "adult" });
    const kidsRes = store.create("Liz", { experienceMode: "kids" });
    expect(adultRes.ok && kidsRes.ok).toBe(true);
    if (!adultRes.ok || !kidsRes.ok) return;

    const adultId = adultRes.player.id;
    const kidsId = kidsRes.player.id;

    // Both profiles start with all pieces including tom_mid
    expect(adultRes.player.prefs.enabledPieces).toContain("tom_mid");
    expect(kidsRes.player.prefs.enabledPieces).toContain("tom_mid");

    // Visual song-lane filter for a song that does NOT contain tom_mid is purely derived
    const songWithoutTomMid = [
      { piece: "kick" },
      { piece: "snare" },
      { piece: "hihat_closed" },
    ];
    const visualLanes = visibleLanes({
      mode: "song",
      songPieces: piecesInScore(songWithoutTomMid),
      kitPieces: KIT_PROFILES["alesis-nitro-pro"].pieces,
    });
    expect(visualLanes).not.toContain("tom_mid");

    // Kids profile explicitly disables tom_mid and ride in its own profile prefs
    store.patchPrefs(kidsId, {
      enabledPieces: ["kick", "snare", "hihat_closed", "tom_high", "tom_floor"],
    });

    // Reloading ProgressStore from storage keeps Adult's tom_mid intact and isolated from Kids
    const reloaded = new ProgressStore({ storage });
    const adultAfter = reloaded.players().find((p) => p.id === adultId);
    const kidsAfter = reloaded.players().find((p) => p.id === kidsId);

    expect(adultAfter?.prefs.enabledPieces).toContain("tom_mid");
    expect(adultAfter?.prefs.enabledPieces).toEqual([...PIECE_ORDER]);
    expect(kidsAfter?.prefs.enabledPieces).not.toContain("tom_mid");
  });

  it("persists and restores masterVolume, masterMuted, and all individual track/channel volumes cleanly", () => {
    const storage = new MemoryStorage();
    const store = new GlobalSettingsStore(storage);

    store.patchAudio({
      masterVolume: 0.62,
      masterMuted: true,
      backingVolume: 0.7,
      metronomeVolume: 0.55,
      padVolume: 0.4,
      trackVolumes: {
        drums: 0.35,
        bass: 0.9,
        other: 0.8,
        vocals: 0.65,
        song: 0.72,
      },
      trackMutes: {
        drums: true,
        vocals: false,
      },
      midiDrumVolumes: {
        kick: 0.95,
        snare: 0.85,
        toms: 0.75,
      },
      midiDrumMutes: {
        cymbals: true,
      },
      midiDrumMasterVolume: 0.68,
      midiDrumMasterMuted: false,
    });

    // Reloading store (simulating page refresh or opening a different song) restores every value
    const reloaded = new GlobalSettingsStore(storage);
    const audio = reloaded.get().audio;
    expect(audio.masterVolume).toBe(0.62);
    expect(audio.masterMuted).toBe(true);
    expect(audio.backingVolume).toBe(0.7);
    expect(audio.metronomeVolume).toBe(0.55);
    expect(audio.padVolume).toBe(0.4);
    expect(audio.trackVolumes).toEqual({
      drums: 0.35,
      bass: 0.9,
      other: 0.8,
      vocals: 0.65,
      song: 0.72,
    });
    expect(audio.trackMutes).toEqual({ drums: true, vocals: false });
    expect(audio.midiDrumVolumes).toEqual({ kick: 0.95, snare: 0.85, toms: 0.75 });
    expect(audio.midiDrumMutes).toEqual({ cymbals: true });
    expect(audio.midiDrumMasterVolume).toBe(0.68);

    // Unmuting restores the remembered masterVolume (0.62) without jumping to 100%
    reloaded.patchAudio({ masterMuted: false });
    expect(reloaded.get().audio.masterMuted).toBe(false);
    expect(reloaded.get().audio.masterVolume).toBe(0.62);

    // "Restaurar volumes" resets master + all individual track volumes back to clean defaults
    reloaded.patchAudio(defaultMixerVolumesPatch());
    const resetAudio = reloaded.get().audio;
    expect(resetAudio.masterVolume).toBe(0.85);
    expect(resetAudio.masterMuted).toBe(false);
    expect(resetAudio.trackVolumes).toEqual({});
    expect(resetAudio.trackMutes).toEqual({});
    expect(resetAudio.midiDrumVolumes).toEqual({});
    expect(resetAudio.midiDrumMasterVolume).toBe(1);
  });

  it("drives a unified masterGainNode on AudioClock with smooth setTargetAtTime ramping and mute memory", () => {
    const calls: Array<{ target: number; time: number; tc: number }> = [];
    const fakeDest = { kind: "destination" } as unknown as AudioDestinationNode;
    const connectedTo: unknown[] = [];
    const fakeGainNode = {
      gain: {
        value: 1,
        setTargetAtTime(target: number, time: number, tc: number) {
          calls.push({ target, time, tc });
          this.value = target;
        },
      },
      connect(dest: unknown) {
        connectedTo.push(dest);
      },
    } as unknown as GainNode;
    const fakeCtx = {
      currentTime: 1.5,
      state: "running",
      destination: fakeDest,
      createGain: () => fakeGainNode,
    } as unknown as AudioContext;

    const clock = new AudioClock();
    clock.ctx = fakeCtx;
    clock.setMasterGain(0.6, false);

    // Lazily creates single masterGainNode connected before ctx.destination at 0.6
    const out = clock.outputNode();
    expect(out).toBe(fakeGainNode);
    expect(connectedTo).toEqual([fakeDest]);
    expect(fakeGainNode.gain.value).toBe(0.6);

    // Muting ramps smoothly to 0 while remembering 0.6
    clock.setMasterGain(0.6, true);
    expect(clock.getMasterGain()).toEqual({ volume: 0.6, muted: true, effective: 0 });
    expect(calls[calls.length - 1]?.target).toBe(0);

    // Unmuting ramps smoothly back to 0.6
    clock.setMasterGain(0.6, false);
    expect(clock.getMasterGain()).toEqual({ volume: 0.6, muted: false, effective: 0.6 });
    expect(calls[calls.length - 1]?.target).toBe(0.6);
  });
});
