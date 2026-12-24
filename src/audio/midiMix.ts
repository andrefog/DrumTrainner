import type { PieceId, StemId } from "../types/score";
import type { InstrumentPart } from "./instrumentParts";
import type { ListenMode, MixRow } from "./mixRows";
import { DRUM_TRACK_ID } from "./mixRows";

/** Smooth GainNode ramp duration (~15 ms) to avoid clicks/pops on live MIDI mute/volume changes. */
export const MIDI_GAIN_FADE_SEC = 0.015;

/** Tooltip shown on the disabled "Áudio" toggle when the loaded song has no MP3/WAV backing file. */
export const NO_AUDIO_TOOLTIP = "Esta música não possui faixa de áudio MP3";

export type MidiDrumGroupId = "kick" | "snare" | "hihat" | "toms" | "cymbals";

export type MidiDrumGroup = {
  readonly id: MidiDrumGroupId;
  readonly trackId: string;
  readonly label: string;
  readonly pieces: readonly PieceId[];
  readonly iconPiece: PieceId;
};

export const MIDI_DRUM_GROUPS: readonly MidiDrumGroup[] = [
  { id: "kick", trackId: "midi-drum:kick", label: "Bumbo", pieces: ["kick"], iconPiece: "kick" },
  { id: "snare", trackId: "midi-drum:snare", label: "Caixa", pieces: ["snare"], iconPiece: "snare" },
  {
    id: "hihat",
    trackId: "midi-drum:hihat",
    label: "Chimbal",
    pieces: ["hihat_closed", "hihat_open", "hihat_pedal"],
    iconPiece: "hihat_closed",
  },
  {
    id: "toms",
    trackId: "midi-drum:toms",
    label: "Tons",
    pieces: ["tom_high", "tom_mid", "tom_floor"],
    iconPiece: "tom_high",
  },
  {
    id: "cymbals",
    trackId: "midi-drum:cymbals",
    label: "Pratos",
    pieces: ["crash", "ride"],
    iconPiece: "crash",
  },
];

const PIECE_TO_GROUP: Readonly<Record<PieceId, MidiDrumGroupId>> = {
  kick: "kick",
  snare: "snare",
  hihat_closed: "hihat",
  hihat_open: "hihat",
  hihat_pedal: "hihat",
  tom_high: "toms",
  tom_mid: "toms",
  tom_floor: "toms",
  crash: "cymbals",
  ride: "cymbals",
};

const LANE_TO_GROUP: Readonly<Record<string, MidiDrumGroupId>> = {
  kick: "kick",
  snare: "snare",
  hihat: "hihat",
  tom_a: "toms",
  tom_m: "toms",
  surdo: "toms",
  ride: "cymbals",
  crash: "cymbals",
};

export type DrumChartNoteRef = { readonly piece: PieceId } | { readonly lane: string };

/** O(1) lookup from canonical drum piece to its MIDI Mix group. */
export function drumGroupForPiece(piece: PieceId): MidiDrumGroupId {
  return PIECE_TO_GROUP[piece] ?? "snare";
}

/**
 * Returns only the MIDI drum groups that actually appear in the loaded chart,
 * preserving canonical order (`Bumbo`, `Caixa`, `Chimbal`, `Tons`, `Pratos`).
 */
export function buildMidiDrumGroups(notes: readonly DrumChartNoteRef[]): MidiDrumGroup[] {
  if (!notes.length) return [];
  const present = new Set<MidiDrumGroupId>();
  for (const note of notes) {
    if ("piece" in note) {
      present.add(drumGroupForPiece(note.piece));
    } else {
      const mapped = LANE_TO_GROUP[note.lane];
      if (mapped) present.add(mapped);
    }
  }
  return MIDI_DRUM_GROUPS.filter((group) => present.has(group.id));
}

export type MidiDrumMixState = {
  muted: Record<MidiDrumGroupId, boolean>;
  volumes: Record<MidiDrumGroupId, number>;
  masterMuted: boolean;
  masterVolume: number;
};

