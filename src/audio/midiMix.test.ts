import { describe, expect, it, vi } from "vitest";
import type { PieceId, Score } from "../types/score";
import { AudioClock } from "./AudioClock";
import { InstrumentRack } from "./InstrumentRack";
import { isNonMusicalGameplayTrack, melodicPartsFromMidi } from "./instrumentParts";
import {
  MIDI_GAIN_FADE_SEC,
  NO_AUDIO_TOOLTIP,
  allMidiDrumsMuted,
  buildMidiDrumGroups,
  initialMidiDrumMix,
  isDrumPieceAudibleInMidi,
  resolveDynamicMixPanelState,
  setMidiDrumGroupVolume,
  toggleAllMidiDrums,
  toggleMidiDrumGroupMute,
} from "./midiMix";
import { StemMixer } from "./StemMixer";
import { Synth } from "./Synth";
import { ScoreLoop } from "../score/ScoreLoop";

function createFakeAudioContext(initialTime = 1) {
  let currentTime = initialTime;
  const ramps: Array<{ target: number; endTime: number }> = [];
  const startedSources: Array<{ stopped: boolean }> = [];

  const makeParam = (initial = 1) => ({
    value: initial,
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn((v: number) => {
      param.value = v;
    }),
    linearRampToValueAtTime: vi.fn((target: number, endTime: number) => {
      ramps.push({ target, endTime });
      param.value = target;
    }),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });

  let param: ReturnType<typeof makeParam>;
  const makeGain = () => {
    param = makeParam(1);
    return {
      gain: param,
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  };

  const ctx = {
    state: "running" as AudioContextState,
    sampleRate: 44100,
    destination: { connect: vi.fn() },
    get currentTime() {
      return currentTime;
    },
    setCurrentTime(next: number) {
      currentTime = next;
    },
    resume: vi.fn(async () => {}),
    createGain: vi.fn(() => makeGain()),
    createOscillator: vi.fn(() => ({
      type: "sine",
      frequency: makeParam(440),
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })),
    createBuffer: vi.fn((ch: number, len: number, sr: number) => ({
      numberOfChannels: ch,
      length: len,
      sampleRate: sr,
      duration: len / sr,
      getChannelData: () => new Float32Array(len),
    })),
    createBufferSource: vi.fn(() => {
      const record = { stopped: false };
      startedSources.push(record);
      return {
        buffer: null as AudioBuffer | null,
        playbackRate: { value: 1 },
        detune: makeParam(0),
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => {
          record.stopped = true;
        }),
      };
    }),
    createBiquadFilter: vi.fn(() => ({
      type: "lowpass",
      frequency: makeParam(1000),
      Q: makeParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
  };

  return { ctx: ctx as unknown as AudioContext & { setCurrentTime(next: number): void }, ramps, startedSources };
}

describe("dynamic Mix panel & MIDI Mode", () => {
  const sampleNotes: { piece: PieceId }[] = [
    { piece: "kick" },
    { piece: "snare" },
    { piece: "hihat_closed" },
    { piece: "tom_high" },
    { piece: "crash" },
  ];

  it("unseparated MP3: MIDI shows separated MIDI tracks; returning to Áudio shows ONLY Música + Separar trilhas", () => {
    const audioBefore = resolveDynamicMixPanelState({
      listenMode: "song",
      separated: false,
      hasSongAudio: true,
      stemIds: ["other"],
      melodicParts: [{ id: "midi-1", label: "Baixo" }],
      chartNotes: sampleNotes,
      canSeparate: true,
    });
    expect(audioBefore.activeSource).toBe("audio");
    expect(audioBefore.audioDisabled).toBe(false);
    expect(audioBefore.view.kind).toBe("audio-single");
    if (audioBefore.view.kind === "audio-single") {
      expect(audioBefore.view.songRow.label).toBe("Música");
      expect(audioBefore.view.showSeparateButton).toBe(true);
    }

    const midiActive = resolveDynamicMixPanelState({
      listenMode: "none",
      separated: false,
      hasSongAudio: true,
      stemIds: ["other"],
      melodicParts: [{ id: "midi-1", label: "Baixo" }],
      chartNotes: sampleNotes,
      canSeparate: true,
    });
    expect(midiActive.activeSource).toBe("midi");
    expect(midiActive.view.kind).toBe("midi");
    if (midiActive.view.kind === "midi") {
      expect(midiActive.view.drumGroups.map((g) => g.label)).toEqual([
        "Bumbo",
        "Caixa",
        "Chimbal",
        "Tons",
        "Pratos",
      ]);
      expect(midiActive.view.melodicTracks.map((t) => t.label)).toEqual(["Baixo"]);
      expect(midiActive.view.collapseDrumsIntoGroup).toBe(true);
    }

    const audioAgain = resolveDynamicMixPanelState({
      listenMode: "song",
      separated: false,
      hasSongAudio: true,
      stemIds: ["other"],
      melodicParts: [{ id: "midi-1", label: "Baixo" }],
      chartNotes: sampleNotes,
      canSeparate: true,
    });
    expect(audioAgain.activeSource).toBe("audio");
    expect(audioAgain.view.kind).toBe("audio-single");
  });

  it("separated MP3: Áudio shows separated audio stems; MIDI shows separated MIDI tracks", () => {
    const separatedAudio = resolveDynamicMixPanelState({
      listenMode: "stems",
      separated: true,
      hasSongAudio: true,
      stemIds: ["drums", "vocals", "bass", "other"],
      melodicParts: [],
      chartNotes: sampleNotes,
      canSeparate: true,
    });
    expect(separatedAudio.activeSource).toBe("audio");
    expect(separatedAudio.view.kind).toBe("audio-separated");
    if (separatedAudio.view.kind === "audio-separated") {
      expect(separatedAudio.view.rows.map((r) => r.label)).toEqual([
        "Bateria",
        "Voz",
        "Baixo",
        "Guitarra",
      ]);
    }
  });

  it("song without MP3: locks to MIDI Mode, shows MIDI tracks directly, and disables Áudio with exact PT-BR tooltip", () => {
    const noAudio = resolveDynamicMixPanelState({
      listenMode: "song", // even if caller asks for audio, missing audio forces MIDI
      separated: false,
      hasSongAudio: false,
      stemIds: [],
      melodicParts: [],
      chartNotes: [{ piece: "kick" }, { piece: "snare" }, { piece: "hihat_closed" }],
      canSeparate: false,
    });

    expect(noAudio.activeSource).toBe("midi");
    expect(noAudio.audioDisabled).toBe(true);
    expect(noAudio.audioDisabledTitle).toBe(NO_AUDIO_TOOLTIP);
    expect(noAudio.audioDisabledTitle).toBe("Esta música não possui faixa de áudio MP3");
    expect(noAudio.view.kind).toBe("midi");
    if (noAudio.view.kind === "midi") {
      expect(noAudio.view.drumGroups.map((g) => g.label)).toEqual(["Bumbo", "Caixa", "Chimbal"]);
      expect(noAudio.view.collapseDrumsIntoGroup).toBe(false);
    }
  });

  it("filters Clone Hero / Rock Band gameplay tracks (PART GUITAR, PART BASS, PART KEYS, BEAT, EVENTS) out of MIDI Mix", () => {
    expect(isNonMusicalGameplayTrack("PART GUITAR")).toBe(true);
    expect(isNonMusicalGameplayTrack("PART BASS")).toBe(true);
    expect(isNonMusicalGameplayTrack("PART KEYS")).toBe(true);
    expect(isNonMusicalGameplayTrack("PART DRUMS")).toBe(true);
    expect(isNonMusicalGameplayTrack("PART VOCALS")).toBe(true);
    expect(isNonMusicalGameplayTrack("BEAT")).toBe(true);
    expect(isNonMusicalGameplayTrack("EVENTS")).toBe(true);
    expect(isNonMusicalGameplayTrack("VENUE")).toBe(true);
    expect(isNonMusicalGameplayTrack("HARM1")).toBe(true);
    expect(isNonMusicalGameplayTrack("T1 GEMS")).toBe(true);

    expect(isNonMusicalGameplayTrack("Piano")).toBe(false);
    expect(isNonMusicalGameplayTrack("Bass")).toBe(false);
    expect(isNonMusicalGameplayTrack("Electric Guitar")).toBe(false);

    const parts = melodicPartsFromMidi(
      {
        ppq: 480,
        tracks: [
          { name: "PART DRUMS", channel: 9, notes: [{ tick: 0, value: 36, velocity: 100, durationTicks: 120 }] },
          { name: "PART GUITAR", channel: 0, notes: [{ tick: 0, value: 96, velocity: 100, durationTicks: 120 }] },
          { name: "PART BASS", channel: 1, notes: [{ tick: 0, value: 96, velocity: 100, durationTicks: 120 }] },
          { name: "PART KEYS", channel: 2, notes: [{ tick: 0, value: 96, velocity: 100, durationTicks: 120 }] },
          { name: "BEAT", channel: 0, notes: [{ tick: 0, value: 12, velocity: 100, durationTicks: 120 }] },
          { name: "EVENTS", channel: 0, notes: [{ tick: 0, value: 60, velocity: 100, durationTicks: 120 }] },
          { name: "Acoustic Bass", channel: 3, notes: [{ tick: 480, value: 28, velocity: 90, durationTicks: 240 }] },
          { name: "Grand Piano", channel: 4, notes: [{ tick: 960, value: 60, velocity: 85, durationTicks: 240 }] },
        ],
      },
      0,
    );

    expect(parts.map((p) => p.label)).toEqual(["Baixo", "Teclado"]);
    // Genuine low bass note E1 (MIDI 28) is preserved faithfully (not wrapped out-of-tune)
    expect(parts[0].notes[0].midi).toBe(28);
    expect(parts[1].notes[0].midi).toBe(60);
  });

  it("muting a MIDI drum piece (Caixa) blocks scheduling its notes while other pieces play, and unmuting resumes in sync with ~15 ms GainNode fade", () => {
    const { ctx, ramps } = createFakeAudioContext(1.0);
    const clock = new AudioClock();
    clock.ctx = ctx;
    clock.bpm = 120; // 0.5s per beat
    clock.playing = true;
    clock.paused = false;
    clock.guide = true;
    clock.origin = 1.0;
    clock.startBeat = 0;

    const synth = new Synth(clock);
    synth.setMix({ drumKitMode: "synth" });
    const guideHitSpy = vi.spyOn(synth, "guideHit");
    const loop = new ScoreLoop(clock, synth);

    const score: Score = {
      version: 1,
      title: "Test MIDI Drums",
      bpm: 120,
      timeSignature: [4, 4],
      audio: { drums: null, backing: null },
      sections: [{ id: "s1", name: "A", kind: "groove", startBar: 0, barCount: 2 }],
      notes: [
        { piece: "kick", bar: 0, t: 0, vel: 100 },
        { piece: "snare", bar: 0, t: 0.1, vel: 100 },
        { piece: "hihat_closed", bar: 0, t: 0.1, vel: 90 },
        { piece: "kick", bar: 0, t: 2, vel: 100 },
        { piece: "snare", bar: 0, t: 2.1, vel: 100 },
      ],
    };
    loop.load(score, true);
    loop.ensureFuture(0);

    // Mute ONLY Caixa (snare)
    let mix = initialMidiDrumMix(false);
    mix = toggleMidiDrumGroupMute(mix, "snare");
    synth.applyGuideDrumMix(mix);
    loop.guidePieceFilter = (piece) => isDrumPieceAudibleInMidi(mix, piece);

    // Window around beat 0 (t = 1.0s): kick (0) and hihat_closed (0.1) MUST play, snare (0.1) MUST NOT!
    loop.scheduleGuideWindow();
    const firstBatchPieces = guideHitSpy.mock.calls.map((call) => call[0]);
    expect(firstBatchPieces).toContain("kick");
    expect(firstBatchPieces).toContain("hihat_closed");
    expect(firstBatchPieces).not.toContain("snare");

    // Advance clock to beat 2 (t = 2.0s) and re-enable Caixa (snare)
    ctx.setCurrentTime(2.0);
    mix = toggleMidiDrumGroupMute(mix, "snare");
    synth.applyGuideDrumMix(mix);
    loop.guidePieceFilter = (piece) => isDrumPieceAudibleInMidi(mix, piece);

    guideHitSpy.mockClear();
    loop.scheduleGuideWindow();
    const resumedBatch = guideHitSpy.mock.calls;
    expect(resumedBatch.map((call) => call[0])).toEqual(["kick", "snare"]);
    // Resumed snare note at beat 2.1 schedules at exact AudioContext time 2.05s (no burst of past beat 0.1!)
    expect(resumedBatch[1][1]).toBeCloseTo(2.05, 5);

    // Now mute Caixa again -> verifies ~15 ms smooth GainNode ramp
    ramps.length = 0;
    mix = toggleMidiDrumGroupMute(mix, "snare");
    synth.applyGuideDrumMix(mix);
    expect(ramps.some((r) => r.target === 0 && Math.abs(r.endTime - (2.0 + MIDI_GAIN_FADE_SEC)) < 1e-6)).toBe(true);

    // Toggle "Sem bateria" mutes all drum groups at once
    const groups = buildMidiDrumGroups(score.notes);
    const allMuted = toggleAllMidiDrums(mix, groups);
    expect(allMidiDrumsMuted(allMuted, groups)).toBe(true);
    expect(isDrumPieceAudibleInMidi(allMuted, "kick")).toBe(false);
    expect(isDrumPieceAudibleInMidi(allMuted, "hihat_closed")).toBe(false);

    // Adjust drum group volume unmutes and sets exact gain
    const volAdjusted = setMidiDrumGroupVolume(mix, "snare", 0.65);
    expect(volAdjusted.muted.snare).toBe(false);
    expect(volAdjusted.volumes.snare).toBeCloseTo(0.65, 5);
  });

  it("InstrumentRack mutes/unmutes and adjusts volume with ~15 ms smooth fade and skips muted tracks in scheduler", () => {
    const { ctx, ramps } = createFakeAudioContext(1.0);
    const clock = new AudioClock();
    clock.ctx = ctx;
    clock.bpm = 120;
    clock.playing = true;
    clock.paused = false;
    clock.origin = 1.0;
    clock.startBeat = 0;

    const rack = new InstrumentRack(clock);
    rack.load([
      { id: "midi-bass", label: "Baixo", notes: [{ beat: 0.05, midi: 40, durationBeats: 0.5, velocity: 100 }] },
      { id: "midi-keys", label: "Teclado", notes: [{ beat: 0.05, midi: 60, durationBeats: 0.5, velocity: 100 }] },
    ]);

    // Enable only Baixo, keep Teclado muted
    rack.setAudible(new Set(["midi-bass"]));
    rack.schedule();
    expect(ctx.createOscillator).toHaveBeenCalledTimes(1);

    // Change Baixo volume to 0.5 -> triggers ~15 ms linear ramp
    ramps.length = 0;
    rack.setVolume("midi-bass", 0.5);
    expect(ramps.some((r) => r.target === 0.5 && Math.abs(r.endTime - (1.0 + MIDI_GAIN_FADE_SEC)) < 1e-6)).toBe(true);

    // Mute Baixo -> triggers ~15 ms fade to 0
    ramps.length = 0;
    rack.setAudible(new Set());
    expect(ramps.some((r) => r.target === 0 && Math.abs(r.endTime - (1.0 + MIDI_GAIN_FADE_SEC)) < 1e-6)).toBe(true);
  });

  it("StemMixer.setSilenced(true) stops MP3 sources immediately so MIDI never overlaps, and setSilenced(false) resumes in sync", () => {
    const { ctx, startedSources } = createFakeAudioContext(2.0);
    const clock = new AudioClock();
    clock.ctx = ctx;
    clock.bpm = 120;
    clock.playing = true;
    clock.paused = false;
    clock.origin = 2.0;
    clock.startBeat = 0;

    const mixer = new StemMixer(clock);
    const fakeBuf = ctx.createBuffer(2, 44100 * 10, 44100);
    mixer.loadUserBacking(fakeBuf, "song.mp3");
    expect(mixer.isPlaying()).toBe(true);
    expect(startedSources.length).toBeGreaterThan(0);

    // Switch to MIDI Mode -> original MP3 stops immediately (zero overlap)
    mixer.setSilenced(true);
    expect(mixer.isPlaying()).toBe(false);
    expect(startedSources.every((s) => s.stopped)).toBe(true);

    // Switch back to Áudio -> resumes seamlessly synced to AudioContext.currentTime
    const prevCount = startedSources.length;
    mixer.setSilenced(false);
    expect(mixer.isPlaying()).toBe(true);
    expect(startedSources.length).toBeGreaterThan(prevCount);
  });
});
