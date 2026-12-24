import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { Synth, armEarlySamplePreload, shouldScheduleFlamHit } from "../audio/Synth";
import { defaultGlobalSettings } from "../prefs/globalSettings";
import { GlobalAudioTab } from "../ui/settings/GlobalAudioTab";
import {
  CANONICAL_DRUM_SAMPLE_VOICES,
  DEFAULT_MAX_SAMPLE_FETCH_ATTEMPTS,
  DEFAULT_ROOM_AMBIENCE,
  DRUM_VOICE_LOAD_PRIORITY,
  DrumSampleEngine,
  FLAM_GRACE_GAIN_RATIO,
  FLAM_GRACE_LEAD_SEC,
  HIHAT_CHOKE_FADE_SEC,
  MICRO_VARIATION_DETUNE_CENTS,
  ROOM_REVERB_DURATION_SEC,
  RoundRobinPicker,
  computeFlamPlan,
  computeVelocityGain,
  findLeadingSilenceOffsetSec,
  generateRoomImpulseResponse,
  orderManifestVoicesByPriority,
  parseSampleManifestText,
  resolveSampleFileUrl,
  selectVelocityLayer,
} from "./drumSampleEngine";

type RecordedParamCall = {
  method: "setValueAtTime" | "exponentialRampToValueAtTime" | "setTargetAtTime" | "cancelScheduledValues";
  args: number[];
};

class MockAudioParam {
  value = 0;
  calls: RecordedParamCall[] = [];

  setValueAtTime(value: number, startTime: number) {
    this.value = value;
    this.calls.push({ method: "setValueAtTime", args: [value, startTime] });
    return this;
  }

  exponentialRampToValueAtTime(value: number, endTime: number) {
    this.value = value;
    this.calls.push({ method: "exponentialRampToValueAtTime", args: [value, endTime] });
    return this;
  }

  setTargetAtTime(target: number, startTime: number, timeConstant: number) {
    this.value = target;
    this.calls.push({ method: "setTargetAtTime", args: [target, startTime, timeConstant] });
    return this;
  }

  cancelScheduledValues(cancelTime: number) {
    this.calls.push({ method: "cancelScheduledValues", args: [cancelTime] });
    return this;
  }
}

class MockNode {
  connections: MockNode[] = [];
  disconnected = false;

  connect(target: MockNode) {
    this.connections.push(target);
    return target;
  }

  disconnect() {
    this.disconnected = true;
  }
}

class MockGainNode extends MockNode {
  gain = new MockAudioParam();
}

class MockBiquadFilterNode extends MockNode {
  type: BiquadFilterType = "lowpass";
  frequency = new MockAudioParam();
  Q = new MockAudioParam();
}

class MockOscillatorNode extends MockNode {
  type: OscillatorType = "sine";
  frequency = new MockAudioParam();
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  start(when = 0) {
    this.startedAt = when;
  }

  stop(when = 0) {
    this.stoppedAt = when;
  }
}

class MockBufferSourceNode extends MockNode {
  buffer: MockAudioBuffer | null = null;
  detune = new MockAudioParam();
  starts: Array<{ when: number; offset: number }> = [];
  stops: number[] = [];

  start(when = 0, offset = 0) {
    this.starts.push({ when, offset });
  }

  stop(when = 0) {
    this.stops.push(when);
  }
}

class MockCompressorNode extends MockNode {
  threshold = new MockAudioParam();
  knee = new MockAudioParam();
  ratio = new MockAudioParam();
  attack = new MockAudioParam();
  release = new MockAudioParam();
}

class MockConvolverNode extends MockNode {
  normalize = true;
  buffer: MockAudioBuffer | null = null;
}

class MockAudioBuffer {
  readonly channels: Float32Array[];
  readonly duration: number;

  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
    readonly tag = "",
  ) {
    this.duration = length / sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }

  getChannelData(channel: number): Float32Array {
    return this.channels[channel];
  }
}

class MockAudioContext {
  currentTime = 1.0;
  sampleRate = 48000;
  state: AudioContextState = "running";
  destination = new MockNode();

  sources: MockBufferSourceNode[] = [];
  gains: MockGainNode[] = [];
  filters: MockBiquadFilterNode[] = [];
  oscillators: MockOscillatorNode[] = [];
  compressors: MockCompressorNode[] = [];
  convolvers: MockConvolverNode[] = [];

  private decodeHandler: (bytes: ArrayBuffer) => Promise<MockAudioBuffer>;

  constructor(decodeHandler?: (bytes: ArrayBuffer) => Promise<MockAudioBuffer>) {
    this.decodeHandler =
      decodeHandler ??
      (async (bytes: ArrayBuffer) => {
        const tag = new TextDecoder().decode(bytes);
        const buf = new MockAudioBuffer(1, 48000, this.sampleRate, tag);
        // Immediate transient at frame 0 so auto-trim offset is 0 unless crafted otherwise
        buf.getChannelData(0)[0] = 0.8;
        return buf;
      });
  }

  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
    return new MockAudioBuffer(channels, length, sampleRate) as unknown as AudioBuffer;
  }

  createBufferSource(): AudioBufferSourceNode {
    const node = new MockBufferSourceNode();
    this.sources.push(node);
    return node as unknown as AudioBufferSourceNode;
  }

  createGain(): GainNode {
    const node = new MockGainNode();
    this.gains.push(node);
    return node as unknown as GainNode;
  }

  createBiquadFilter(): BiquadFilterNode {
    const node = new MockBiquadFilterNode();
    this.filters.push(node);
    return node as unknown as BiquadFilterNode;
  }

  createOscillator(): OscillatorNode {
    const node = new MockOscillatorNode();
    this.oscillators.push(node);
    return node as unknown as OscillatorNode;
  }

  createDynamicsCompressor(): DynamicsCompressorNode {
    const node = new MockCompressorNode();
    this.compressors.push(node);
    return node as unknown as DynamicsCompressorNode;
  }

  createConvolver(): ConvolverNode {
    const node = new MockConvolverNode();
    this.convolvers.push(node);
    return node as unknown as ConvolverNode;
  }

  async decodeAudioData(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const buf = await this.decodeHandler(bytes);
    return buf as unknown as AudioBuffer;
  }

  async resume(): Promise<void> {
    this.state = "running";
  }
}

