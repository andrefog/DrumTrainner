declare module "signalsmith-stretch" {
  export interface SignalsmithSchedule {
    /** AudioContext time (seconds) when the change takes effect at the output. */
    output?: number;
    /** Internal key used by SignalsmithStretch v1.3.2 to purge future scheduled segments. */
    outputTime?: number;
    /** Whether the node is actively processing audio. */
    active?: boolean;
    /** Position inside the loaded input buffer, in seconds. */
    input?: number;
    /** Playback speed multiplier (e.g. 0.5 = half speed, 1 = original). */
    rate?: number;
    /** Pitch shift in semitones (0 preserves original pitch). */
    semitones?: number;
    /** Tonality limit in Hz (default 8000). */
    tonalityHz?: number;
    formantSemitones?: number;
    formantCompensation?: boolean;
    formantBaseHz?: number;
    loopStart?: number;
    loopEnd?: number;
  }

  export interface SignalsmithConfig {
    blockMs?: number | null;
    intervalMs?: number;
    splitComputation?: boolean;
    preset?: "default" | "cheaper";
  }

  export interface SignalsmithStretchNode extends AudioWorkletNode {
    inputTime: number;
    configure(config: SignalsmithConfig): Promise<void>;
    latency(): Promise<number>;
    setUpdateInterval(seconds: number, callback?: (inputTime: number) => void): Promise<void>;
    schedule(change: SignalsmithSchedule, adjustPrevious?: boolean): Promise<SignalsmithSchedule>;
    start(when?: number | SignalsmithSchedule, offset?: number, duration?: number, rate?: number, semitones?: number): Promise<SignalsmithSchedule>;
    stop(when?: number): Promise<SignalsmithSchedule>;
    addBuffers(channels: Float32Array[], transfer?: Transferable[]): Promise<number>;
    dropBuffers(toSeconds?: number): Promise<{ start: number; end: number }>;
  }

  export default function SignalsmithStretch(
    audioContext: BaseAudioContext,
    options?: AudioWorkletNodeOptions,
  ): Promise<SignalsmithStretchNode>;
}
