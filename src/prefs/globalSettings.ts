import { useCallback, useSyncExternalStore } from "react";
import {
  AUDIO_LATENCY_MAX_MS,
  AUDIO_LATENCY_MIN_MS,
  DEFAULT_BLUETOOTH_LATENCY_MS,
  DEFAULT_WIRED_LATENCY_MS,
  type AudioOutputLatencyMap,
  type AudioOutputMutePadsMap,
  type AudioOutputProfileId,
  type AudioOutputSessionPromptMap,
} from "../audio/outputLatency";
import { DEFAULT_ROOM_AMBIENCE, type DrumKitSoundMode } from "../engine/drumSampleEngine";
import { learnLocalStorage, type KeyValueStorage } from "../learn/storage";

export const GLOBAL_SETTINGS_STORAGE_KEY = "drumtrainner.global.v1";

export type {
  AudioOutputLatencyMap,
  AudioOutputMutePadsMap,
  AudioOutputProfileId,
  AudioOutputSessionPromptMap,
  DrumKitSoundMode,
};

export type AppLocale = "pt-BR";

export type LocaleOption = {
  id: AppLocale;
  label: string;
  available: boolean;
};

export const SUPPORTED_LOCALES: readonly LocaleOption[] = [
  { id: "pt-BR", label: "Português (Brasil)", available: true },
];

export type GlobalMidiSettings = {
  /** Persisted preferred Web MIDI input device id (empty = auto-select first connected). */
  selectedDeviceId: string;
  /** Minimum interval in ms between consecutive strikes on the same pad (anti-rebound). */
  debounceMs: number;
  /** Minimum MIDI velocity (0..127) required to register a hit (filters weak crosstalk). */
  minVelocity: number;
  /** Suppress weak pad-to-pad crosstalk and accidental hi-hat pedal chicks. */
  crosstalkFilter: boolean;
};

export type GlobalAudioSettings = {
  /** Active device audio output profile (per-device in localStorage: wired vs Bluetooth). */
  outputProfile: AudioOutputProfileId;
  /** Independent memorized latency compensation (ms) per output profile. */
  outputLatencyByProfile: AudioOutputLatencyMap;
  /** Independent memorized internal-pad-mute setting per output profile (Bluetooth defaults true). */
  muteInternalPadsByProfile: AudioOutputMutePadsMap;
  /** Whether to prompt quick 1-2-3-4 session sync on first Play of the session per profile (Bluetooth defaults true). */
  sessionSyncPromptByProfile: AudioOutputSessionPromptMap;
  /** Active prompt-on-first-Play preference mirroring `sessionSyncPromptByProfile[outputProfile]`. */
  sessionSyncOnFirstPlay: boolean;
  /** Active audio/visual timing compensation in ms (`outputLatencyByProfile[outputProfile]`, -300..1000). */
  latencyMs: number;
  /** Master output volume (0..1) applied via unified `AudioClock.outputNode()`. */
  masterVolume: number;
  /** Master mute toggle (remembers `masterVolume` when unmuting). */
  masterMuted: boolean;
  /** Backing track / song stems volume (0..1). */
  backingVolume: number;
  /** Metronome and count-in stick click volume (0..1). */
  metronomeVolume: number;
  /** Internal synthesized pad hit volume (0..1). */
  padVolume: number;
  /** Persisted per-track/stem linear volumes (0..1), keyed by track id (`drums`, `bass`, `other`, `vocals`, `song`, etc.). */
  trackVolumes: Record<string, number>;
  /** Persisted per-track mute states, keyed by track id. */
  trackMutes: Record<string, boolean>;
  /** Persisted MIDI drum-group volumes (0..1), keyed by group id (`kick`, `snare`, `hihat`, `toms`, `cymbals`). */
  midiDrumVolumes: Record<string, number>;
  /** Persisted MIDI drum-group mute states. */
  midiDrumMutes: Record<string, boolean>;
  /** Persisted MIDI drum master volume (0..1). */
  midiDrumMasterVolume: number;
  /** Persisted MIDI drum master mute toggle. */
  midiDrumMasterMuted: boolean;
  /** Silence live app pad feedback (use drum module sound instead). Mirrors active profile. */
  muteInternalPads: boolean;
  /** Whether the Start Screen background music should play automatically (default true). */
  startMusicEnabled: boolean;
  /** Drum playback source: acoustic sample kit (with automatic synth fallback) or Web Audio synth. */
  drumKitMode: DrumKitSoundMode;
  /** Parallel room reverb wet mix for the acoustic drum bus (0..1, default 0.12). */
  roomAmbience: number;
};

export type GlobalSystemSettings = {
  /** Active UI locale (structured for future i18n expansion). */
  locale: AppLocale;
  /** Optional local backend / API base URL for diagnostics (http/https/relative only). */
  backendUrl: string;
};