function makeResponse(
  body: string | ArrayBuffer,
  options: { status?: number; contentType?: string } = {},
): Response {
  const status = options.status ?? 200;
  const ok = status >= 200 && status < 300;
  const headers = new Headers();
  if (options.contentType !== undefined) {
    headers.set("content-type", options.contentType);
  }
  const bytes =
    typeof body === "string" ? new TextEncoder().encode(body).buffer : body;
  return {
    ok,
    status,
    headers,
    text: async () => (typeof body === "string" ? body : new TextDecoder().decode(body)),
    arrayBuffer: async () => bytes.slice(0),
  } as unknown as Response;
}

function mockFetchMap(routes: Record<string, Response>): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const hit = routes[url];
    if (hit) return hit;
    return makeResponse("Not found", { status: 404, contentType: "text/plain" });
  }) as unknown as typeof fetch;
}

describe("DrumSampleEngine velocity layers & gain curve", () => {
  it("selects soft (50), normal (100), and accent (120) velocity layers and boundary values", () => {
    expect(selectVelocityLayer(50)).toBe("soft");
    expect(selectVelocityLayer(100)).toBe("normal");
    expect(selectVelocityLayer(120)).toBe("accent");

    expect(selectVelocityLayer(1)).toBe("soft");
    expect(selectVelocityLayer(68)).toBe("soft");
    expect(selectVelocityLayer(69)).toBe("normal");
    expect(selectVelocityLayer(108)).toBe("normal");
    expect(selectVelocityLayer(109)).toBe("accent");
    expect(selectVelocityLayer(127)).toBe("accent");
  });

  it("computes the non-linear perceptual gain curve (velocity / 127)^1.4", () => {
    expect(computeVelocityGain(50)).toBeCloseTo(Math.pow(50 / 127, 1.4), 6);
    expect(computeVelocityGain(100)).toBeCloseTo(Math.pow(100 / 127, 1.4), 6);
    expect(computeVelocityGain(120)).toBeCloseTo(Math.pow(120 / 127, 1.4), 6);
    expect(computeVelocityGain(127)).toBeCloseTo(1, 6);
    expect(computeVelocityGain(50)).toBeLessThan(computeVelocityGain(100));
    expect(computeVelocityGain(100)).toBeLessThan(computeVelocityGain(120));
  });

  it("triggers the matching decoded layer buffer for velocity 50, 100, and 120", async () => {
    const manifest = JSON.stringify({
      version: 1,
      voices: {
        snare: {
          soft: ["snare_soft.wav"],
          normal: ["snare_normal.wav"],
          accent: ["snare_accent.wav"],
        },
      },
    });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/snare_soft.wav": makeResponse("AUDIO:snare_soft", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/snare_normal.wav": makeResponse("AUDIO:snare_normal", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/snare_accent.wav": makeResponse("AUDIO:snare_accent", { contentType: "audio/wav" }),
    });

    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
    });
    await engine.preload(ctx as unknown as AudioContext);

    engine.playHit(ctx as unknown as AudioContext, "snare", 1.1, 50);
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.4, 100);
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.7, 120);

    expect(ctx.sources).toHaveLength(3);
    expect(ctx.sources[0].buffer?.tag).toBe("AUDIO:snare_soft");
    expect(ctx.sources[1].buffer?.tag).toBe("AUDIO:snare_normal");
    expect(ctx.sources[2].buffer?.tag).toBe("AUDIO:snare_accent");
  });
});

describe("DrumSampleEngine round-robin without consecutive repeats", () => {
  it("never repeats the same index consecutively when >= 2 variations exist", () => {
    for (const count of [2, 3, 4, 6]) {
      for (const constantRand of [0, 0.25, 0.5, 0.999999]) {
        const picker = new RoundRobinPicker(() => constantRand);
        let prev = -1;
        for (let i = 0; i < 40; i++) {
          const next = picker.next(`voice:${count}`, count);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThan(count);
          expect(next).not.toBe(prev);
          prev = next;
        }
      }
    }
  });

  it("alternates decoded buffers across consecutive hits of the same voice", async () => {
    const manifest = JSON.stringify({
      version: 1,
      voices: {
        kick: ["kick_1.wav", "kick_2.wav", "kick_3.wav"],
      },
    });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/kick_1.wav": makeResponse("AUDIO:kick_1", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/kick_2.wav": makeResponse("AUDIO:kick_2", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/kick_3.wav": makeResponse("AUDIO:kick_3", { contentType: "audio/wav" }),
    });

    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      random: () => 0.1,
    });
    await engine.preload(ctx as unknown as AudioContext);

    for (let i = 0; i < 12; i++) {
      engine.playHit(ctx as unknown as AudioContext, "kick", 1 + i * 0.25, 100);
    }

    expect(ctx.sources).toHaveLength(12);
    for (let i = 1; i < ctx.sources.length; i++) {
      expect(ctx.sources[i].buffer?.tag).not.toBe(ctx.sources[i - 1].buffer?.tag);
    }
  });
});

describe("DrumSampleEngine hi-hat choke group", () => {
  it("schedules a ~30 ms exponential fade-out on active hihat_open voices when hihat_closed fires", async () => {
    const manifest = JSON.stringify({
      version: 1,
      voices: {
        hihat_open: ["hihat_open_1.wav"],
        hihat_closed: ["hihat_closed_1.wav"],
      },
    });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/hihat_open_1.wav": makeResponse("AUDIO:hh_open", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/hihat_closed_1.wav": makeResponse("AUDIO:hh_closed", { contentType: "audio/wav" }),
    });

    const ctx = new MockAudioContext();
    const onChokeOpenHat = vi.fn();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      onChokeOpenHat,
    });
    await engine.preload(ctx as unknown as AudioContext);

    engine.playHit(ctx as unknown as AudioContext, "hihat_open", 1.0, 105);
    const openSource = ctx.sources[0];
    const openVoiceGain = openSource.connections[0] as MockGainNode;
    expect(openSource.buffer?.tag).toBe("AUDIO:hh_open");

    engine.playHit(ctx as unknown as AudioContext, "hihat_closed", 1.2, 100);

    expect(onChokeOpenHat).toHaveBeenCalledWith(1.2);
    const cancelCall = openVoiceGain.gain.calls.find((c) => c.method === "cancelScheduledValues");
    const rampCall = openVoiceGain.gain.calls.find((c) => c.method === "exponentialRampToValueAtTime");
    expect(cancelCall?.args[0]).toBeCloseTo(1.2, 6);
    expect(rampCall).toBeDefined();
    expect(rampCall!.args[0]).toBeCloseTo(0.0001, 6);
    expect(rampCall!.args[1]).toBeCloseTo(1.2 + HIHAT_CHOKE_FADE_SEC, 6);
    expect(openSource.stops).toHaveLength(1);
    expect(openSource.stops[0]).toBeCloseTo(1.2 + HIHAT_CHOKE_FADE_SEC + 0.005, 6);
  });
});

