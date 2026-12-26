import {
  DEFAULT_ROOM_AMBIENCE,
  DrumSampleEngine,
  type DrumKitSoundMode,
  type PlayHitOptions,
} from "../engine/drumSampleEngine";
import {
  sharedGlobalSettingsStore,
  type GlobalAudioSettings,
  type GlobalSettingsStore,
} from "../prefs/globalSettings";
import type { PieceId } from "../types/score";
import type { AudioClock } from "./AudioClock";
import {
  MIDI_DRUM_GROUPS,
  drumGroupForPiece,
  effectiveDrumGroupGain,
  rampAudioParam,
  type MidiDrumGroupId,
  type MidiDrumMixState,
} from "./midiMix";

type HitSpec = {
  type: "sine" | "square" | "sawtooth" | "triangle" | "highpass";
  f0: number;
  f1?: number;
  dur: number;
  gain: number;
  noise?: boolean;
};

const SPECS: Record<string, HitSpec> = {
  kick: { type: "sine", f0: 140, f1: 48, dur: 0.22, gain: 0.55 },
  snare: { type: "triangle", f0: 220, f1: 160, dur: 0.14, gain: 0.35, noise: true },
  hihat_closed: { type: "highpass", f0: 8000, dur: 0.05, gain: 0.2, noise: true },
  hihat_open: { type: "highpass", f0: 7000, dur: 0.28, gain: 0.18, noise: true },
  hihat_pedal: { type: "highpass", f0: 5000, dur: 0.04, gain: 0.16, noise: true },
  tom_high: { type: "sine", f0: 260, f1: 180, dur: 0.16, gain: 0.35 },
  tom_mid: { type: "sine", f0: 190, f1: 120, dur: 0.18, gain: 0.38 },
  tom_floor: { type: "sine", f0: 130, f1: 80, dur: 0.22, gain: 0.4 },
  ride: { type: "square", f0: 520, f1: 480, dur: 0.35, gain: 0.12 },
  crash: { type: "sawtooth", f0: 600, f1: 300, dur: 0.55, gain: 0.16, noise: true },
};

export type DrumHitOptions = Omit<PlayHitOptions, "gainScale">;

export type SynthMix = {
  /** Master volume multiplier (synced into `AudioClock.setMasterGain`). */
  masterVolume: number;
  /** Master mute toggle (synced into `AudioClock.setMasterGain`). */
  masterMuted?: boolean;
  metronomeVolume: number;
  padVolume: number;
  muteInternalPads: boolean;
  drumKitMode: DrumKitSoundMode;
  roomAmbience: number;
};

/** Map persisted global audio preferences to SynthMix (DRY across GameEngine, Studio, and Editor). */
export function audioSettingsToSynthMix(audio: GlobalAudioSettings): SynthMix {
  return {
    masterVolume: audio.masterVolume,
    masterMuted: audio.masterMuted,
    metronomeVolume: audio.metronomeVolume,
    padVolume: audio.padVolume,
    muteInternalPads: audio.muteInternalPads,
    drumKitMode: audio.drumKitMode,
    roomAmbience: audio.roomAmbience,
  };
}

/** Sync a Synth instance with the shared global audio settings store and return an unsubscribe callback. */
export function bindSynthToGlobalAudio(
  synth: Synth,
  store: GlobalSettingsStore = sharedGlobalSettingsStore(),
): () => void {
  const apply = () => synth.setMix(audioSettingsToSynthMix(store.get().audio));
  apply();
  return store.subscribe(apply);
}

export type EarlyPreloadTarget = Pick<Window, "addEventListener" | "removeEventListener">;

/**
 * Start non-blocking acoustic sample loading before the first Play or pad hit,
 * strictly within browser autoplay rules:
 * 1. Immediately prefetches manifest + WAV bytes (no AudioContext created).
 * 2. Decodes into AudioBuffers as soon as an AudioContext exists or on the
 *    first user gesture (`pointerdown` / `keydown`).
 * 3. Recovers failed fetches automatically when the browser fires `online`.
 */
