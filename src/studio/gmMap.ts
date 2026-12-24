import type { StudioVoiceId } from "./types";

/** General MIDI percussion → the 9 canonical studio voices. Pedal hats fold into closed hat. */
export function gmNoteToVoice(note: number): StudioVoiceId | null {
  if (note === 35 || note === 36) return "kick";
  if (note === 37 || note === 38 || note === 40) return "snare";
  if (note === 42 || note === 44 || note === 22 || note === 23) return "hihat_closed";
  if (note === 46 || note === 26) return "hihat_open";
  if (note === 48 || note === 50) return "tom_high";
  if (note === 45 || note === 47) return "tom_mid";
  if (note === 41 || note === 43 || note === 58) return "tom_floor";
  if (note === 51 || note === 53 || note === 59) return "ride";
  if (note === 49 || note === 52 || note === 55 || note === 57) return "crash";
  return null;
}