describe("DrumSampleEngine graceful fallback (404, Cloudflare Pages SPA 200 HTML, decode errors)", () => {
  it("falls back to synth without throwing when manifest.json returns 404", async () => {
    const fallback = vi.fn(() => true);
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl: mockFetchMap({}),
      fallback,
    });

    const loaded = await engine.preload(ctx as unknown as AudioContext);
    expect(loaded).toBe(false);
    expect(engine.playHit(ctx as unknown as AudioContext, "snare", 1.5, 100)).toBe(true);
    expect(fallback).toHaveBeenCalledWith("snare", 1.5, 100, 1);
  });

  it("handles Cloudflare Pages _redirects SPA fallback (HTTP 200 index.html) for manifest and missing sample files", async () => {
    const spaHtml = "<!doctype html><html><head><title>DrumTrainer</title></head><body></body></html>";

    // Case 1: manifest itself comes back as HTTP 200 HTML
    const fallbackManifestHtml = vi.fn(() => true);
    const ctx1 = new MockAudioContext();
    const engine1 = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl: mockFetchMap({
        "/samples/kit-acoustic/manifest.json": makeResponse(spaHtml, {
          status: 200,
          contentType: "text/html; charset=utf-8",
        }),
      }),
      fallback: fallbackManifestHtml,
    });
    expect(await engine1.preload(ctx1 as unknown as AudioContext)).toBe(false);
    engine1.playHit(ctx1 as unknown as AudioContext, "kick", 1.2, 110);
    expect(fallbackManifestHtml).toHaveBeenCalledWith("kick", 1.2, 110, 1);

    // Case 2: manifest is valid JSON, kick loads, snare gets HTTP 200 HTML (with text/html),
    // crash gets HTTP 200 HTML without Content-Type header, and ride fails decodeAudioData
    const manifest = JSON.stringify({
      version: 1,
      voices: {
        kick: ["kick_1.wav"],
        snare: ["snare_1.wav"],
        crash: ["crash_1.wav"],
        ride: ["ride_1.wav"],
      },
    });
    const fallbackPartial = vi.fn(() => true);
    const ctx2 = new MockAudioContext(async (bytes) => {
      const text = new TextDecoder().decode(bytes);
      if (text === "CORRUPT_AUDIO") {
        throw new Error("Unable to decode audio data");
      }
      const buf = new MockAudioBuffer(1, 48000, 48000, text);
      buf.getChannelData(0)[0] = 0.7;
      return buf;
    });
    const engine2 = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl: mockFetchMap({
        "/samples/kit-acoustic/manifest.json": makeResponse(manifest, {
          status: 200,
          contentType: "application/json",
        }),
        "/samples/kit-acoustic/kick_1.wav": makeResponse("AUDIO:kick_1", {
          status: 200,
          contentType: "audio/wav",
        }),
        "/samples/kit-acoustic/snare_1.wav": makeResponse(spaHtml, {
          status: 200,
          contentType: "text/html; charset=utf-8",
        }),
        "/samples/kit-acoustic/crash_1.wav": makeResponse(spaHtml, {
          status: 200,
        }),
        "/samples/kit-acoustic/ride_1.wav": makeResponse("CORRUPT_AUDIO", {
          status: 200,
          contentType: "audio/wav",
        }),
      }),
      fallback: fallbackPartial,
    });

    expect(await engine2.preload(ctx2 as unknown as AudioContext)).toBe(true);
    expect(engine2.hasLoadedVoice("kick")).toBe(true);
    expect(engine2.hasLoadedVoice("snare")).toBe(false);
    expect(engine2.hasLoadedVoice("crash")).toBe(false);
    expect(engine2.hasLoadedVoice("ride")).toBe(false);

    // Kick plays acoustic buffer; snare/crash/ride fall back per-voice to synth
    engine2.playHit(ctx2 as unknown as AudioContext, "kick", 1.1, 110);
    engine2.playHit(ctx2 as unknown as AudioContext, "snare", 1.2, 100);
    engine2.playHit(ctx2 as unknown as AudioContext, "crash", 1.3, 120);
    engine2.playHit(ctx2 as unknown as AudioContext, "ride", 1.4, 90);

    expect(ctx2.sources).toHaveLength(1);
    expect(ctx2.sources[0].buffer?.tag).toBe("AUDIO:kick_1");
    expect(fallbackPartial).toHaveBeenCalledTimes(3);
    expect(fallbackPartial).toHaveBeenNthCalledWith(1, "snare", 1.2, 100, 1);
    expect(fallbackPartial).toHaveBeenNthCalledWith(2, "crash", 1.3, 120, 1);
    expect(fallbackPartial).toHaveBeenNthCalledWith(3, "ride", 1.4, 90, 1);
  });

  it("switches cleanly between acoustic mode and synth mode at runtime", async () => {
    const manifest = JSON.stringify({ version: 1, voices: { kick: "kick_1.wav" } });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/kick_1.wav": makeResponse("AUDIO:kick_1", { contentType: "audio/wav" }),
    });
    const fallback = vi.fn(() => true);
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      fallback,
    });
    await engine.preload(ctx as unknown as AudioContext);

    engine.setMode("synth");
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.1, 100);
    expect(ctx.sources).toHaveLength(0);
    expect(fallback).toHaveBeenCalledTimes(1);

    engine.setMode("acoustic");
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.2, 100);
    expect(ctx.sources).toHaveLength(1);
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});