export function armEarlySamplePreload(
  synth: Synth,
  target: EarlyPreloadTarget | null = typeof window !== "undefined" ? window : null,
): () => void {
  if (synth.getMix().drumKitMode !== "acoustic") return () => {};

  void synth.prefetchSamples();
  if (synth.hasAudioContext()) {
    void synth.preloadSamples();
  }

  if (!target) return () => {};

  let gestureArmed = !synth.hasAudioContext();
  const gestureOpts: AddEventListenerOptions = { capture: true, passive: true };

  const onFirstGesture = () => {
    if (!gestureArmed) return;
    gestureArmed = false;
    target.removeEventListener("pointerdown", onFirstGesture, gestureOpts);
    target.removeEventListener("keydown", onFirstGesture, gestureOpts);
    void synth.preloadSamples();
  };

  if (gestureArmed) {
    target.addEventListener("pointerdown", onFirstGesture, gestureOpts);
    target.addEventListener("keydown", onFirstGesture, gestureOpts);
  }

  const onOnline = () => {
    synth.sampleEngine.notifyOnline();
  };
  target.addEventListener("online", onOnline);

  return () => {
    if (gestureArmed) {
      gestureArmed = false;
      target.removeEventListener("pointerdown", onFirstGesture, gestureOpts);
      target.removeEventListener("keydown", onFirstGesture, gestureOpts);
    }
    target.removeEventListener("online", onOnline);
  };
}

/**
 * True when a note carries `graceHand` AND does not already have a separate companion grace note
 * immediately preceding it on the same piece (as in rudiment exercises like `flam-facil`).
 */
export function shouldScheduleFlamHit(
  notes: readonly { piece: PieceId; beat: number; graceHand?: string }[],
  target: { piece: PieceId; beat: number; graceHand?: string },
): boolean {
  if (!target.graceHand || target.piece === "kick" || target.piece === "hihat_pedal") {
    return false;
  }
  for (const other of notes) {
    if (other === target || other.piece !== target.piece || other.graceHand != null) continue;
    const delta = target.beat - other.beat;
    if (delta > 1e-4 && delta <= 0.12) return false;
  }
  return true;
}

export class Synth {
  readonly sampleEngine: DrumSampleEngine;
  private sticks: Array<{ stop: (when?: number) => void }> = [];
  private noiseCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private openHatGains: Array<{ gain: GainNode; endsAt: number }> = [];
  private guideGroupCtx: AudioContext | null = null;
  private guideGroupGains = new Map<MidiDrumGroupId, GainNode>();
  private guideGroupTargets: Record<MidiDrumGroupId, number> = {
    kick: 1,
    snare: 1,
    hihat: 1,
    toms: 1,
    cymbals: 1,
  };
  private mix: SynthMix = {
    masterVolume: 0.85,
    masterMuted: false,
    metronomeVolume: 0.8,
    padVolume: 0.85,
    muteInternalPads: false,
    drumKitMode: "acoustic",
    roomAmbience: DEFAULT_ROOM_AMBIENCE,
  };

  constructor(
    private clock: AudioClock,
    sampleEngine?: DrumSampleEngine,
  ) {
    this.sampleEngine =
      sampleEngine ??
      new DrumSampleEngine({
        mode: this.mix.drumKitMode,
        roomAmbience: this.mix.roomAmbience,
        outputNode: () => this.clock.outputNode(),
        fallback: (pieceId, when, velocity, gainScale, destination) =>
          this.synthesizeVoice(this.clock.ensure(), pieceId, when, velocity, gainScale, destination),
        onChokeOpenHat: (when) => this.chokeOpenHat(when),
      });
  }

