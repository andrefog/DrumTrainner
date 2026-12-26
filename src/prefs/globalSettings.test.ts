import { describe, expect, it, vi } from "vitest";
import { AudioClock } from "../audio/AudioClock";
import { Synth } from "../audio/Synth";
import { shouldPlayHitSound } from "../input/hitAudio";
import { InputHub, shouldIgnoreMidiVelocity } from "../input/InputHub";
import { HitJudge } from "../judge/HitJudge";
import { ProgressStore } from "../learn/progress";
import { LEARN_STORAGE_KEY, MemoryStorage } from "../learn/storage";
import { ScoreLoop } from "../score/ScoreLoop";
import { buildProfileCardSummary } from "../profiles/profileSummary";
import { exportAppBackup, MAX_BACKUP_BYTES, parseAppBackup } from "./backup";
import {
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_MIN_VELOCITY,
  GlobalSettingsStore,
  defaultGlobalSettings,
  parseGlobalSettings,
  sanitizeBackendUrl,
} from "./globalSettings";

describe("legacy profile migration to mascotId", () => {
  it("migrates saved legacy emoji/SVG profiles without mascotId while preserving progress", () => {
    const storage = new MemoryStorage();
    const legacySave = {
      version: 1,
      activePlayerId: "p-kid",
      players: [
        {
          id: "p-kid",
          name: "Liz",
          avatar: "🐱",
          kind: "kid",
          createdAt: "2026-01-01T00:00:00.000Z",
          prefs: { theme: "infantil", useUniversalStickingNotation: false },
          lessons: {
            "c1-pulso": {
              stars: 3,
              bestAccuracy: 96,
              attempts: 2,
              passes: 2,
              targetPasses: 1,
              bestBpm: 90,
              lastBpm: 90,
            },
          },
          songs: {},
          practiceDays: ["2026-01-01"],
          stickers: ["first-star"],
        },
        {
          id: "p-unknown",
          name: "Convidado",
          avatar: "svg-legacy-8",
          kind: "adult",
          createdAt: "2026-01-02T00:00:00.000Z",
          prefs: { theme: "escuro" },
          lessons: {},
          songs: {},
          practiceDays: [],
          stickers: [],
        },
      ],
    };
    storage.set(LEARN_STORAGE_KEY, JSON.stringify(legacySave));

    const store = new ProgressStore({ storage });
    const players = store.players();
    expect(players).toHaveLength(2);
    expect(players[0].mascotId).toBe("bunny");
    expect(players[0].lessons["c1-pulso"]?.stars).toBe(3);
    expect(players[0].prefs.useUniversalStickingNotation).toBe(false);
    expect(players[0].themeId).toBe("kids-sky");
    expect(players[0].experienceMode).toBe("kids");
    expect(players[1].mascotId).toBe("random");
    expect(players[1].prefs.theme).toBe("studio-dark");
    expect(players[1].themeId).toBe("studio-dark");
    expect(players[1].experienceMode).toBe("adult");
  });
});