describe("DrumSampleEngine flam double-trigger, single-file low-pass, trim, micro-variation & master FX bus", () => {
  it("schedules a flam grace hit 28 ms before main using the soft layer at 0.35x gain", async () => {
    const plan = computeFlamPlan(2.0, 120, 1.0, false);
    expect(plan.mainWhen - plan.graceWhen).toBeCloseTo(FLAM_GRACE_LEAD_SEC, 6);
    expect(plan.mainWhen - plan.graceWhen).toBeGreaterThanOrEqual(0.025);
    expect(plan.mainWhen - plan.graceWhen).toBeLessThanOrEqual(0.03);
    expect(plan.graceLayer).toBe("soft");
    expect(plan.mainLayer).toBe("accent");
    expect(plan.graceGain / plan.mainGain).toBeCloseTo(FLAM_GRACE_GAIN_RATIO, 6);

    const manifest = JSON.stringify({
      version: 1,
      voices: {
        snare: {
          soft: ["snare_soft.wav"],
          normal: ["snare_normal.wav"],
          accent: ["snare_accent.wav"],
        },
      },
    });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/snare_soft.wav": makeResponse("AUDIO:snare_soft", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/snare_normal.wav": makeResponse("AUDIO:snare_normal", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/snare_accent.wav": makeResponse("AUDIO:snare_accent", { contentType: "audio/wav" }),
    });

    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
    });
    await engine.preload(ctx as unknown as AudioContext);

    engine.playHit(ctx as unknown as AudioContext, "snare", 2.0, 120, { flam: true });

    expect(ctx.sources).toHaveLength(2);
    const [graceSrc, mainSrc] = ctx.sources;
    expect(graceSrc.buffer?.tag).toBe("AUDIO:snare_soft");
    expect(mainSrc.buffer?.tag).toBe("AUDIO:snare_accent");
    expect(graceSrc.starts[0].when).toBeCloseTo(2.0 - FLAM_GRACE_LEAD_SEC, 6);
    expect(mainSrc.starts[0].when).toBeCloseTo(2.0, 6);

    const graceGain = (graceSrc.connections[0] as MockGainNode).gain.value;
    const mainGain = (mainSrc.connections[0] as MockGainNode).gain.value;
    expect(mainGain).toBeCloseTo(computeVelocityGain(120), 6);
    expect(graceGain / mainGain).toBeCloseTo(FLAM_GRACE_GAIN_RATIO, 6);
  });

  it("applies a subtle low-pass filter on soft/ghost hits for a single-file voice", async () => {
    const manifest = JSON.stringify({ version: 1, voices: { tom_high: "tom_high.wav" } });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/tom_high.wav": makeResponse("AUDIO:tom_high", { contentType: "audio/wav" }),
    });
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
    });
    await engine.preload(ctx as unknown as AudioContext);

    engine.playHit(ctx as unknown as AudioContext, "tom_high", 1.1, 45);
    expect(ctx.filters).toHaveLength(1);
    expect(ctx.filters[0].type).toBe("lowpass");
    expect(ctx.sources[0].connections[0]).toBe(ctx.filters[0]);

    engine.playHit(ctx as unknown as AudioContext, "tom_high", 1.5, 115);
    expect(ctx.filters).toHaveLength(1); // No filter added on accent hit
  });

  it("auto-trims leading digital silence while preserving the attack transient", () => {
    const sr = 48000;
    const buf = new MockAudioBuffer(2, sr, sr);
    // 20 ms of silence, then a sharp hit at frame 960
    buf.getChannelData(0)[960] = 0.65;
    const offset = findLeadingSilenceOffsetSec(buf, { threshold: 0.004, maxTrimSec: 0.08 });
    expect(offset).toBeGreaterThan(0.018);
    expect(offset).toBeLessThanOrEqual(0.02);

    // Completely silent buffer must not skip forward
    const silent = new MockAudioBuffer(1, sr, sr);
    expect(findLeadingSilenceOffsetSec(silent)).toBe(0);
  });

  it("applies subtle ±6 cents detune only on consecutive preview repeats when enabled", async () => {
    const manifest = JSON.stringify({ version: 1, voices: { snare: ["snare_1.wav", "snare_2.wav"] } });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/snare_1.wav": makeResponse("AUDIO:s1", { contentType: "audio/wav" }),
      "/samples/kit-acoustic/snare_2.wav": makeResponse("AUDIO:s2", { contentType: "audio/wav" }),
    });
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      random: () => 0.9,
      microVariationEnabled: true,
    });
    await engine.preload(ctx as unknown as AudioContext);

    // First hit: no micro-variation
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.0, 100, { isPreview: true });
    expect(ctx.sources[0].detune.value).toBe(0);

    // Consecutive repeat on same voice in preview: detune applied within ±6 cents
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.25, 100, { isPreview: true });
    expect(Math.abs(ctx.sources[1].detune.value)).toBeGreaterThan(0);
    expect(Math.abs(ctx.sources[1].detune.value)).toBeLessThanOrEqual(MICRO_VARIATION_DETUNE_CENTS);

    // Turning micro-variation off suppresses detune on further repeats
    engine.setMicroVariationEnabled(false);
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.5, 100, { isPreview: true });
    expect(ctx.sources[2].detune.value).toBe(0);
  });

  it("builds the Master FX Bus with DynamicsCompressorNode and parallel procedural 0.45s Room Reverb", async () => {
    const manifest = JSON.stringify({ version: 1, voices: { kick: "kick_1.wav" } });
    const fetchImpl = mockFetchMap({
      "/samples/kit-acoustic/manifest.json": makeResponse(manifest, { contentType: "application/json" }),
      "/samples/kit-acoustic/kick_1.wav": makeResponse("AUDIO:kick", { contentType: "audio/wav" }),
    });
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
    });
    await engine.preload(ctx as unknown as AudioContext);

    engine.playHit(ctx as unknown as AudioContext, "kick", 1.1, 105);

    const bus = engine.getMasterBusNodes();
    expect(bus.masterGain).not.toBeNull();
    expect(bus.compressor).not.toBeNull();
    expect(bus.convolver).not.toBeNull();
    expect(bus.reverbWet).not.toBeNull();

    const masterNode = bus.masterGain as unknown as MockGainNode;
    const compNode = bus.compressor as unknown as MockCompressorNode;
    const convNode = bus.convolver as unknown as MockConvolverNode;
    const wetNode = bus.reverbWet as unknown as MockGainNode;

    // Master Bus feeds both Compressor (dry) and Convolver (parallel reverb)
    expect(masterNode.connections).toContain(compNode);
    expect(masterNode.connections).toContain(convNode);
    expect(convNode.connections).toContain(wetNode);
    expect(wetNode.connections).toContain(compNode);
    expect(compNode.connections).toContain(ctx.destination);
    expect(wetNode.gain.value).toBeCloseTo(DEFAULT_ROOM_AMBIENCE, 6);

    // Room IR is stereo ~0.45 s and decays smoothly
    const ir = generateRoomImpulseResponse(ctx as unknown as AudioContext);
    expect(ir.numberOfChannels).toBe(2);
    expect(ir.duration).toBeCloseTo(ROOM_REVERB_DURATION_SEC, 2);

    // Updating roomAmbience updates the live wet gain node
    engine.setRoomAmbience(0.42);
    expect(engine.getRoomAmbience()).toBeCloseTo(0.42, 6);
    expect(wetNode.gain.value).toBeCloseTo(0.42, 6);
  });
});