  setMix(patch: Partial<SynthMix>) {
    const prevMode = this.mix.drumKitMode;
    this.mix = {
      masterVolume: patch.masterVolume !== undefined ? clamp01(patch.masterVolume) : this.mix.masterVolume,
      masterMuted: patch.masterMuted !== undefined ? Boolean(patch.masterMuted) : Boolean(this.mix.masterMuted),
      metronomeVolume: patch.metronomeVolume !== undefined ? clamp01(patch.metronomeVolume) : this.mix.metronomeVolume,
      padVolume: patch.padVolume !== undefined ? clamp01(patch.padVolume) : this.mix.padVolume,
      muteInternalPads: patch.muteInternalPads !== undefined ? patch.muteInternalPads : this.mix.muteInternalPads,
      drumKitMode:
        patch.drumKitMode === "acoustic" || patch.drumKitMode === "synth"
          ? patch.drumKitMode
          : this.mix.drumKitMode,
      roomAmbience: patch.roomAmbience !== undefined ? clamp01(patch.roomAmbience) : this.mix.roomAmbience,
    };
    this.clock.setMasterGain(this.mix.masterVolume, Boolean(this.mix.masterMuted));
    this.sampleEngine.setMode(this.mix.drumKitMode);
    this.sampleEngine.setRoomAmbience(this.mix.roomAmbience);
    if (prevMode !== "acoustic" && this.mix.drumKitMode === "acoustic" && this.clock.ctx) {
      void this.sampleEngine.preload(this.clock.ctx);
    }
  }

  getMix(): SynthMix {
    return { ...this.mix };
  }

  hasAudioContext(): boolean {
    return this.clock.ctx !== null;
  }

  /** Prefetch acoustic drum manifest and WAV bytes without touching AudioContext (autoplay-safe). */
  prefetchSamples(): Promise<boolean> {
    if (this.mix.drumKitMode !== "acoustic") return Promise.resolve(false);
    return this.sampleEngine.prefetch();
  }

  /** Warm up acoustic drum sample decoding after a user gesture (non-blocking). */
  preloadSamples(): Promise<boolean> {
    if (this.mix.drumKitMode !== "acoustic") return Promise.resolve(false);
    try {
      return this.sampleEngine.preload(this.clock.ensure());
    } catch {
      /* AudioContext unavailable */
      return Promise.resolve(false);
    }
  }

  dispose() {
    this.cancelSticks();
    this.clearGuideGroupGains();
    this.sampleEngine.dispose();
  }

  /**
   * Apply per-drum-group mute/volume state for MIDI guide playback,
   * ramping each group's GainNode over ~15 ms to prevent clicks/pops.
   * Pass `null` to restore unity gain for all groups.
   */
  applyGuideDrumMix(state: MidiDrumMixState | null) {
    const ctx = this.clock.ctx;
    const now = ctx?.currentTime ?? 0;
    for (const group of MIDI_DRUM_GROUPS) {
      const target = state ? effectiveDrumGroupGain(state, group.id) : 1;
      this.guideGroupTargets[group.id] = target;
      const gain = this.guideGroupGains.get(group.id);
      if (gain && ctx) {
        rampAudioParam(gain.gain, target, now);
      }
    }
  }

  private clearGuideGroupGains() {
    for (const gain of this.guideGroupGains.values()) {
      try {
        gain.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.guideGroupGains.clear();
    this.guideGroupCtx = null;
  }

  private ensureGuideGroupGain(ctx: AudioContext, groupId: MidiDrumGroupId): GainNode {
    if (this.guideGroupCtx !== ctx) {
      this.clearGuideGroupGains();
      this.guideGroupCtx = ctx;
    }
    const existing = this.guideGroupGains.get(groupId);
    if (existing) return existing;
    const gain = ctx.createGain();
    gain.gain.value = this.guideGroupTargets[groupId] ?? 1;
    gain.connect(this.sampleEngine.ensureMasterInput(ctx));
    this.guideGroupGains.set(groupId, gain);
    return gain;
  }

  private metronomeGain(): number {
    return this.mix.metronomeVolume;
  }

  private padGain(bypassMute: boolean): number {
    if (!bypassMute && this.mix.muteInternalPads) return 0;
    return this.mix.padVolume;
  }

  /** Reusable 1-second white-noise buffer per AudioContext (zero per-hit buffer allocations or RNG loops). */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseCtx === ctx) return this.noiseBuffer;
    const len = Math.max(1, Math.floor(ctx.sampleRate));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseCtx = ctx;
    this.noiseBuffer = buf;
    return buf;
  }