export type GlobalSettings = {
  version: 1;
  midi: GlobalMidiSettings;
  audio: GlobalAudioSettings;
  system: GlobalSystemSettings;
};

export const DEFAULT_DEBOUNCE_MS = 25;
export const DEFAULT_MIN_VELOCITY = 10;

export function defaultGlobalSettings(): GlobalSettings {
  return {
    version: 1,
    midi: {
      selectedDeviceId: "",
      debounceMs: DEFAULT_DEBOUNCE_MS,
      minVelocity: DEFAULT_MIN_VELOCITY,
      crosstalkFilter: true,
    },
    audio: {
      outputProfile: "wired",
      outputLatencyByProfile: {
        wired: DEFAULT_WIRED_LATENCY_MS,
        bluetooth: DEFAULT_BLUETOOTH_LATENCY_MS,
      },
      muteInternalPadsByProfile: {
        wired: false,
        bluetooth: true,
      },
      sessionSyncPromptByProfile: {
        wired: false,
        bluetooth: true,
      },
      sessionSyncOnFirstPlay: false,
      latencyMs: DEFAULT_WIRED_LATENCY_MS,
      masterVolume: 0.85,
      masterMuted: false,
      backingVolume: 0.85,
      metronomeVolume: 0.8,
      padVolume: 0.85,
      trackVolumes: {},
      trackMutes: {},
      midiDrumVolumes: {},
      midiDrumMutes: {},
      midiDrumMasterVolume: 1,
      midiDrumMasterMuted: false,
      muteInternalPads: false,
      startMusicEnabled: true,
      drumKitMode: "acoustic",
      roomAmbience: DEFAULT_ROOM_AMBIENCE,
    },
    system: {
      locale: "pt-BR",
      backendUrl: "",
    },
  };
}

export function sanitizeBackendUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().replace(/\/$/, "");
    }
  } catch {
    return "";
  }
  return "";
}