describe("Manifest file, subpath URL resolution, Synth integration & Audio Settings UI", () => {
  it("parses the committed public/samples/kit-acoustic/manifest.json with all 9 canonical voices", () => {
    const manifestPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../public/samples/kit-acoustic/manifest.json",
    );
    const raw = readFileSync(manifestPath, "utf8");
    const parsed = parseSampleManifestText(raw);
    expect(parsed).not.toBeNull();
    for (const voice of CANONICAL_DRUM_SAMPLE_VOICES) {
      const entry = parsed!.voices[voice];
      expect(entry, `voice ${voice} missing from manifest`).toBeDefined();
      const totalFiles =
        entry!.layers.soft.length + entry!.layers.normal.length + entry!.layers.accent.length;
      expect(totalFiles, `voice ${voice} should declare >= 1 sample file`).toBeGreaterThanOrEqual(1);
    }
  });

  it("resolves sample URLs cleanly under Cloudflare Pages root and GitHub Pages subpath, rejecting unsafe paths", () => {
    expect(resolveSampleFileUrl("/samples/kit-acoustic/manifest.json", "kick_1.wav")).toBe(
      "/samples/kit-acoustic/kick_1.wav",
    );
    expect(resolveSampleFileUrl("/DrumTrainner/samples/kit-acoustic/manifest.json", "snare_soft_1.wav")).toBe(
      "/DrumTrainner/samples/kit-acoustic/snare_soft_1.wav",
    );
    expect(resolveSampleFileUrl("/samples/kit-acoustic/manifest.json", "../etc/passwd")).toBeNull();
    expect(resolveSampleFileUrl("/samples/kit-acoustic/manifest.json", "https://evil.example/a.wav")).toBeNull();
    expect(resolveSampleFileUrl("/samples/kit-acoustic/manifest.json", "/absolute.wav")).toBeNull();
  });

  it("routes Synth.hit through DrumSampleEngine while keeping metronome click() and stick() on pure tones", () => {
    const ctx = new MockAudioContext();
    const clock = new AudioClock();
    clock.ctx = ctx as unknown as AudioContext;
    const sampleEngine = new DrumSampleEngine({
      fetchImpl: mockFetchMap({}),
      mode: "synth",
    });
    const playHitSpy = vi.spyOn(sampleEngine, "playHit");
    const synth = new Synth(clock, sampleEngine);

    // Metronome & count-in clicks stay pure Web Audio clicks, never drum samples
    synth.click(1.1, true);
    synth.stick(1.2, false);
    expect(playHitSpy).not.toHaveBeenCalled();
    expect(ctx.oscillators.length).toBeGreaterThanOrEqual(2);

    // Drum hit routes through sampleEngine
    synth.hit("snare", 1.3, 100, true, { flam: true, isPreview: true });
    expect(playHitSpy).toHaveBeenCalledTimes(1);
  });

  it("avoids double-flamming rudiment exercises that already store an explicit companion grace note", () => {
    const rudimentNotes = [
      { piece: "snare" as const, beat: 0, graceHand: undefined },
      { piece: "snare" as const, beat: 0.08, graceHand: "L" as const },
    ];
    expect(shouldScheduleFlamHit(rudimentNotes, rudimentNotes[1])).toBe(false);

    const studioNotes = [
      { piece: "snare" as const, beat: 1, graceHand: "L" as const },
    ];
    expect(shouldScheduleFlamHit(studioNotes, studioNotes[0])).toBe(true);
  });

  it("renders PT-BR Kit Acústico / Sintetizado selector and Ambiência (Sala) control in GlobalAudioTab", () => {
    const defaults = defaultGlobalSettings().audio;
    const html = renderToStaticMarkup(
      createElement(GlobalAudioTab, {
        settings: defaults,
        onChange: () => {},
        onTestMetronome: () => {},
        onTestSound: () => {},
      }),
    );
    expect(html).toContain("Kit Acústico");
    expect(html).toContain("Sintetizado");
    expect(html).toContain("Ambiência (Sala)");
    expect(html).toContain('aria-label="Ambiência (Sala)"');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain(`${Math.round(DEFAULT_ROOM_AMBIENCE * 100)}%`);
  });
});

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function flushAsyncWork(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("DrumSampleEngine resilient retry, priority loading, early preload & hihat_pedal", () => {
  it("retries after a failed manifest fetch without page reload once monotonic backoff elapses", async () => {
    let clockMs = 0;
    let manifestAttempts = 0;
    const manifest = JSON.stringify({
      version: 1,
      voices: { kick: ["kick_1.wav"], snare: ["snare_1.wav"] },
    });

    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/samples/kit-acoustic/manifest.json") {
        manifestAttempts += 1;
        if (manifestAttempts === 1) {
          throw new TypeError("Failed to fetch");
        }
        return makeResponse(manifest, { contentType: "application/json" });
      }
      if (url === "/samples/kit-acoustic/kick_1.wav") {
        return makeResponse("AUDIO:kick_1", { contentType: "audio/wav" });
      }
      if (url === "/samples/kit-acoustic/snare_1.wav") {
        return makeResponse("AUDIO:snare_1", { contentType: "audio/wav" });
      }
      return makeResponse("Not found", { status: 404, contentType: "text/plain" });
    }) as unknown as typeof fetch;

    const fallback = vi.fn(() => true);
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      fallback,
      nowMs: () => clockMs,
    });

    expect(await engine.preload(ctx as unknown as AudioContext)).toBe(false);
    expect(manifestAttempts).toBe(1);

    // During cooldown (< 1000 ms), hits fall back to synth without re-fetching manifest
    clockMs = 500;
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.1, 100);
    await flushAsyncWork();
    expect(manifestAttempts).toBe(1);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(ctx.sources).toHaveLength(0);

    // Once backoff elapses, a hit triggers recovery without page reload
    clockMs = 1_200;
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.4, 100);
    await flushAsyncWork();
    expect(manifestAttempts).toBe(2);
    expect(engine.hasLoadedVoice("kick")).toBe(true);
    expect(engine.hasLoadedVoice("snare")).toBe(true);

    // Subsequent hits play decoded WAV samples instead of synth
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.8, 100);
    engine.playHit(ctx as unknown as AudioContext, "snare", 2.0, 100);
    expect(ctx.sources).toHaveLength(2);
    expect(ctx.sources[0].buffer?.tag).toBe("AUDIO:kick_1");
    expect(ctx.sources[1].buffer?.tag).toBe("AUDIO:snare_1");
  });

  it("retries only the failed voice without re-fetching or re-decoding already-loaded assets", async () => {
    let clockMs = 0;
    const fetchCounts = new Map<string, number>();
    const manifest = JSON.stringify({
      version: 1,
      voices: {
        kick: ["kick_1.wav", "kick_2.wav"],
        snare: ["snare_1.wav"],
        hihat_closed: ["hihat_closed_1.wav"],
      },
    });

    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const count = (fetchCounts.get(url) ?? 0) + 1;
      fetchCounts.set(url, count);
      if (url === "/samples/kit-acoustic/manifest.json") {
        return makeResponse(manifest, { contentType: "application/json" });
      }
      if ((url.endsWith("kick_1.wav") || url.endsWith("kick_2.wav")) && count === 1) {
        return makeResponse("Gateway error", { status: 503, contentType: "text/plain" });
      }
      return makeResponse(`AUDIO:${url.split("/").pop()}`, { contentType: "audio/wav" });
    }) as unknown as typeof fetch;

    const decodedTags: string[] = [];
    const ctx = new MockAudioContext(async (bytes) => {
      const tag = new TextDecoder().decode(bytes);
      decodedTags.push(tag);
      const buf = new MockAudioBuffer(1, 48000, 48000, tag);
      buf.getChannelData(0)[0] = 0.8;
      return buf;
    });
    const fallback = vi.fn(() => true);
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      fallback,
      nowMs: () => clockMs,
    });

    expect(await engine.preload(ctx as unknown as AudioContext)).toBe(true);
    expect(engine.hasLoadedVoice("kick")).toBe(false);
    expect(engine.hasLoadedVoice("snare")).toBe(true);
    expect(engine.hasLoadedVoice("hihat_closed")).toBe(true);

    // Kick falls back to synth while snare plays acoustic WAV
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.1, 100);
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.2, 100);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0].buffer?.tag).toBe("AUDIO:snare_1.wav");

    // Advance past backoff and retry: ONLY kick_1.wav and kick_2.wav are fetched & decoded
    clockMs = 1_500;
    expect(await engine.preload(ctx as unknown as AudioContext)).toBe(true);
    expect(engine.hasLoadedVoice("kick")).toBe(true);
    expect(fetchCounts.get("/samples/kit-acoustic/manifest.json")).toBe(1);
    expect(fetchCounts.get("/samples/kit-acoustic/snare_1.wav")).toBe(1);
    expect(fetchCounts.get("/samples/kit-acoustic/hihat_closed_1.wav")).toBe(1);
    expect(fetchCounts.get("/samples/kit-acoustic/kick_1.wav")).toBe(2);
    expect(fetchCounts.get("/samples/kit-acoustic/kick_2.wav")).toBe(2);
    expect(decodedTags.filter((t) => t.includes("snare_1"))).toHaveLength(1);
    expect(decodedTags.filter((t) => t.includes("hihat_closed_1"))).toHaveLength(1);

    // Kick now plays acoustic WAVs with round-robin
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.5, 100);
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.8, 100);
    expect(ctx.sources).toHaveLength(3);
    expect(ctx.sources[1].buffer?.tag).not.toBe(ctx.sources[2].buffer?.tag);
    expect(ctx.sources[1].buffer?.tag).toMatch(/^AUDIO:kick_[12]\.wav$/);
  });

  it("bounds retries with monotonic backoff so a permanently missing file never causes a request storm", async () => {
    let clockMs = 0;
    const fetchCounts = new Map<string, number>();
    const manifest = JSON.stringify({
      version: 1,
      voices: {
        kick: ["kick_1.wav"],
        crash: ["missing_crash.wav"],
      },
    });

    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      fetchCounts.set(url, (fetchCounts.get(url) ?? 0) + 1);
      if (url === "/samples/kit-acoustic/manifest.json") {
        return makeResponse(manifest, { contentType: "application/json" });
      }
      if (url === "/samples/kit-acoustic/kick_1.wav") {
        return makeResponse("AUDIO:kick_1", { contentType: "audio/wav" });
      }
      return makeResponse("Not found", { status: 404, contentType: "text/plain" });
    }) as unknown as typeof fetch;

    const fallback = vi.fn(() => true);
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      fallback,
      nowMs: () => clockMs,
    });

    await engine.preload(ctx as unknown as AudioContext);
    expect(fetchCounts.get("/samples/kit-acoustic/missing_crash.wav")).toBe(1);

    // Rapid hits inside the first cooldown window trigger zero additional requests
    for (let i = 0; i < 30; i++) {
      clockMs = i * 25; // 0..725 ms (< 1000 ms backoff)
      engine.playHit(ctx as unknown as AudioContext, "crash", 1 + i * 0.05, 100);
    }
    await flushAsyncWork();
    expect(fetchCounts.get("/samples/kit-acoustic/missing_crash.wav")).toBe(1);

    // Across an entire long session (100+ hits across minutes), retries cap at DEFAULT_MAX_SAMPLE_FETCH_ATTEMPTS
    for (let step = 1; step <= 120; step++) {
      clockMs += 1_000;
      engine.playHit(ctx as unknown as AudioContext, "crash", 5 + step * 0.2, 100);
      await flushAsyncWork();
    }
    expect(fetchCounts.get("/samples/kit-acoustic/missing_crash.wav")).toBe(
      DEFAULT_MAX_SAMPLE_FETCH_ATTEMPTS,
    );
    expect(fetchCounts.get("/samples/kit-acoustic/manifest.json")).toBe(1);
    expect(fetchCounts.get("/samples/kit-acoustic/kick_1.wav")).toBe(1);

    // Connectivity restoration via notifyOnline resets exhausted state cleanly without reload
    engine.notifyOnline();
    await flushAsyncWork();
    expect(fetchCounts.get("/samples/kit-acoustic/missing_crash.wav")).toBe(
      DEFAULT_MAX_SAMPLE_FETCH_ATTEMPTS + 1,
    );
  });

  it("loads voices in groove-first priority order and makes each voice available as soon as its files decode", async () => {
    const manifest = JSON.stringify({
      version: 1,
      // Deliberately declared in reverse priority order
      voices: {
        crash: ["crash_1.wav"],
        ride: ["ride_1.wav"],
        tom_floor: ["tom_floor_1.wav"],
        hihat_open: ["hihat_open_1.wav"],
        hihat_pedal: { file: "hihat_closed_soft_1.wav", gain: 0.6 },
        hihat_closed: {
          soft: ["hihat_closed_soft_1.wav"],
          normal: ["hihat_closed_1.wav"],
        },
        snare: {
          soft: ["snare_soft_1.wav"],
          normal: ["snare_normal_1.wav"],
        },
        kick: ["kick_1.wav"],
      },
    });

    const parsed = parseSampleManifestText(manifest)!;
    const orderedKeys = orderManifestVoicesByPriority(parsed).map(([voice]) => voice);
    expect(orderedKeys.slice(0, 3)).toEqual(["kick", "snare", "hihat_closed"]);
    expect(orderedKeys).toEqual(
      DRUM_VOICE_LOAD_PRIORITY.filter((voice) => orderedKeys.includes(voice)),
    );

    const requestedUrls: string[] = [];
    const slowRide = createDeferred<Response>();
    const slowCrash = createDeferred<Response>();

    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.endsWith("manifest.json")) {
        return makeResponse(manifest, { contentType: "application/json" });
      }
      if (url.endsWith("ride_1.wav")) return slowRide.promise;
      if (url.endsWith("crash_1.wav")) return slowCrash.promise;
      return makeResponse(`AUDIO:${url.split("/").pop()}`, { contentType: "audio/wav" });
    }) as unknown as typeof fetch;

    const fallback = vi.fn(() => true);
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      fallback,
    });

    const preloadTask = engine.preload(ctx as unknown as AudioContext);
    await flushAsyncWork();

    // Basic groove pieces (kick, snare, hihat_closed) are already decoded and playable while ride/crash are still pending
    expect(engine.hasLoadedVoice("kick")).toBe(true);
    expect(engine.hasLoadedVoice("snare")).toBe(true);
    expect(engine.hasLoadedVoice("hihat_closed")).toBe(true);
    expect(engine.hasLoadedVoice("hihat_pedal")).toBe(true);
    expect(engine.hasLoadedVoice("ride")).toBe(false);
    expect(engine.hasLoadedVoice("crash")).toBe(false);

    // Verify groove pieces were requested strictly before ride and crash
    const kickIdx = requestedUrls.indexOf("/samples/kit-acoustic/kick_1.wav");
    const snareIdx = requestedUrls.indexOf("/samples/kit-acoustic/snare_normal_1.wav");
    const hatIdx = requestedUrls.indexOf("/samples/kit-acoustic/hihat_closed_1.wav");
    const rideIdx = requestedUrls.indexOf("/samples/kit-acoustic/ride_1.wav");
    expect(kickIdx).toBeGreaterThan(0);
    expect(snareIdx).toBeGreaterThan(kickIdx);
    expect(hatIdx).toBeGreaterThan(snareIdx);
    expect(rideIdx).toBeGreaterThan(hatIdx);
    // Crash hasn't even competed for bandwidth yet while ride is still pending
    expect(requestedUrls).not.toContain("/samples/kit-acoustic/crash_1.wav");

    // Playing basic groove right now uses WAVs; playing crash still falls back cleanly to synth
    engine.playHit(ctx as unknown as AudioContext, "kick", 1.1, 100);
    engine.playHit(ctx as unknown as AudioContext, "snare", 1.2, 100);
    engine.playHit(ctx as unknown as AudioContext, "hihat_closed", 1.3, 100);
    engine.playHit(ctx as unknown as AudioContext, "crash", 1.4, 100);
    expect(ctx.sources).toHaveLength(3);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith("crash", 1.4, 100, 1);

    // Finish the slow trailing voices
    slowRide.resolve(makeResponse("AUDIO:ride_1.wav", { contentType: "audio/wav" }));
    slowCrash.resolve(makeResponse("AUDIO:crash_1.wav", { contentType: "audio/wav" }));
    expect(await preloadTask).toBe(true);
    expect(engine.hasLoadedVoice("ride")).toBe(true);
    expect(engine.hasLoadedVoice("crash")).toBe(true);

    engine.playHit(ctx as unknown as AudioContext, "crash", 2.0, 100);
    expect(ctx.sources).toHaveLength(4);
    expect(ctx.sources[3].buffer?.tag).toBe("AUDIO:crash_1.wav");
  });

  it("early preloads raw WAV bytes without touching AudioContext, decodes on first user gesture, and skips in synth mode", async () => {
    const manifest = JSON.stringify({
      version: 1,
      voices: { kick: ["kick_1.wav"] },
    });
    const fetchCounts = new Map<string, number>();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      fetchCounts.set(url, (fetchCounts.get(url) ?? 0) + 1);
      if (url.endsWith("manifest.json")) {
        return makeResponse(manifest, { contentType: "application/json" });
      }
      if (url.endsWith("kick_1.wav")) {
        return makeResponse("AUDIO:kick_1", { contentType: "audio/wav" });
      }
      return makeResponse("Not found", { status: 404, contentType: "text/plain" });
    }) as unknown as typeof fetch;

    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
    const fakeTarget = {
      addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(listener);
      },
      removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        listeners.get(type)?.delete(listener);
      },
      emit(type: string) {
        for (const fn of [...(listeners.get(type) ?? [])]) {
          if (typeof fn === "function") fn(new Event(type));
          else fn.handleEvent(new Event(type));
        }
      },
    };

    const ctx = new MockAudioContext();
    const clock = new AudioClock();
    const ensureSpy = vi.spyOn(clock, "ensure").mockImplementation(() => {
      clock.ctx = ctx as unknown as AudioContext;
      return clock.ctx;
    });
    const sampleEngine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      mode: "acoustic",
    });
    const synth = new Synth(clock, sampleEngine);

    // 1. On mount: prefetches bytes immediately WITHOUT creating/resuming AudioContext (autoplay-safe)
    const cleanup = armEarlySamplePreload(synth, fakeTarget);
    await flushAsyncWork();
    expect(ensureSpy).not.toHaveBeenCalled();
    expect(clock.ctx).toBeNull();
    expect(fetchCounts.get("/samples/kit-acoustic/manifest.json")).toBe(1);
    expect(fetchCounts.get("/samples/kit-acoustic/kick_1.wav")).toBe(1);

    // 2. First user gesture (e.g. clicking profile before Play or pad hit): unlocks AudioContext & decodes cached bytes (0 re-fetches)
    fakeTarget.emit("pointerdown");
    await flushAsyncWork();
    expect(ensureSpy).toHaveBeenCalledTimes(1);
    expect(fetchCounts.get("/samples/kit-acoustic/manifest.json")).toBe(1);
    expect(fetchCounts.get("/samples/kit-acoustic/kick_1.wav")).toBe(1);
    expect(sampleEngine.hasLoadedVoice("kick")).toBe(true);

    // 3. Cold pad hit BEFORE first Play uses the decoded acoustic WAV sample, not the synth oscillator
    synth.hit("kick", null, 100, true);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0].buffer?.tag).toBe("AUDIO:kick_1");
    expect(ctx.oscillators).toHaveLength(0);
    cleanup();

    // 4. Synth mode (`Sintetizado`): early preload does zero network fetches and keeps playing synth
    const synthFetch = vi.fn();
    const synthFallback = vi.fn(() => true);
    const synthClock = new AudioClock();
    const synthCtx = new MockAudioContext();
    synthClock.ctx = synthCtx as unknown as AudioContext;
    const synthModeEngine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl: synthFetch as unknown as typeof fetch,
      mode: "synth",
      fallback: synthFallback,
    });
    const synthOnly = new Synth(synthClock, synthModeEngine);
    synthOnly.setMix({ drumKitMode: "synth" });
    const cleanupSynth = armEarlySamplePreload(synthOnly, fakeTarget);
    await flushAsyncWork();
    expect(synthFetch).not.toHaveBeenCalled();
    synthOnly.hit("kick", 1.1, 100, true);
    expect(synthCtx.sources).toHaveLength(0);
    expect(synthFallback).toHaveBeenCalledTimes(1);
    cleanupSynth();

    // Also verify real Synth oscillator path stays intact in Sintetizado mode
    const defaultSynthClock = new AudioClock();
    const defaultSynthCtx = new MockAudioContext();
    defaultSynthClock.ctx = defaultSynthCtx as unknown as AudioContext;
    const defaultSynth = new Synth(defaultSynthClock);
    defaultSynth.setMix({ drumKitMode: "synth" });
    defaultSynth.hit("kick", 1.1, 100, true);
    expect(defaultSynthCtx.sources).toHaveLength(0);
    expect(defaultSynthCtx.oscillators.length).toBeGreaterThanOrEqual(1);
  });

  it("resolves hihat_pedal from the committed manifest to an existing soft closed hi-hat sample at lower gain", async () => {
    const kitDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../public/samples/kit-acoustic",
    );
    const rawManifest = readFileSync(path.join(kitDir, "manifest.json"), "utf8");
    const parsed = parseSampleManifestText(rawManifest);
    expect(parsed).not.toBeNull();

    const pedalManifest = parsed!.voices.hihat_pedal;
    expect(pedalManifest).toBeDefined();
    const pedalDescriptors = [
      ...pedalManifest!.layers.soft,
      ...pedalManifest!.layers.normal,
      ...pedalManifest!.layers.accent,
    ];
    expect(pedalDescriptors.length).toBeGreaterThanOrEqual(1);
    expect(pedalDescriptors[0].file).toMatch(/^hihat_closed_soft_\d+\.wav$/);
    expect(pedalDescriptors[0].gain).toBeLessThan(1);
    expect(existsSync(path.join(kitDir, pedalDescriptors[0].file))).toBe(true);

    const fetchCounts = new Map<string, number>();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      fetchCounts.set(url, (fetchCounts.get(url) ?? 0) + 1);
      if (url === "/samples/kit-acoustic/manifest.json") {
        return makeResponse(rawManifest, { contentType: "application/json" });
      }
      return makeResponse(`AUDIO:${url.split("/").pop()}`, { contentType: "audio/wav" });
    }) as unknown as typeof fetch;

    const fallback = vi.fn(() => true);
    const ctx = new MockAudioContext();
    const engine = new DrumSampleEngine({
      manifestUrl: "/samples/kit-acoustic/manifest.json",
      fetchImpl,
      fallback,
      random: () => 0,
    });

    expect(await engine.preload(ctx as unknown as AudioContext)).toBe(true);
    expect(engine.hasLoadedVoice("hihat_pedal")).toBe(true);

    // Reused soft closed hi-hat file is fetched only once across hihat_closed and hihat_pedal
    expect(fetchCounts.get(`/samples/kit-acoustic/${pedalDescriptors[0].file}`)).toBe(1);

    // Playing hihat_pedal uses the WAV sample (never synth fallback) at lower gain than hihat_closed
    engine.playHit(ctx as unknown as AudioContext, "hihat_open", 1.0, 100);
    engine.playHit(ctx as unknown as AudioContext, "hihat_pedal", 1.2, 100);
    engine.playHit(ctx as unknown as AudioContext, "hihat_closed", 1.5, 100);

    expect(fallback).not.toHaveBeenCalled();
    expect(ctx.sources).toHaveLength(3);
    expect(ctx.sources[1].buffer?.tag).toBe(`AUDIO:${pedalDescriptors[0].file}`);
    // Open hi-hat was choked by hihat_pedal
    expect(ctx.sources[0].stops).toHaveLength(1);

    const pedalVoiceGain = (ctx.sources[1].connections[0] as MockGainNode).gain.value;
    const closedVoiceGain = (ctx.sources[2].connections[0] as MockGainNode).gain.value;
    expect(pedalVoiceGain).toBeCloseTo(closedVoiceGain * pedalDescriptors[0].gain, 5);
    expect(pedalVoiceGain).toBeLessThan(closedVoiceGain);
  });
});
