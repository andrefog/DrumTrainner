import { describe, expect, it, vi } from "vitest";
import type { Stereo } from "./audio";
import {
  buildCheckpointSignature,
  CHECKPOINT_FORMAT_VERSION,
  CHECKPOINT_QUOTA_WARNING,
  chunkRecordId,
  MAX_ABANDONED_CHECKPOINTS,
  peekCheckpointSummary,
  separateButtonLabel,
  type CheckpointChunk,
  type CheckpointMeta,
  type CheckpointStorage,
} from "./checkpoint";
import { persistSeparationAndCleanupCheckpoint } from "./run";
import type { StoredSeparation } from "./idb";
import {
  createOnnxSegmentRunner,
  separateWithCheckpoints,
  type SegmentResult,
  type SegmentRunner,
  type StreamingProgress,
} from "./streamingSeparator";

/**
 * In-memory atomic CheckpointStorage mimicking IndexedDB single-transaction
 * commit semantics (`commitSegment` is all-or-nothing) with injectable faults.
 */
class MemoryCheckpointStorage implements CheckpointStorage {
  metas = new Map<string, CheckpointMeta>();
  chunks = new Map<string, CheckpointChunk>();
  commitCount = 0;
  onBeforeCommit?: (meta: CheckpointMeta, chunk: CheckpointChunk, store: MemoryCheckpointStorage) => void;

  async readMeta(hash: string): Promise<CheckpointMeta | null> {
    return this.metas.get(hash) ?? null;
  }

  async commitSegment(meta: CheckpointMeta, chunk: CheckpointChunk): Promise<void> {
    // Run fault hook BEFORE mutating either store to mirror IndexedDB transaction rollback on abort/error.
    this.onBeforeCommit?.(meta, chunk, this);
    const clonedMeta: CheckpointMeta = {
      ...meta,
      tailOutputs: meta.tailOutputs.slice(0),
      tailWeights: meta.tailWeights.slice(0),
    };
    const clonedChunk: CheckpointChunk = {
      ...chunk,
      pcm16: chunk.pcm16.slice(0),
      scales: chunk.scales.slice(0),
    };
    this.chunks.set(clonedChunk.id, clonedChunk);
    this.metas.set(clonedMeta.hash, clonedMeta);
    this.commitCount += 1;
  }

  async readChunk(hash: string, segmentIndex: number): Promise<CheckpointChunk | null> {
    return this.chunks.get(chunkRecordId(hash, segmentIndex)) ?? null;
  }

  async deleteCheckpoint(hash: string): Promise<void> {
    this.metas.delete(hash);
    for (const [id, chunk] of [...this.chunks.entries()]) {
      if (chunk.hash === hash) this.chunks.delete(id);
    }
  }

  async listMetas(): Promise<CheckpointMeta[]> {
    return [...this.metas.values()];
  }

  async clearAll(): Promise<void> {
    this.metas.clear();
    this.chunks.clear();
  }
}

/** Deterministic non-trivial synthetic audio fixture. */
function makeStereoSignal(length: number): Stereo {
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    left[i] = 0.45 * Math.sin(i * 0.037) + 0.25 * Math.cos(i * 0.113);
    right[i] = 0.4 * Math.cos(i * 0.029) - 0.3 * Math.sin(i * 0.089);
  }
  return { left, right };
}

/**
 * Deterministic synthetic segment separator whose outputs depend non-linearly on the
 * segment's samples and position inside the window (including slight >1.0 peaks to
 * exercise peak scaling without clipping).
 */
function makeSyntheticRunner(windowSize: number): {
  runner: SegmentRunner;
  calls: number[];
} {
  const calls: number[] = [];
  const runner: SegmentRunner = async (segLeft, segRight): Promise<SegmentResult> => {
    calls.push(calls.length);
    const makeTrack = (gainL: number, gainR: number, phaseOffset: number): Stereo => {
      const left = new Float32Array(windowSize);
      const right = new Float32Array(windowSize);
      for (let i = 0; i < windowSize; i++) {
        const env = 0.8 + 0.3 * Math.sin((i + phaseOffset) * 0.02);
        left[i] = segLeft[i] * gainL * env + segRight[i] * 0.12;
        right[i] = segRight[i] * gainR * env - segLeft[i] * 0.09;
      }
      return { left, right };
    };
    return {
      tracks: [
        makeTrack(0.75, 0.7, 0),
        makeTrack(0.55, 0.6, 17),
        makeTrack(1.15, 1.05, 43), // intentionally >1.0 peak to verify scale headroom
        makeTrack(0.35, 0.45, 91),
      ],
    };
  };
  return { runner, calls };
}

