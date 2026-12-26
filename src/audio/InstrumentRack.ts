import { LOOKAHEAD_S } from "../pieces/mapping";
import type { AudioClock } from "./AudioClock";
import type { InstrumentNote, InstrumentPart } from "./instrumentParts";
import { rampAudioParam } from "./midiMix";

/**
 * One gain per melodic part, scheduled on the same lookahead as the drum guide.
 * Mute, solo, and volume smoothly ramp those gains (~15 ms) without clicks/pops.
 * The drum chart stays on the kit sample engine.
 */
export class InstrumentRack {
  private parts: InstrumentPart[] = [];
  private audible = new Set<string>();
  private volumes = new Map<string, number>();
  private forceAllAudible = false;
  private scheduled = new Set<string>();
  private cursor = new Map<string, number>();
  private gains = new Map<string, GainNode>();
  private live: { stop: (when?: number) => void }[] = [];
  private master: GainNode | null = null;

  constructor(private clock: AudioClock) {}

  load(parts: InstrumentPart[]) {
    this.silence();
    this.parts = parts;
    this.audible = new Set();
    this.volumes.clear();
  }

  setAudible(ids: ReadonlySet<string>) {
    this.audible = new Set(ids);
    this.applyGains();
  }

  setVolume(id: string, volume: number) {
    const clamped = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
    this.volumes.set(id, clamped);
    this.applyGains();
  }

  getVolume(id: string): number {
    return this.volumes.get(id) ?? 1;
  }

  /** When recorded audio is suspended (e.g. altered tempo), unmute all MIDI melodic parts. */
  setForceAllAudible(on: boolean) {
    if (this.forceAllAudible === on) return;
    this.forceAllAudible = on;
    if (!on) this.silence();
    this.applyGains();
  }

  private targetGain(id: string): number {
    if (!this.forceAllAudible && !this.audible.has(id)) return 0;
    return this.volumes.get(id) ?? 1;
  }

  private isPartAudible(id: string): boolean {
    return this.targetGain(id) > 1e-4;
  }

  silence() {
    this.scheduled.clear();
    this.cursor.clear();
    const at = this.clock.ctx?.currentTime ?? 0;
    for (const node of this.live) {
      try {
        node.stop(at);
      } catch {
        /* already finished */
      }
    }
    this.live = [];
  }

  schedule() {
    if (!this.clock.playing || this.clock.paused || !this.parts.length) return;
    const ctx = this.clock.ctx;
    if (!ctx) return;
    this.ensure(ctx);
    const now = this.clock.now();
    const horizon = now + LOOKAHEAD_S + 0.02;
    for (const part of this.parts) {
      if (!this.isPartAudible(part.id)) continue;
      const gain = this.gains.get(part.id);
      if (!gain) continue;
      let index = this.cursor.get(part.id) ?? 0;
      while (index < part.notes.length && this.clock.timeForBeat(part.notes[index].beat) < now - 0.05) index += 1;
      this.cursor.set(part.id, index);
      for (let i = index; i < part.notes.length; i++) {
        const note = part.notes[i];
        const when = this.clock.timeForBeat(note.beat);
        if (when > horizon) break;
        const key = `${part.id}:${i}`;
        if (this.scheduled.has(key)) continue;
        this.scheduled.add(key);
        this.play(ctx, gain, when, note);
      }
    }
  }

  private ensure(ctx: AudioContext) {
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.clock.outputNode());
    }
    const live = new Set(this.parts.map((part) => part.id));
    for (const [id, gain] of this.gains) {
      if (live.has(id)) continue;
      gain.disconnect();
      this.gains.delete(id);
    }
    for (const part of this.parts) {
      if (this.gains.has(part.id)) continue;
      const gain = ctx.createGain();
      gain.gain.value = this.targetGain(part.id);
      gain.connect(this.master);
      this.gains.set(part.id, gain);
    }
  }

  private applyGains() {
    const ctx = this.clock.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [id, gain] of this.gains) {
      rampAudioParam(gain.gain, this.targetGain(id), now);
    }
  }

  private play(ctx: AudioContext, bus: GainNode, when: number, note: InstrumentNote) {
    const osc = ctx.createOscillator();
    const tone = ctx.createGain();
    osc.type = note.midi < 52 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(440 * 2 ** ((note.midi - 69) / 12), when);
    const peak = 0.08 + (note.velocity / 127) * 0.12;
    const rate = Math.max(0.05, this.clock.playbackRate || 1);
    const dur = Math.max(0.06, Math.min(1.6, (note.durationBeats * this.clock.beatDuration(note.beat)) / rate));
    tone.gain.setValueAtTime(0.0001, when);
    tone.gain.exponentialRampToValueAtTime(peak, when + 0.02);
    tone.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(tone);
    tone.connect(bus);
    osc.start(when);
    osc.stop(when + dur + 0.02);
    this.live.push(osc);
    if (this.live.length > 64) this.live.splice(0, this.live.length - 64);
  }
}
