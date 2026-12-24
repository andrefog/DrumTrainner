import type { InputKind } from "./bindings";

export type InputSource = InputKind | "pointer";

/**
 * MIDI drum controllers generate their own zero-latency audio on the hardware module.
 * Synthesize hit audio only for non-MIDI sources (keyboard, gamepad/Rock Band kit, pointer taps).
 */
export function shouldPlayHitSound(
  source: InputSource,
  hitSoundEnabled: boolean,
  muteInternalPads = false,
): boolean {
  return hitSoundEnabled && !muteInternalPads && source !== "midi";
}