export function parseGlobalSettings(value: unknown): GlobalSettings {
  const base = defaultGlobalSettings();
  if (!isRecord(value)) return base;

  const midiRaw = isRecord(value.midi) ? value.midi : {};
  const audioRaw = isRecord(value.audio) ? value.audio : {};
  const systemRaw = isRecord(value.system) ? value.system : {};

  const outputProfile = parseOutputProfile(audioRaw.outputProfile, base.audio.outputProfile);
  const rawLatencyMap = isRecord(audioRaw.outputLatencyByProfile) ? audioRaw.outputLatencyByProfile : null;
  const legacyLatency =
    typeof audioRaw.latencyMs === "number" && Number.isFinite(audioRaw.latencyMs)
      ? Math.round(clamp(audioRaw.latencyMs, AUDIO_LATENCY_MIN_MS, AUDIO_LATENCY_MAX_MS, base.audio.latencyMs))
      : null;

  const outputLatencyByProfile: AudioOutputLatencyMap = {
    wired: Math.round(
      clamp(
        rawLatencyMap ? rawLatencyMap.wired : outputProfile === "wired" ? legacyLatency : base.audio.outputLatencyByProfile.wired,
        AUDIO_LATENCY_MIN_MS,
        AUDIO_LATENCY_MAX_MS,
        base.audio.outputLatencyByProfile.wired,
      ),
    ),
    bluetooth: Math.round(
      clamp(
        rawLatencyMap
          ? rawLatencyMap.bluetooth
          : outputProfile === "bluetooth"
            ? legacyLatency
            : base.audio.outputLatencyByProfile.bluetooth,
        AUDIO_LATENCY_MIN_MS,
        AUDIO_LATENCY_MAX_MS,
        base.audio.outputLatencyByProfile.bluetooth,
      ),
    ),
  };

  const rawMuteMap = isRecord(audioRaw.muteInternalPadsByProfile) ? audioRaw.muteInternalPadsByProfile : null;
  const legacyMute = typeof audioRaw.muteInternalPads === "boolean" ? audioRaw.muteInternalPads : null;
  const muteInternalPadsByProfile: AudioOutputMutePadsMap = {
    wired:
      typeof rawMuteMap?.wired === "boolean"
        ? rawMuteMap.wired
        : outputProfile === "wired" && legacyMute !== null
          ? legacyMute
          : base.audio.muteInternalPadsByProfile.wired,
    bluetooth:
      typeof rawMuteMap?.bluetooth === "boolean"
        ? rawMuteMap.bluetooth
        : outputProfile === "bluetooth" && legacyMute !== null
          ? legacyMute
          : base.audio.muteInternalPadsByProfile.bluetooth,
  };

  const rawPromptMap = isRecord(audioRaw.sessionSyncPromptByProfile)
    ? audioRaw.sessionSyncPromptByProfile
    : null;
  const legacyPrompt =
    typeof audioRaw.sessionSyncOnFirstPlay === "boolean" ? audioRaw.sessionSyncOnFirstPlay : null;
  const sessionSyncPromptByProfile: AudioOutputSessionPromptMap = {
    wired:
      typeof rawPromptMap?.wired === "boolean"
        ? rawPromptMap.wired
        : outputProfile === "wired" && legacyPrompt !== null
          ? legacyPrompt
          : base.audio.sessionSyncPromptByProfile.wired,
    bluetooth:
      typeof rawPromptMap?.bluetooth === "boolean"
        ? rawPromptMap.bluetooth
        : outputProfile === "bluetooth" && legacyPrompt !== null
          ? legacyPrompt
          : base.audio.sessionSyncPromptByProfile.bluetooth,
  };

  const activeLatencyMs = outputLatencyByProfile[outputProfile];
  const activeMuteInternalPads = muteInternalPadsByProfile[outputProfile];
  const activeSessionSyncOnFirstPlay = sessionSyncPromptByProfile[outputProfile];

  return {
    version: 1,
    midi: {
      selectedDeviceId:
        typeof midiRaw.selectedDeviceId === "string" ? midiRaw.selectedDeviceId.slice(0, 200) : base.midi.selectedDeviceId,
      debounceMs: Math.round(clamp(midiRaw.debounceMs, 0, 120, base.midi.debounceMs)),
      minVelocity: Math.round(clamp(midiRaw.minVelocity, 0, 127, base.midi.minVelocity)),
      crosstalkFilter:
        typeof midiRaw.crosstalkFilter === "boolean" ? midiRaw.crosstalkFilter : base.midi.crosstalkFilter,
    },
    audio: {
      outputProfile,
      outputLatencyByProfile,
      muteInternalPadsByProfile,
      sessionSyncPromptByProfile,
      sessionSyncOnFirstPlay: activeSessionSyncOnFirstPlay,
      latencyMs: activeLatencyMs,
      masterVolume: round2(clamp(audioRaw.masterVolume, 0, 1, base.audio.masterVolume)),
      masterMuted: typeof audioRaw.masterMuted === "boolean" ? audioRaw.masterMuted : base.audio.masterMuted,
      backingVolume: round2(clamp(audioRaw.backingVolume, 0, 1, base.audio.backingVolume)),
      metronomeVolume: round2(clamp(audioRaw.metronomeVolume, 0, 1, base.audio.metronomeVolume)),
      padVolume: round2(clamp(audioRaw.padVolume, 0, 1, base.audio.padVolume)),
      trackVolumes: parseVolumeMap(audioRaw.trackVolumes),
      trackMutes: parseBooleanMap(audioRaw.trackMutes),
      midiDrumVolumes: parseVolumeMap(audioRaw.midiDrumVolumes),
      midiDrumMutes: parseBooleanMap(audioRaw.midiDrumMutes),
      midiDrumMasterVolume: round2(
        clamp(audioRaw.midiDrumMasterVolume, 0, 1, base.audio.midiDrumMasterVolume),
      ),
      midiDrumMasterMuted:
        typeof audioRaw.midiDrumMasterMuted === "boolean"
          ? audioRaw.midiDrumMasterMuted
          : base.audio.midiDrumMasterMuted,
      muteInternalPads: activeMuteInternalPads,
      startMusicEnabled:
        typeof audioRaw.startMusicEnabled === "boolean"
          ? audioRaw.startMusicEnabled
          : base.audio.startMusicEnabled,
      drumKitMode: parseDrumKitMode(audioRaw.drumKitMode, base.audio.drumKitMode),
      roomAmbience: round2(clamp(audioRaw.roomAmbience, 0, 1, base.audio.roomAmbience)),
    },
    system: {
      locale: parseLocale(systemRaw.locale),
      backendUrl: sanitizeBackendUrl(systemRaw.backendUrl),
    },
  };
}

export class GlobalSettingsStore {
  private current: GlobalSettings;
  private listeners = new Set<() => void>();

  constructor(private readonly storage: KeyValueStorage) {
    this.current = readGlobalSettings(storage);
  }