/** Exact raw Float32 reference mirroring `demucs-web/src/processor.js` lines 213–349. */
async function runFloat32Reference(
  left: Float32Array,
  right: Float32Array,
  originalLength: number,
  windowSize: number,
  overlap: number,
  runSegment: SegmentRunner,
): Promise<[Stereo, Stereo, Stereo, Stereo]> {
  const totalSamples = left.length;
  const stride = Math.floor(windowSize * (1 - overlap));
  const outputs: [Stereo, Stereo, Stereo, Stereo] = [
    { left: new Float32Array(totalSamples), right: new Float32Array(totalSamples) },
    { left: new Float32Array(totalSamples), right: new Float32Array(totalSamples) },
    { left: new Float32Array(totalSamples), right: new Float32Array(totalSamples) },
    { left: new Float32Array(totalSamples), right: new Float32Array(totalSamples) },
  ];
  const weights = new Float32Array(totalSamples);

  for (let start = 0; start < totalSamples; start += stride) {
    const end = Math.min(start + windowSize, totalSamples);
    const segmentLength = end - start;
    const segLeft = new Float32Array(windowSize);
    const segRight = new Float32Array(windowSize);
    segLeft.set(left.subarray(start, end));
    segRight.set(right.subarray(start, end));
    const segOut = await runSegment(segLeft, segRight);

    const overlapWindow = new Float32Array(segmentLength);
    for (let i = 0; i < segmentLength; i++) {
      const fadeIn = Math.min(i / (stride * 0.5), 1);
      const fadeOut = Math.min((segmentLength - i) / (stride * 0.5), 1);
      overlapWindow[i] = Math.min(fadeIn, fadeOut);
    }

    for (let t = 0; t < 4; t++) {
      for (let i = 0; i < segmentLength; i++) {
        outputs[t].left[start + i] += segOut.tracks[t].left[i] * overlapWindow[i];
        outputs[t].right[start + i] += segOut.tracks[t].right[i] * overlapWindow[i];
      }
    }
    for (let i = 0; i < segmentLength; i++) {
      weights[start + i] += overlapWindow[i];
    }
  }

  for (let t = 0; t < 4; t++) {
    for (let i = 0; i < totalSamples; i++) {
      if (weights[i] > 0) {
        outputs[t].left[i] /= weights[i];
        outputs[t].right[i] /= weights[i];
      }
    }
  }

  return outputs.map((s) => ({
    left: s.left.slice(0, originalLength),
    right: s.right.slice(0, originalLength),
  })) as [Stereo, Stereo, Stereo, Stereo];
}