function clampGain(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

export function initialMidiDrumMix(masterMuted = false): MidiDrumMixState {
  return {
    muted: {
      kick: false,
      snare: false,
      hihat: false,
      toms: false,
      cymbals: false,
    },
    volumes: {
      kick: 1,
      snare: 1,
      hihat: 1,
      toms: 1,
      cymbals: 1,
    },
    masterMuted,
    masterVolume: 1,
  };
}

/** Effective linear gain for a single drum piece group in MIDI Mode (0 when muted). */
export function effectiveDrumGroupGain(state: MidiDrumMixState, groupId: MidiDrumGroupId): number {
  if (state.masterMuted || state.muted[groupId]) return 0;
  return clampGain(state.masterVolume) * clampGain(state.volumes[groupId] ?? 1);
}

/** True when a chart drum piece should be scheduled & heard in MIDI Mode. */
export function isDrumPieceAudibleInMidi(state: MidiDrumMixState, piece: PieceId): boolean {
  return effectiveDrumGroupGain(state, drumGroupForPiece(piece)) > 1e-4;
}

/** True when all present drum groups are effectively muted ("Sem bateria" active). */
export function allMidiDrumsMuted(state: MidiDrumMixState, groups: readonly MidiDrumGroup[]): boolean {
  if (state.masterMuted) return true;
  if (!groups.length) return true;
  return groups.every((group) => state.muted[group.id] || effectiveDrumGroupGain(state, group.id) <= 1e-4);
}

export function toggleMidiDrumGroupMute(state: MidiDrumMixState, groupId: MidiDrumGroupId): MidiDrumMixState {
  const currentlyOff = state.masterMuted || state.muted[groupId];
  if (state.masterMuted && currentlyOff) {
    // Re-enabling a single piece while "Sem bateria" is active unmutes only that piece
    const muted: Record<MidiDrumGroupId, boolean> = {
      kick: true,
      snare: true,
      hihat: true,
      toms: true,
      cymbals: true,
      [groupId]: false,
    };
    return { ...state, masterMuted: false, muted };
  }
  return {
    ...state,
    muted: { ...state.muted, [groupId]: !state.muted[groupId] },
  };
}

export function setMidiDrumGroupVolume(
  state: MidiDrumMixState,
  groupId: MidiDrumGroupId,
  volume: number,
): MidiDrumMixState {
  const clamped = clampGain(volume);
  const nextMuted = clamped > 1e-4 && state.muted[groupId] ? false : state.muted[groupId];
  return {
    ...state,
    muted: { ...state.muted, [groupId]: nextMuted },
    volumes: { ...state.volumes, [groupId]: clamped },
  };
}

export function setMidiDrumMasterVolume(state: MidiDrumMixState, volume: number): MidiDrumMixState {
  const clamped = clampGain(volume);
  return {
    ...state,
    masterMuted: clamped <= 1e-4 ? true : false,
    masterVolume: clamped,
  };
}

/** Quick "Sem bateria" / "Ativar bateria" shortcut for MIDI Mode. */
export function toggleAllMidiDrums(
  state: MidiDrumMixState,
  groups: readonly MidiDrumGroup[],
): MidiDrumMixState {
  const allOff = allMidiDrumsMuted(state, groups);
  if (allOff) {
    const muted = { ...state.muted };
    for (const group of groups) muted[group.id] = false;
    return {
      ...state,
      masterMuted: false,
      masterVolume: state.masterVolume <= 1e-4 ? 1 : state.masterVolume,
      muted,
    };
  }
  return { ...state, masterMuted: true };
}

/** Apply a smooth ~15 ms ramp on a Web Audio AudioParam (safe in minimal mock contexts). */
export function rampAudioParam(param: AudioParam, target: number, now: number, fadeSec = MIDI_GAIN_FADE_SEC): void {
  const safeTarget = Number.isFinite(target) ? Math.max(0, target) : 0;
  if (typeof param.cancelScheduledValues === "function") {
    param.cancelScheduledValues(now);
  }
  if (typeof param.setValueAtTime === "function" && typeof param.linearRampToValueAtTime === "function") {
    const current = Number.isFinite(param.value) ? param.value : safeTarget;
    param.setValueAtTime(current, now);
    param.linearRampToValueAtTime(safeTarget, now + fadeSec);
  } else if (typeof param.setValueAtTime === "function") {
    param.setValueAtTime(safeTarget, now);
  } else {
    param.value = safeTarget;
  }
}

export type DynamicMixView =
  | {
      kind: "midi";
      drumGroups: MidiDrumGroup[];
      melodicTracks: MixRow[];
      /** When melodic MIDI tracks exist, drum pieces are grouped/expandable inside `Bateria`. */
      collapseDrumsIntoGroup: boolean;
    }
  | {
      kind: "audio-single";
      songRow: MixRow;
      showSeparateButton: boolean;
    }
  | {
      kind: "audio-separated";
      rows: MixRow[];
    };

export type DynamicMixPanelState = {
  activeSource: "audio" | "midi";
  audioDisabled: boolean;
  audioDisabledTitle: string;
  view: DynamicMixView;
};

/**
 * Pure view-model resolver for the dynamic Mix panel (`Áudio` ↔ `Modo MIDI`).
 *
 * - When MIDI Mode is active (or the song has no audio file): shows separated MIDI tracks
 *   (drum piece groups from the chart + genuine musical melodic tracks from multi-track `.mid`).
 * - When Audio Mode is active and stems are NOT separated yet: shows ONLY the single `Música`
 *   track + the `Separar trilhas` button (zero MIDI tracks).
 * - When Audio Mode is active and stems ARE separated: shows the separated audio stem tracks.
 */
export function resolveDynamicMixPanelState(input: {
  listenMode: ListenMode;
  separated: boolean;
  hasSongAudio: boolean;
  stemIds: readonly StemId[];
  melodicParts: readonly Pick<InstrumentPart, "id" | "label">[];
  chartNotes: readonly DrumChartNoteRef[];
  canSeparate: boolean;
}): DynamicMixPanelState {
  const audioDisabled = !input.hasSongAudio;
  const activeSource: "audio" | "midi" = audioDisabled || input.listenMode === "none" ? "midi" : "audio";

  if (activeSource === "midi") {
    const drumGroups = buildMidiDrumGroups(input.chartNotes);
    const melodicTracks: MixRow[] = input.melodicParts.map((part) => ({
      id: part.id,
      label: part.label,
      stem: null,
      kind: "midi",
    }));
    return {
      activeSource: "midi",
      audioDisabled,
      audioDisabledTitle: audioDisabled ? NO_AUDIO_TOOLTIP : "",
      view: {
        kind: "midi",
        drumGroups,
        melodicTracks,
        collapseDrumsIntoGroup: melodicTracks.length > 0,
      },
    };
  }

  if (input.separated && input.listenMode === "stems") {
    const rows: MixRow[] = [];
    const hasFourStems = input.stemIds.includes("vocals") || input.stemIds.includes("bass");
    if (input.stemIds.includes("drums")) {
      rows.push({ id: DRUM_TRACK_ID, label: "Bateria", stem: "drums", kind: "audio" });
    }
    if (input.stemIds.includes("vocals")) {
      rows.push({ id: "vocals", label: "Voz", stem: "vocals", kind: "audio" });
    }
    if (input.stemIds.includes("bass")) {
      rows.push({ id: "bass", label: "Baixo", stem: "bass", kind: "audio" });
    }
    if (input.stemIds.includes("other")) {
      rows.push({
        id: "other",
        label: hasFourStems ? "Guitarra" : "Sem bateria",
        stem: "other",
        kind: "audio",
      });
    }
    return {
      activeSource: "audio",
      audioDisabled: false,
      audioDisabledTitle: "",
      view: {
        kind: "audio-separated",
        rows,
      },
    };
  }

  return {
    activeSource: "audio",
    audioDisabled: false,
    audioDisabledTitle: "",
    view: {
      kind: "audio-single",
      songRow: {
        id: "song",
        label: "Música",
        stem: input.stemIds.includes("other") ? "other" : null,
        kind: "audio",
      },
      showSeparateButton: !input.separated && input.canSeparate,
    },
  };
}
