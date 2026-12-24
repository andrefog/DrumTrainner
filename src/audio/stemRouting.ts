import type { StemId } from "../types/score";
import type { StemMuteState } from "./stemCatalog";

export type MixControls = {
  mute: StemMuteState;
  solo: StemId | null;
  volumes: Partial<Record<StemId, number>>;
  fullMixEnabled: boolean;
};

/** Linear gain for one stem after mute, solo, and the full-mix bypass. */
export function routedGain(id: StemId, controls: MixControls): number {
  if (controls.fullMixEnabled) return 0;
  const volume = controls.volumes[id] ?? 1;
  if (controls.solo) return controls.solo === id ? volume : 0;
  return controls.mute[id] ? 0 : volume;
}

/** Mute, solo, and per-stem volume. The audio graph only reads `routedGain`. */
export class StemRouter {
  mute: StemMuteState;
  solo: StemId | null = null;
  volumes: Partial<Record<StemId, number>> = {};
  fullMixEnabled = false;
  fullMixVolume = 1;
  masterVolume = 0.85;
  suspended = false;
  /** Song audio silenced for MIDI Mode, independent of the kit fallback. */
  silenced = false;

  constructor(initial: StemMuteState) {
    this.mute = { ...initial };
  }

  controls(): MixControls {
    return {
      mute: this.mute,
      solo: this.solo,
      volumes: this.volumes,
      fullMixEnabled: this.fullMixEnabled,
    };
  }

  gainFor(id: StemId): number {
    return routedGain(id, this.controls());
  }

  reset(initial: StemMuteState) {
    this.mute = { ...initial };
    this.solo = null;
    this.fullMixVolume = 1;
  }

  setMuted(id: StemId, muted: boolean) {
    this.mute[id] = muted;
  }

  setVolume(id: StemId, volume: number) {
    this.volumes[id] = Math.min(1, Math.max(0, volume));
  }

  setFullMixVolume(volume: number) {
    this.fullMixVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
  }

  setSolo(id: StemId | null) {
    this.solo = id;
  }

  setMaster(volume: number) {
    this.masterVolume = Math.min(1, Math.max(0, volume));
  }

  setSuspended(on: boolean) {
    this.suspended = on;
  }

  setSilenced(on: boolean) {
    this.silenced = on;
  }

  setFullMix(on: boolean, available: boolean) {
    this.fullMixEnabled = on && available;
  }
}