describe("independent persistence between globalSettings and profileSettings", () => {
  it("keeps global MIDI/audio/system settings unchanged when switching between profiles", () => {
    const storage = new MemoryStorage();
    const globalStore = new GlobalSettingsStore(storage);
    const profilesStore = new ProgressStore({ storage });

    globalStore.patchMidi({ selectedDeviceId: "alesis-nitro-1", debounceMs: 35, minVelocity: 18 });
    globalStore.patchAudio({
      latencyMs: -25,
      masterVolume: 0.9,
      masterMuted: false,
      backingVolume: 0.7,
      metronomeVolume: 0.65,
      padVolume: 0.5,
      trackVolumes: {},
      trackMutes: {},
      midiDrumVolumes: {},
      midiDrumMutes: {},
      midiDrumMasterVolume: 1,
      midiDrumMasterMuted: false,
      muteInternalPads: true,
      drumKitMode: "synth",
      roomAmbience: 0.35,
    });

    const kid = profilesStore.create("Liz", { mascotId: "bunny", experienceMode: "kids", theme: "kids-sky", leftHanded: false });
    const adult = profilesStore.create("André", { mascotId: "daddy", experienceMode: "adult", theme: "studio-dark", leftHanded: true });
    if (!kid.ok || !adult.ok) throw new Error("Expected both profiles to be created");

    profilesStore.patchPrefs(kid.player.id, { useUniversalStickingNotation: false, judgeDifficulty: "mamae", zoom: 1.0 });
    profilesStore.patchPrefs(adult.player.id, {
      useUniversalStickingNotation: true,
      judgeDifficulty: "estepario",
      zoom: 1.6,
      autoStickingDefault: true,
    });

    // Switch back to kid profile
    profilesStore.select(kid.player.id);

    // Reload both stores from the same persisted storage
    const reloadedGlobal = new GlobalSettingsStore(storage);
    const reloadedProfiles = new ProgressStore({ storage });

    expect(reloadedGlobal.get().midi).toEqual({
      selectedDeviceId: "alesis-nitro-1",
      debounceMs: 35,
      minVelocity: 18,
      crosstalkFilter: true,
    });
    expect(reloadedGlobal.get().audio).toEqual({
      outputProfile: "wired",
      outputLatencyByProfile: { wired: -25, bluetooth: 446 },
      muteInternalPadsByProfile: { wired: true, bluetooth: true },
      sessionSyncPromptByProfile: { wired: false, bluetooth: true },
      sessionSyncOnFirstPlay: false,
      latencyMs: -25,
      masterVolume: 0.9,
      masterMuted: false,
      backingVolume: 0.7,
      metronomeVolume: 0.65,
      padVolume: 0.5,
      trackVolumes: {},
      trackMutes: {},
      midiDrumVolumes: {},
      midiDrumMutes: {},
      midiDrumMasterVolume: 1,
      midiDrumMasterMuted: false,
      muteInternalPads: true,
      startMusicEnabled: true,
      drumKitMode: "synth",
      roomAmbience: 0.35,
    });

    const activeKid = reloadedProfiles.active();
    expect(activeKid?.id).toBe(kid.player.id);
    expect(activeKid?.mascotId).toBe("bunny");
    expect(activeKid?.prefs.theme).toBe("kids-sky");
    expect(activeKid?.prefs.useUniversalStickingNotation).toBe(false);
    expect(activeKid?.prefs.leftHanded).toBe(false);
    expect(activeKid?.prefs.judgeDifficulty).toBe("mamae");
    expect(activeKid?.prefs.zoom).toBe(1.0);

    // Switch to adult profile: global settings remain intact, profile settings swap cleanly
    reloadedProfiles.select(adult.player.id);
    const activeAdult = reloadedProfiles.active();
    expect(activeAdult?.mascotId).toBe("daddy");
    expect(activeAdult?.prefs.theme).toBe("studio-dark");
    expect(activeAdult?.prefs.useUniversalStickingNotation).toBe(true);
    expect(activeAdult?.prefs.leftHanded).toBe(true);
    expect(activeAdult?.prefs.judgeDifficulty).toBe("estepario");
    expect(activeAdult?.prefs.autoStickingDefault).toBe(true);
    expect(activeAdult?.prefs.zoom).toBe(1.6);
    expect(reloadedGlobal.get().audio.latencyMs).toBe(-25);
    expect(reloadedGlobal.get().audio.muteInternalPads).toBe(true);
  });

  it("persists startMusicEnabled (default true) across reloads when user pauses on Start Screen", () => {
    const storage = new MemoryStorage();
    const first = new GlobalSettingsStore(storage);
    expect(first.get().audio.startMusicEnabled).toBe(true);

    // User pauses music on Start Screen
    first.patchAudio({ startMusicEnabled: false });

    // Reloading app / returning to Start Screen preserves paused state
    const reloaded = new GlobalSettingsStore(storage);
    expect(reloaded.get().audio.startMusicEnabled).toBe(false);

    // Resuming persists true again
    reloaded.patchAudio({ startMusicEnabled: true });
    expect(new GlobalSettingsStore(storage).get().audio.startMusicEnabled).toBe(true);
  });

  it("clamps global values and sanitizes unsafe backend URLs", () => {
    const parsed = parseGlobalSettings({
      midi: { debounceMs: 999, minVelocity: -5 },
      audio: {
        latencyMs: 1500,
        masterVolume: 2.5,
        muteInternalPads: true,
        drumKitMode: "invalid-mode",
        roomAmbience: 1.8,
      },
      system: { backendUrl: "javascript:alert(1)" },
    });
    expect(parsed.midi.debounceMs).toBe(120);
    expect(parsed.midi.minVelocity).toBe(0);
    expect(parsed.audio.latencyMs).toBe(1000);
    expect(parsed.audio.masterVolume).toBe(1);
    expect(parsed.audio.drumKitMode).toBe("acoustic");
    expect(parsed.audio.roomAmbience).toBe(1);
    expect(parsed.system.backendUrl).toBe("");
    expect(sanitizeBackendUrl("http://localhost:8000/")).toBe("http://localhost:8000");
    expect(sanitizeBackendUrl("/api")).toBe("/api");
    expect(sanitizeBackendUrl("//evil.example")).toBe("");
  });

  it("builds real profile card summary metrics from persisted progress", () => {
    const store = new ProgressStore({ storage: new MemoryStorage(), now: () => new Date("2026-04-10T12:00:00Z") });
    const created = store.create("Tomás", { mascotId: "tomas", experienceMode: "adult", theme: "studio-light" });
    if (!created.ok) throw new Error("create");
    store.record(
      "c1-pulso",
      { score: 1000, accuracy: 95, perfect: 18, good: 1, poor: 0, miss: 1, maxCombo: 19, averageMs: 4, tendency: "no tempo" },
      100,
    );
    const active = store.active();
    if (!active) throw new Error("active");
    const summary = buildProfileCardSummary(active, new Date("2026-04-10T18:00:00Z"));
    expect(summary.theme).toBe("studio-light");
    expect(summary.themeBadge).toBe("Estúdio Claro");
    expect(summary.completedLessons).toBe(1);
    expect(summary.totalStars).toBeGreaterThan(0);
    expect(summary.averageAccuracy).toBe(95);
    expect(summary.bestBpm).toBe(80);
    expect(summary.streak).toBe(1);
  });
});

