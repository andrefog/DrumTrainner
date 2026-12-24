import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_ROOM_AMBIENCE, type DrumKitSoundMode } from "../engine/drumSampleEngine";
import { learnLocalStorage, type KeyValueStorage } from "../learn/storage";

export const GLOBAL_SETTINGS_STORAGE_KEY = "drumtrainner.global.v1";

export type { DrumKitSoundMode };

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
  /** Audio/visual timing offset in ms (-150..150). */
  latencyMs: number;
  /** Master output volume (0..1). */
  masterVolume: number;
  /** Backing track / song stems volume (0..1). */
  backingVolume: number;
  /** Metronome and count-in stick click volume (0..1). */
  metronomeVolume: number;
  /** Internal synthesized pad hit volume (0..1). */
  padVolume: number;
  /** Silence internal pad synth hits (useful when monitoring directly from the Alesis module). */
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
      latencyMs: 0,
      masterVolume: 0.85,
      backingVolume: 0.85,
      metronomeVolume: 0.8,
      padVolume: 0.85,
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
      latencyMs: Math.round(clamp(audioRaw.latencyMs, -150, 150, base.audio.latencyMs)),
      masterVolume: round2(clamp(audioRaw.masterVolume, 0, 1, base.audio.masterVolume)),
      backingVolume: round2(clamp(audioRaw.backingVolume, 0, 1, base.audio.backingVolume)),
      metronomeVolume: round2(clamp(audioRaw.metronomeVolume, 0, 1, base.audio.metronomeVolume)),
      padVolume: round2(clamp(audioRaw.padVolume, 0, 1, base.audio.padVolume)),
      muteInternalPads:
        typeof audioRaw.muteInternalPads === "boolean" ? audioRaw.muteInternalPads : base.audio.muteInternalPads,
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
    return this.commit({ ...this.current, audio: { ...this.current.audio, ...patch } });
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

function parseDrumKitMode(value: unknown, fallback: DrumKitSoundMode): DrumKitSoundMode {
  return value === "acoustic" || value === "synth" ? value : fallback;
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
