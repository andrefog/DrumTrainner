import { createContext, useContext } from "react";
import type { AudioOutputProfileId } from "../audio/outputLatency";

export type AudioSessionContextValue = {
  outputProfile: AudioOutputProfileId;
  outputLatencyMs: number;
  toggleOutputProfile: () => void;
  openResync: (suggestedBpm?: number) => void;
  runWithSessionSync: (suggestedBpm: number, proceed: () => void) => void;
};

const AudioSessionContext = createContext<AudioSessionContextValue | null>(null);

export const AudioSessionProvider = AudioSessionContext.Provider;

export function useAudioSession(): AudioSessionContextValue | null {
  return useContext(AudioSessionContext);
}