  get(): GlobalSettings {
    return this.current;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  patchMidi(patch: Partial<GlobalMidiSettings>): GlobalSettings {
    return this.commit({ ...this.current, midi: { ...this.current.midi, ...patch } });
  }

  patchAudio(patch: Partial<GlobalAudioSettings>): GlobalSettings {
    const prev = this.current.audio;
    const nextProfile = patch.outputProfile ?? prev.outputProfile;
    const nextLatencyMap: AudioOutputLatencyMap = {
      ...prev.outputLatencyByProfile,
      ...(patch.outputLatencyByProfile ?? {}),
    };
    if (patch.latencyMs !== undefined) {
      nextLatencyMap[nextProfile] = patch.latencyMs;
    }

    const nextMuteMap: AudioOutputMutePadsMap = {
      ...prev.muteInternalPadsByProfile,
      ...(patch.muteInternalPadsByProfile ?? {}),
    };
    if (patch.muteInternalPads !== undefined) {
      nextMuteMap[nextProfile] = patch.muteInternalPads;
    }

    const nextPromptMap: AudioOutputSessionPromptMap = {
      ...prev.sessionSyncPromptByProfile,
      ...(patch.sessionSyncPromptByProfile ?? {}),
    };
    if (patch.sessionSyncOnFirstPlay !== undefined) {
      nextPromptMap[nextProfile] = patch.sessionSyncOnFirstPlay;
    }

    return this.commit({
      ...this.current,
      audio: {
        ...prev,
        ...patch,
        outputProfile: nextProfile,
        outputLatencyByProfile: nextLatencyMap,
        muteInternalPadsByProfile: nextMuteMap,
        sessionSyncPromptByProfile: nextPromptMap,
        latencyMs: nextLatencyMap[nextProfile],
        muteInternalPads: nextMuteMap[nextProfile],
        sessionSyncOnFirstPlay: nextPromptMap[nextProfile],
      },
    });
  }

  patchSystem(patch: Partial<GlobalSystemSettings>): GlobalSettings {
    return this.commit({ ...this.current, system: { ...this.current.system, ...patch } });
  }

  replace(next: unknown): GlobalSettings {
    return this.commit(parseGlobalSettings(next));
  }

  reset(): GlobalSettings {
    return this.commit(defaultGlobalSettings());
  }

  private commit(candidate: GlobalSettings): GlobalSettings {
    this.current = parseGlobalSettings(candidate);
    this.storage.set(GLOBAL_SETTINGS_STORAGE_KEY, JSON.stringify(this.current));
    for (const listener of this.listeners) listener();
    return this.current;
  }
}

let sharedStore: GlobalSettingsStore | null = null;

export function sharedGlobalSettingsStore(): GlobalSettingsStore {
  if (!sharedStore) sharedStore = new GlobalSettingsStore(learnLocalStorage);
  return sharedStore;
}

export function useGlobalSettings(store: GlobalSettingsStore = sharedGlobalSettingsStore()) {
  const settings = useSyncExternalStore(
    store.subscribe,
    () => store.get(),
    () => store.get(),
  );

  const patchMidi = useCallback((patch: Partial<GlobalMidiSettings>) => store.patchMidi(patch), [store]);
  const patchAudio = useCallback((patch: Partial<GlobalAudioSettings>) => store.patchAudio(patch), [store]);
  const patchSystem = useCallback((patch: Partial<GlobalSystemSettings>) => store.patchSystem(patch), [store]);
  const replace = useCallback((next: unknown) => store.replace(next), [store]);
  const reset = useCallback(() => store.reset(), [store]);

  return { store, settings, patchMidi, patchAudio, patchSystem, replace, reset };
}

function readGlobalSettings(storage: KeyValueStorage): GlobalSettings {
  const raw = storage.get(GLOBAL_SETTINGS_STORAGE_KEY);
  if (!raw) return defaultGlobalSettings();
  try {
    return parseGlobalSettings(JSON.parse(raw));
  } catch {
    return defaultGlobalSettings();
  }
}

function parseLocale(value: unknown): AppLocale {
  return value === "pt-BR" ? "pt-BR" : "pt-BR";
}

function parseOutputProfile(value: unknown, fallback: AudioOutputProfileId): AudioOutputProfileId {
  return value === "wired" || value === "bluetooth" ? value : fallback;
}

function parseDrumKitMode(value: unknown, fallback: DrumKitSoundMode): DrumKitSoundMode {
  return value === "acoustic" || value === "synth" ? value : fallback;
}

/** Audio settings patch that restores Master + all individual track/channel volumes to defaults. */
export function defaultMixerVolumesPatch(): Partial<GlobalAudioSettings> {
  const base = defaultGlobalSettings().audio;
  return {
    masterVolume: base.masterVolume,
    masterMuted: false,
    backingVolume: base.backingVolume,
    metronomeVolume: base.metronomeVolume,
    padVolume: base.padVolume,
    trackVolumes: {},
    trackMutes: {},
    midiDrumVolumes: {},
    midiDrumMutes: {},
    midiDrumMasterVolume: 1,
    midiDrumMasterMuted: false,
  };
}

function parseVolumeMap(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value)) {
    if (!k || k.length > 64) continue;
    if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = round2(Math.min(1, Math.max(0, v)));
    }
  }
  return out;
}

function parseBooleanMap(value: unknown): Record<string, boolean> {
  if (!isRecord(value)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(value)) {
    if (!k || k.length > 64) continue;
    if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