describe("separation checkpointing & streaming overlap-add", () => {
  const WINDOW = 1000;
  const OVERLAP = 0.25; // stride = 750, tail = 250
  const TOTAL_SAMPLES = 4200; // ceil(4200 / 750) = 6 segments
  const ORIGINAL_LENGTH = 4150;
  const HASH = "abc123songhash";
  const MODEL_ID = "https://example.test/htdemucs_embedded.onnx";

  it("saves one durable checkpoint per finished segment and matches the raw Float32 overlap-add reference", async () => {
    const signal = makeStereoSignal(TOTAL_SAMPLES);
    const storage = new MemoryCheckpointStorage();
    const { runner } = makeSyntheticRunner(WINDOW);
    const refRunner = makeSyntheticRunner(WINDOW).runner;
    const progressLog: StreamingProgress[] = [];

    const streaming = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: runner,
      storage,
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
      onProgress: (info) => progressLog.push(info),
    });

    // 6 segments => 6 durable commits
    expect(streaming.totalSegments).toBe(6);
    expect(storage.commitCount).toBe(6);
    expect(storage.metas.get(HASH)?.completedSegments).toBe(6);
    for (let i = 0; i < 6; i++) {
      expect(await storage.readChunk(HASH, i)).not.toBeNull();
    }
    expect(progressLog[0]).toMatchObject({ currentSegment: 1, totalSegments: 6, completedSegments: 0, resumedFrom: 0 });
    expect(progressLog.at(-1)).toMatchObject({ currentSegment: 6, totalSegments: 6, completedSegments: 6, progress: 1 });

    // Compare against exact raw Float32 DemucsProcessor overlap-add reference
    const reference = await runFloat32Reference(signal.left, signal.right, ORIGINAL_LENGTH, WINDOW, OVERLAP, refRunner);
    const stems = [streaming.drums, streaming.bass, streaming.other, streaming.vocals];
    for (let t = 0; t < 4; t++) {
      expect(stems[t].left.length).toBe(ORIGINAL_LENGTH);
      expect(stems[t].right.length).toBe(ORIGINAL_LENGTH);
      let maxDiff = 0;
      for (let i = 0; i < ORIGINAL_LENGTH; i++) {
        maxDiff = Math.max(
          maxDiff,
          Math.abs(stems[t].left[i] - reference[t].left[i]),
          Math.abs(stems[t].right[i] - reference[t].right[i]),
        );
      }
      // Scaled Int16 provides >96 dB SNR (~1.5e-5 per-unit quantization step) even with peaks >1.0
      expect(maxDiff).toBeLessThan(6e-5);
    }
  });

  it("resumes from the next segment after interruption, skips finished segments, and matches uninterrupted output bit-for-bit", async () => {
    const signal = makeStereoSignal(TOTAL_SAMPLES);

    // 1. Uninterrupted run
    const cleanStorage = new MemoryCheckpointStorage();
    const uninterrupted = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: makeSyntheticRunner(WINDOW).runner,
      storage: cleanStorage,
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
    });

    // 2. First run aborts right after segment 3/6 finishes committing
    const resumedStorage = new MemoryCheckpointStorage();
    const abort = new AbortController();
    const firstPassRunner = makeSyntheticRunner(WINDOW);
    await expect(
      separateWithCheckpoints({
        hash: HASH,
        left: signal.left,
        right: signal.right,
        originalLength: ORIGINAL_LENGTH,
        modelId: MODEL_ID,
        runSegment: firstPassRunner.runner,
        storage: resumedStorage,
        signal: abort.signal,
        trainingSamples: WINDOW,
        segmentOverlap: OVERLAP,
        onProgress: (info) => {
          if (info.completedSegments === 3) abort.abort();
        },
      }),
    ).rejects.toThrow(/cancelada/i);

    expect(firstPassRunner.calls).toHaveLength(3);
    expect(resumedStorage.metas.get(HASH)?.completedSegments).toBe(3);

    // Peek summary without decoding audio
    const summary = await peekCheckpointSummary(HASH, MODEL_ID, resumedStorage);
    expect(summary).toMatchObject({ hash: HASH, completedSegments: 3, totalSegments: 6 });

    // 3. Second run resumes from segment 4/6 and finishes
    const secondPassRunner = makeSyntheticRunner(WINDOW);
    const resumeProgress: StreamingProgress[] = [];
    const resumed = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: secondPassRunner.runner,
      storage: resumedStorage,
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
      onProgress: (info) => resumeProgress.push(info),
    });

    // Skipped segments 0, 1, 2 -> ran only segments 3, 4, 5
    expect(secondPassRunner.calls).toHaveLength(3);
    expect(resumed.resumedFrom).toBe(3);
    expect(resumeProgress[0]).toMatchObject({
      currentSegment: 4,
      totalSegments: 6,
      completedSegments: 3,
      resumedFrom: 3,
    });

    // Output matches uninterrupted run bit-for-bit across all 4 stereo stems (including overlap-add & weights)
    expect(resumed.drums.left).toEqual(uninterrupted.drums.left);
    expect(resumed.drums.right).toEqual(uninterrupted.drums.right);
    expect(resumed.bass.left).toEqual(uninterrupted.bass.left);
    expect(resumed.bass.right).toEqual(uninterrupted.bass.right);
    expect(resumed.other.left).toEqual(uninterrupted.other.left);
    expect(resumed.other.right).toEqual(uninterrupted.other.right);
    expect(resumed.vocals.left).toEqual(uninterrupted.vocals.left);
    expect(resumed.vocals.right).toEqual(uninterrupted.vocals.right);
  });

  it("falls back to the previous good segment when a crash/abort occurs mid-write", async () => {
    const signal = makeStereoSignal(TOTAL_SAMPLES);
    const storage = new MemoryCheckpointStorage();

    // Baseline uninterrupted output
    const uninterrupted = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: makeSyntheticRunner(WINDOW).runner,
      storage: new MemoryCheckpointStorage(),
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
    });

    // Crash mid-write when attempting to commit segment 4 (index 3) after 1..3 succeeded
    const crashAbort = new AbortController();
    storage.onBeforeCommit = (meta) => {
      if (meta.completedSegments === 4) {
        // Simulate sudden process/tab kill before IndexedDB transaction completes
        crashAbort.abort();
        throw new DOMException("Transaction aborted mid-write", "AbortError");
      }
    };

    const pass1 = makeSyntheticRunner(WINDOW);
    await expect(
      separateWithCheckpoints({
        hash: HASH,
        left: signal.left,
        right: signal.right,
        originalLength: ORIGINAL_LENGTH,
        modelId: MODEL_ID,
        runSegment: pass1.runner,
        storage,
        signal: crashAbort.signal,
        trainingSamples: WINDOW,
        segmentOverlap: OVERLAP,
      }),
    ).rejects.toThrow();

    // Durable state is STILL segment 3 (segment 4 chunk was rolled back and previous checkpoint was preserved)
    storage.onBeforeCommit = undefined;
    expect(storage.metas.get(HASH)?.completedSegments).toBe(3);
    expect(await storage.readChunk(HASH, 3)).toBeNull();

    // Resuming picks up cleanly at segment 4/6 and produces exact uninterrupted output
    const pass2 = makeSyntheticRunner(WINDOW);
    const resumed = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: pass2.runner,
      storage,
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
    });
    expect(resumed.resumedFrom).toBe(3);
    expect(pass2.calls).toHaveLength(3);
    expect(resumed.drums.left).toEqual(uninterrupted.drums.left);
    expect(resumed.vocals.right).toEqual(uninterrupted.vocals.right);
  });

  it("silently discards incompatible or corrupt checkpoints and starts cleanly from segment 1", async () => {
    const signal = makeStereoSignal(TOTAL_SAMPLES);
    const validSig = buildCheckpointSignature({
      modelId: MODEL_ID,
      sampleRate: 44100,
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
      totalSamples: TOTAL_SAMPLES,
      originalLength: ORIGINAL_LENGTH,
    });

    const cases: Array<{ label: string; mutate: (s: MemoryCheckpointStorage) => Promise<void> }> = [
      {
        label: "different modelId",
        mutate: async (s) => {
          const meta = s.metas.get(HASH)!;
          s.metas.set(HASH, { ...meta, modelId: "https://example.test/htdemucs_v2.onnx" });
        },
      },
      {
        label: "different formatVersion",
        mutate: async (s) => {
          const meta = s.metas.get(HASH)!;
          s.metas.set(HASH, { ...meta, formatVersion: CHECKPOINT_FORMAT_VERSION + 99 });
        },
      },
      {
        label: "different originalLength",
        mutate: async (s) => {
          const meta = s.metas.get(HASH)!;
          s.metas.set(HASH, { ...meta, originalLength: validSig.originalLength + 10 });
        },
      },
      {
        label: "truncated tailOutputs buffer",
        mutate: async (s) => {
          const meta = s.metas.get(HASH)!;
          s.metas.set(HASH, { ...meta, tailOutputs: new ArrayBuffer(8) });
        },
      },
      {
        label: "missing committed chunk",
        mutate: async (s) => {
          s.chunks.delete(chunkRecordId(HASH, 1));
        },
      },
    ];

    for (const testCase of cases) {
      const storage = new MemoryCheckpointStorage();
      const abort = new AbortController();
      await expect(
        separateWithCheckpoints({
          hash: HASH,
          left: signal.left,
          right: signal.right,
          originalLength: ORIGINAL_LENGTH,
          modelId: MODEL_ID,
          runSegment: makeSyntheticRunner(WINDOW).runner,
          storage,
          signal: abort.signal,
          trainingSamples: WINDOW,
          segmentOverlap: OVERLAP,
          onProgress: (info) => {
            if (info.completedSegments === 3) abort.abort();
          },
        }),
      ).rejects.toThrow();

      await testCase.mutate(storage);

      const warnings: string[] = [];
      const runnerInfo = makeSyntheticRunner(WINDOW);
      const out = await separateWithCheckpoints({
        hash: HASH,
        left: signal.left,
        right: signal.right,
        originalLength: ORIGINAL_LENGTH,
        modelId: MODEL_ID,
        runSegment: runnerInfo.runner,
        storage,
        trainingSamples: WINDOW,
        segmentOverlap: OVERLAP,
        onCheckpointWarning: (msg) => warnings.push(msg),
      });

      expect(out.resumedFrom, testCase.label).toBe(0);
      expect(runnerInfo.calls, testCase.label).toHaveLength(6);
      expect(warnings, testCase.label).toEqual([]);
    }
  });

  it("handles QuotaExceededError gracefully: continues without checkpoints, warns honestly in PT-BR, and still matches output", async () => {
    const signal = makeStereoSignal(TOTAL_SAMPLES);
    const uninterrupted = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: makeSyntheticRunner(WINDOW).runner,
      storage: new MemoryCheckpointStorage(),
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
    });

    const storage = new MemoryCheckpointStorage();
    storage.onBeforeCommit = (meta) => {
      if (meta.completedSegments >= 3) {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      }
    };

    const warnings: string[] = [];
    const output = await separateWithCheckpoints({
      hash: HASH,
      left: signal.left,
      right: signal.right,
      originalLength: ORIGINAL_LENGTH,
      modelId: MODEL_ID,
      runSegment: makeSyntheticRunner(WINDOW).runner,
      storage,
      trainingSamples: WINDOW,
      segmentOverlap: OVERLAP,
      onCheckpointWarning: (msg) => warnings.push(msg),
    });

    expect(output.usedCheckpoint).toBe(false);
    expect(warnings).toEqual([CHECKPOINT_QUOTA_WARNING]);
    // Partial checkpoint was cleaned up from IDB to free space
    expect(storage.metas.get(HASH)).toBeUndefined();
    // Output still matches uninterrupted output bit-for-bit!
    expect(output.drums.left).toEqual(uninterrupted.drums.left);
    expect(output.bass.right).toEqual(uninterrupted.bass.right);
    expect(output.other.left).toEqual(uninterrupted.other.left);
    expect(output.vocals.right).toEqual(uninterrupted.vocals.right);
  });

  it("prunes abandoned checkpoints beyond MAX_ABANDONED_CHECKPOINTS (LRU)", async () => {
    const signal = makeStereoSignal(TOTAL_SAMPLES);
    const storage = new MemoryCheckpointStorage();

    const makePartial = async (hash: string) => {
      const abort = new AbortController();
      await expect(
        separateWithCheckpoints({
          hash,
          left: signal.left,
          right: signal.right,
          originalLength: ORIGINAL_LENGTH,
          modelId: MODEL_ID,
          runSegment: makeSyntheticRunner(WINDOW).runner,
          storage,
          signal: abort.signal,
          trainingSamples: WINDOW,
          segmentOverlap: OVERLAP,
          onProgress: (info) => {
            if (info.completedSegments === 1) abort.abort();
          },
        }),
      ).rejects.toThrow();
    };

    await makePartial("song-1");
    storage.metas.set("song-1", { ...storage.metas.get("song-1")!, updatedAt: 1000 });
    await makePartial("song-2");
    storage.metas.set("song-2", { ...storage.metas.get("song-2")!, updatedAt: 2000 });
    await makePartial("song-3");

    expect(MAX_ABANDONED_CHECKPOINTS).toBe(2);
    // Oldest abandoned checkpoint ("song-1") was pruned; "song-2" and "song-3" remain
    expect(storage.metas.has("song-1")).toBe(false);
    expect(storage.metas.has("song-2")).toBe(true);
    expect(storage.metas.has("song-3")).toBe(true);
  });

  it("removes the checkpoint after final stems are saved (and retries stem save after deleting checkpoint on quota error)", async () => {
    const dummyStereo: Stereo = { left: new Float32Array(4), right: new Float32Array(4) };
    const record: StoredSeparation = {
      key: `stems:${HASH}`,
      hash: HASH,
      fileName: "sad-but-true.mp3",
      createdAt: Date.now(),
      sampleRate: 44100,
      samples: 4,
      drums: dummyStereo,
      noDrums: dummyStereo,
      bass: dummyStereo,
      other: dummyStereo,
      vocals: dummyStereo,
      bytes: 160,
    };

    // Normal completion: write stems FIRST, then delete checkpoint
    const order: string[] = [];
    const ok = await persistSeparationAndCleanupCheckpoint({
      record,
      hash: HASH,
      writeStems: async () => {
        order.push("writeStems");
      },
      deleteCheckpoint: async () => {
        order.push("deleteCheckpoint");
      },
    });
    expect(ok).toBe(true);
    expect(order).toEqual(["writeStems", "deleteCheckpoint"]);

    // Tight-quota completion: first writeStems hits QuotaExceededError -> deletes checkpoint -> retry succeeds
    const quotaOrder: string[] = [];
    let attempts = 0;
    const recovered = await persistSeparationAndCleanupCheckpoint({
      record,
      hash: HASH,
      writeStems: async () => {
        attempts += 1;
        quotaOrder.push(`writeStems#${attempts}`);
        if (attempts === 1) throw new DOMException("Quota exceeded", "QuotaExceededError");
      },
      deleteCheckpoint: async () => {
        quotaOrder.push("deleteCheckpoint");
      },
    });
    expect(recovered).toBe(true);
    expect(quotaOrder).toEqual(["writeStems#1", "deleteCheckpoint", "writeStems#2"]);
  });

  it("disposes all ONNX input and output tensors after every segment (including on failure)", async () => {
    const disposed: string[] = [];
    const fakeOrt = {
      Tensor: class {
        readonly dims: readonly number[];
        readonly data: Float32Array;
        private readonly tag: string;
        constructor(_type: "float32", data: Float32Array, dims: readonly number[]) {
          this.data = data;
          this.dims = dims;
          this.tag = dims.length === 3 ? "input:wave" : "input:spec";
        }
        dispose() {
          disposed.push(this.tag);
        }
      },
    };
    const fakeTime = new Float32Array(4 * 2 * 343980);
    const fakeSession = {
      inputNames: ["input", "spec"],
      outputNames: ["out_time"],
      run: vi.fn(async () => ({
        out_time: {
          dims: [1, 4, 2, 343980],
          data: fakeTime,
          dispose: () => disposed.push("output:time"),
        },
      })),
    };

    const runner = createOnnxSegmentRunner(fakeOrt, fakeSession);
    const zeros = new Float32Array(343980);
    await runner(zeros, zeros);
    expect(disposed).toEqual(["input:wave", "input:spec", "output:time"]);

    disposed.length = 0;
    fakeSession.run.mockRejectedValueOnce(new Error("WebGPU device lost"));
    await expect(runner(zeros, zeros)).rejects.toThrow("WebGPU device lost");
    expect(disposed).toEqual(["input:wave", "input:spec"]);
  });

  it("formats the Mix button label accurately for fresh, resumable, and active states", () => {
    expect(separateButtonLabel(false, null)).toBe("Separar trilhas");
    expect(separateButtonLabel(false, { completedSegments: 17, totalSegments: 56 })).toBe(
      "Continuar separação (17/56)",
    );
    expect(separateButtonLabel(true, { completedSegments: 17, totalSegments: 56 })).toBe(
      "Separando trilhas…",
    );
  });
});