describe("backup export and import validation", () => {
  it("round-trips profiles and global settings cleanly", () => {
    const storage = new MemoryStorage();
    const globalStore = new GlobalSettingsStore(storage);
    const profilesStore = new ProgressStore({ storage });

    globalStore.patchMidi({ debounceMs: 40, minVelocity: 15 });
    globalStore.patchAudio({ latencyMs: 15, muteInternalPads: true });
    profilesStore.create("Filipe", { mascotId: "filipe", experienceMode: "adult", theme: "studio-dark", leftHanded: true });

    const json = exportAppBackup({
      profilesState: profilesStore.exportState(),
      globalSettings: globalStore.get(),
      exportedAt: "2026-04-10T10:00:00.000Z",
    });

    const imported = parseAppBackup(json);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.summary.profileCount).toBe(1);
    expect(imported.data.globalSettings.midi.debounceMs).toBe(40);
    expect(imported.data.globalSettings.audio.muteInternalPads).toBe(true);
    expect(imported.data.profiles.players[0].name).toBe("Filipe");
    expect(imported.data.profiles.players[0].mascotId).toBe("filipe");
    expect(imported.data.profiles.players[0].prefs.leftHanded).toBe(true);
  });

  it("rejects malformed JSON, wrong app/version, oversized payloads, and strips prototype pollution keys", () => {
    expect(parseAppBackup("").ok).toBe(false);
    expect(parseAppBackup("{not-valid-json").ok).toBe(false);
    expect(parseAppBackup(JSON.stringify({ app: "other", version: 1 })).ok).toBe(false);
    expect(parseAppBackup(JSON.stringify({ app: "drumtrainner", version: 99 })).ok).toBe(false);
    expect(parseAppBackup("x".repeat(MAX_BACKUP_BYTES + 10)).ok).toBe(false);

    const malicious = JSON.stringify({
      app: "drumtrainner",
      version: 1,
      exportedAt: "2026-04-10T10:00:00.000Z",
      globalSettings: defaultGlobalSettings(),
      profiles: { version: 1, activePlayerId: null, players: [] },
      __proto__: { polluted: true },
    });
    const parsed = parseAppBackup(malicious);
    expect(parsed.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("debounceMs, minVelocity, and muteInternalPads", () => {
  it("filters MIDI hits below minVelocity and applies configurable debounceMs", () => {
    expect(DEFAULT_DEBOUNCE_MS).toBe(25);
    expect(DEFAULT_MIN_VELOCITY).toBe(10);
    expect(shouldIgnoreMidiVelocity(9, 10)).toBe(true);
    expect(shouldIgnoreMidiVelocity(10, 10)).toBe(false);
    expect(shouldIgnoreMidiVelocity(0, 0)).toBe(false);

    const clock = new AudioClock();
    const synth = new Synth(clock);
    const loop = new ScoreLoop(clock, synth);
    const judge = new HitJudge(clock, synth, loop);
    const hub = new InputHub(clock, judge);

    const hits: Array<{ piece: string; vel: number }> = [];
    hub.setHitInterceptor((piece, vel) => hits.push({ piece, vel }));
    hub.setDebounceMs(50);
    hub.setMinVelocity(20);

    let fakeNow = 1000;
    const perfSpy = vi.spyOn(performance, "now").mockImplementation(() => fakeNow);

    try {
      // Snare default MIDI note is 38
      const sendMidi = (note: number, velocity: number) => {
        (hub as unknown as { _onMidi: (ev: MIDIMessageEvent) => void })._onMidi({
          data: new Uint8Array([0x90, note, velocity]),
        } as MIDIMessageEvent);
      };

      // Below minVelocity (15 < 20) -> ignored
      sendMidi(38, 15);
      expect(hits).toHaveLength(0);

      // Valid hit (80 >= 20) -> accepted
      sendMidi(38, 80);
      expect(hits).toHaveLength(1);

      // Rebound 20ms later (< 50ms debounce) -> ignored
      fakeNow += 20;
      sendMidi(38, 90);
      expect(hits).toHaveLength(1);

      // After 55ms (>= 50ms debounce) -> accepted
      fakeNow += 55;
      sendMidi(38, 95);
      expect(hits).toHaveLength(2);
    } finally {
      perfSpy.mockRestore();
    }
  });

  it("respects muteInternalPads on pad feedback without muting explicit preview hits", () => {
    expect(shouldPlayHitSound("keyboard", true, false)).toBe(true);
    expect(shouldPlayHitSound("keyboard", true, true)).toBe(false);
    expect(shouldPlayHitSound("pointer", true, true)).toBe(false);
    expect(shouldPlayHitSound("midi", true, false)).toBe(false);

    const clock = new AudioClock();
    const synth = new Synth(clock);
    synth.setMix({ masterVolume: 0.85, padVolume: 0.85, muteInternalPads: true });
    // padHit must return false immediately without touching AudioContext when muted
    expect(synth.padHit("snare", null, 100)).toBe(false);
  });
});