  /** Short stick click for the 4-beat count-in. Tracked so a cancel can cut it. */
  stick(when: number, accent: boolean) {
    const scale = this.metronomeGain();
    if (scale <= 0.001) return;
    const ctx = this.clock.ensure();
    const osc = ctx.createOscillator();
    const tone = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(accent ? 1760 : 1240, when);
    tone.gain.setValueAtTime(0.0001, when);
    tone.gain.exponentialRampToValueAtTime(Math.max(0.0002, (accent ? 0.22 : 0.13) * scale), when + 0.001);
    tone.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
    osc.connect(tone);
    tone.connect(this.clock.outputNode());
    osc.start(when);
    osc.stop(when + 0.05);

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const noise = ctx.createGain();
    noise.gain.setValueAtTime(Math.max(0.0002, (accent ? 0.28 : 0.16) * scale), when);
    noise.gain.exponentialRampToValueAtTime(0.0001, when + 0.03);
    src.connect(noise);
    noise.connect(this.clock.outputNode());
    src.start(when, Math.random() * 0.5, 0.04);
    this.sticks.push(osc, src);
  }

  cancelSticks() {
    const at = this.clock.ctx?.currentTime ?? 0;
    for (const node of this.sticks) {
      try {
        node.stop(at);
      } catch {
        /* already finished */
      }
    }
    this.sticks = [];
  }

