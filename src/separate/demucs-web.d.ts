declare module "demucs-web" {
  export const CONSTANTS: {
    SAMPLE_RATE: number;
    FFT_SIZE: number;
    HOP_SIZE: number;
    TRAINING_SAMPLES: number;
    MODEL_SPEC_BINS: number;
    MODEL_SPEC_FRAMES: number;
    SEGMENT_OVERLAP: number;
    TRACKS: readonly ["drums", "bass", "other", "vocals"];
    DEFAULT_MODEL_URL: string;
  };

  export type TrackSpectrogram = {
    leftReal: Float32Array;
    leftImag: Float32Array;
    rightReal: Float32Array;
    rightImag: Float32Array;
  };

  export function prepareModelInput(
    leftChannel: Float32Array,
    rightChannel: Float32Array,
  ): {
    waveform: Float32Array;
    magSpec: Float32Array;
    numBins: number;
    numFrames: number;
    originalLength: number;
  };

  export function standaloneMask(freqOutput: Float32Array): TrackSpectrogram[];

  export function standaloneIspec(
    trackSpec: TrackSpectrogram,
    targetLength: number,
  ): { left: Float32Array; right: Float32Array };

  export class DemucsProcessor {
    constructor(options: {
      ort: typeof import("onnxruntime-web");
      sessionOptions?: import("onnxruntime-web").InferenceSession.SessionOptions;
      onProgress?: (info: { progress: number; currentSegment: number; totalSegments: number }) => void;
      onLog?: (phase: string, message: string) => void;
      onDownloadProgress?: (loaded: number, total: number) => void;
    });
    loadModel(pathOrBuffer?: string | ArrayBuffer): Promise<unknown>;
    separate(left: Float32Array, right: Float32Array): Promise<{
      drums: { left: Float32Array; right: Float32Array };
      bass: { left: Float32Array; right: Float32Array };
      other: { left: Float32Array; right: Float32Array };
      vocals: { left: Float32Array; right: Float32Array };
    }>;
  }
}