  /** Quiet tick when a dock card is turned off. */
  muteClick() {
    const ctx = this.clock.ensure();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const tone = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.045);
    tone.gain.setValueAtTime(0.0001, t);
    tone.gain.exponentialRampToValueAtTime(0.045, t + 0.004);
    tone.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(tone);
    tone.connect(this.clock.outputNode());
    osc.start(t);
    osc.stop(t + 0.06);
  }

  click(when: number, accent: boolean) {
    const scale = this.metronomeGain();
    if (scale <= 0.001) return;
    const ctx = this.clock.ensure();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(accent ? 1320 : 880, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (accent ? 0.22 : 0.12) * scale), when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + (accent ? 0.07 : 0.045));
    o.connect(g);
    g.connect(this.clock.outputNode());
    o.start(when);
    o.stop(when + 0.09);
  }

  /** Choke any ringing open hi-hat when a closed or pedal hi-hat strike occurs. */
  private chokeOpenHat(when: number) {
    if (!this.openHatGains.length) return;
    for (const entry of this.openHatGains) {
      if (entry.endsAt <= when) continue;
      try {
        entry.gain.gain.cancelScheduledValues(when);
        entry.gain.gain.setTargetAtTime(0.0001, when, 0.008);
      } catch {
        /* already finished */
      }
    }
    this.openHatGains = this.openHatGains.filter((entry) => entry.endsAt > when);
  }

  /** Player pad feedback hit — honors the global "Silenciar som interno dos pads" toggle. */
  padHit(pieceId: PieceId, when: number | null, vel: number, options?: DrumHitOptions): boolean {
    if (this.mix.muteInternalPads) return false;
    return this.hit(pieceId, when, vel, false, options);
  }

  /**
   * Play a drum piece at Web Audio time `when` (or immediately when null).
   * Routes through `DrumSampleEngine` (acoustic samples with automatic per-voice synth fallback).
   */
  hit(
    pieceId: PieceId,
    when: number | null,
    vel: number,
    bypassPadMute = true,
    options?: DrumHitOptions,
  ): boolean {
    const scale = this.padGain(bypassPadMute);
    if (scale <= 0.001) return false;
    const ctx = this.clock.ensure();
    return this.sampleEngine.playHit(ctx, pieceId, when, vel, {
      ...options,
      gainScale: scale,
    });
  }

  /**
   * Schedule a MIDI guide drum hit routed through its per-drum-group GainNode
   * so muting or adjusting a drum piece volume applies an instant click-free ~15 ms fade
   * without affecting the player's own live pad/MIDI strikes.
   */
  guideHit(
    pieceId: PieceId,
    when: number | null,
    vel: number,
    options?: DrumHitOptions,
  ): boolean {
    const groupId = drumGroupForPiece(pieceId);
    if ((this.guideGroupTargets[groupId] ?? 1) <= 1e-4) return false;
    const scale = this.padGain(true);
    if (scale <= 0.001) return false;
    const ctx = this.clock.ensure();
    const destination = this.ensureGuideGroupGain(ctx, groupId);
    return this.sampleEngine.playHit(ctx, pieceId, when, vel, {
      ...options,
      gainScale: scale,
      destination,
    });
  }

  /** Pure Web Audio oscillator/noise drum synthesizer (used directly in synth mode and as fallback). */
  private synthesizeVoice(
    ctx: AudioContext,
    pieceId: PieceId,
    when: number,
    vel: number,
    scale: number,
    destination?: AudioNode,
  ): boolean {
    if (scale <= 0.001) return false;
    const v = Math.max(0.05, Math.min(1, (vel || 100) / 127));
    const t = when;
    if (pieceId === "hihat_closed" || pieceId === "hihat_pedal") {
      this.chokeOpenHat(t);
    }
    const s = SPECS[pieceId] || SPECS.snare;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, s.gain * v * scale), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + s.dur);
    g.connect(destination ?? this.clock.outputNode());
    if (pieceId === "hihat_open") {
      this.openHatGains = this.openHatGains.filter((entry) => entry.endsAt > t);
      this.openHatGains.push({ gain: g, endsAt: t + s.dur });
    }

    if (s.noise) {
      const buf = this.getNoiseBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const maxOffset = Math.max(0, buf.duration - s.dur - 0.02);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      if (s.type === "highpass") {
        const f = ctx.createBiquadFilter();
        f.type = "highpass";
        f.frequency.value = s.f0;
        src.connect(f);
        f.connect(g);
      } else {
        src.connect(g);
      }
      src.start(t, offset, s.dur);
    }
    if (s.type !== "highpass") {
      const o = ctx.createOscillator();
      o.type = s.type;
      o.frequency.setValueAtTime(s.f0, t);
      if (s.f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, s.f1), t + s.dur * 0.85);
      o.connect(g);
      o.start(t);
      o.stop(t + s.dur);
    }
    return true;
  }

  /** Short 1-bar rock groove preview scheduled strictly on AudioContext.currentTime. */
  async playTestGroove(): Promise<boolean> {
    if (this.mix.masterMuted || this.mix.masterVolume <= 0.001) return false;
    const ctx = this.clock.ensure();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (this.mix.drumKitMode === "acoustic") {
      await this.sampleEngine.preload(ctx);
    }
    const savedPad = this.mix.padVolume;
    const effectivePad = savedPad <= 0.01 ? 0.75 : savedPad;
    if (effectivePad !== savedPad) this.mix = { ...this.mix, padVolume: effectivePad };
    try {
      const start = ctx.currentTime + 0.04;
      const step = 0.135; // ~111 BPM eighth-note groove
      for (let i = 0; i < 8; i++) {
        const t = start + i * step;
        this.hit("hihat_closed", t, i % 2 === 0 ? 105 : 74, true, { isPreview: true });
        if (i === 0 || i === 4 || i === 5) this.hit("kick", t, 118, true, { isPreview: true });
        if (i === 2 || i === 6) this.hit("snare", t, 112, true, { isPreview: true });
      }
      const end = start + 8 * step;
      this.hit("kick", end, 122, true, { isPreview: true });
      this.hit("crash", end, 112, true, { isPreview: true });
    } finally {
      if (effectivePad !== savedPad) this.mix = { ...this.mix, padVolume: savedPad };
    }
    return true;
  }

  /** 4-beat metronome calibration test scheduled on AudioContext.currentTime. */
  async playMetronomeTest(bpm = 100): Promise<boolean> {
    if (this.metronomeGain() <= 0.001) return false;
    const ctx = this.clock.ensure();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    const start = ctx.currentTime + 0.04;
    const beatSec = 60 / Math.max(40, Math.min(220, bpm));
    for (let i = 0; i < 4; i++) {
      this.click(start + i * beatSec, i === 0);
    }
    return true;
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}
