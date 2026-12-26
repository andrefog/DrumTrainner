import { DEFAULT_JUDGE_DIFFICULTY, isJudgeDifficulty, type JudgeDifficultyId } from "../judge/difficulty";
import type { CountInStyle } from "../train/countIn";
import { isCountInStyle } from "../train/countIn";
import { defaultThemeForExperienceMode, isValidHexColor, resolveThemeId, type ThemeId } from "../theme/themes";
import { PIECE_ORDER } from "../pieces/mapping";
import type { LaneLayoutMode } from "../prefs/uiPrefs";
import type { PieceId, VisualMode } from "../types/score";
import type { FestivityChoice } from "../seasonal/registry";
import { isFestivityChoice } from "../seasonal/registry";
import type { RegionChoice } from "../region/region";
import { isRegionChoice } from "../region/region";

export type ProfileKind = "kid" | "adult";

export type ProfilePrefs = {
  theme: ThemeId;
  pro: boolean;
  laneLayout: LaneLayoutMode;
  visualMode: VisualMode;
  metronome: boolean;
  guide: boolean;
  hitSound: boolean;
  volume: number;
  latency: number;
  lastPresetId: string | null;
  /** Stick count-off before play, lessons, and loops that ask for one. */
  countIn: CountInStyle;
  /** Full-screen character that clicks the sticks. Numbers still show when this is off. */
  countInAnimation: boolean;
  /** Automático resolves by IP country, then the browser locale. */
  region: RegionChoice;
  /** Automático follows the festive calendar for the resolved region. */
  festivity: FestivityChoice;
  /** Legacy combined decorative effects flag (kept synchronized for backwards compatibility). */
  visualEffects: boolean;
  /** Show the side mascot HUD during gameplay (and summary result). */
  showSideMascot: boolean;
  /** Show star trails and hit impact particles along notes. */
  noteParticles: boolean;
  /** Show animated background elements for themes that support animations (e.g. Céu Divertido). */
  themeAnimations: boolean;
  /** Guitar Hero-style pulsing aura on 3D & 2D tracks when entering Rock streak state. */
  streakGlow: boolean;
  /** Optional custom hex background color (`#rrggbb`) for sheet music paper; null inherits active theme. */
  sheetBgColor: string | null;
  /** 4-level hit-judgment difficulty (Orgulho da Mamãe -> El Estepario Siberiano). */
  judgeDifficulty: JudgeDifficultyId;
  /** Suppress weak pad-to-pad crosstalk and accidental hi-hat pedal chicks. */
  crosstalkFilter: boolean;
  /** When true (default), sticking uses universal R / L; when false, uses locale labels (D / E in pt-BR). */
  useUniversalStickingNotation: boolean;
  /** Left-handed kit mirroring (swaps R <-> L in presentation without mutating charts). */
  leftHanded: boolean;
  /** Default state of "Mãos (Auto)" when opening imported songs without explicit sticking. */
  autoStickingDefault: boolean;
  /** Track speed / highway & sheet zoom scale (0.8..2.0). */
  zoom: number;
  /** Whether to display the static groove reference card when available. */
  showGrooveCard: boolean;
  /** "Baterista Noob": smoothly adapts band playbackRate to follow a steady early/late drummer. */
  bandFollowDrummer: boolean;
  /** Explicitly enabled drum pieces persisted strictly per profile (never mutated by visual song-lane filtering). */
  enabledPieces: PieceId[];
};

export const AVATAR_CHOICES = ["🥁", "🎵", "⭐", "🐱", "🦁", "🚀", "🎸", "🌈"] as const;

export function defaultPrefs(kind: ProfileKind): ProfilePrefs {
  const kid = kind !== "adult";
  return {
    theme: defaultThemeForExperienceMode(kid ? "kids" : "adult"),
    pro: !kid,
    laneLayout: "song",
    visualMode: "rockband",
    metronome: kid,
    guide: false,
    hitSound: true,
    volume: 0.85,
    latency: 0,
    lastPresetId: null,
    countIn: "classic",
    countInAnimation: kid,
    region: "auto",
    festivity: "auto",
    visualEffects: kid,
    showSideMascot: kid,
    noteParticles: kid,
    themeAnimations: kid,
    streakGlow: kid,
    sheetBgColor: null,
    judgeDifficulty: kid ? "mamae" : DEFAULT_JUDGE_DIFFICULTY,
    crosstalkFilter: true,
    useUniversalStickingNotation: true,
    leftHanded: false,
    autoStickingDefault: false,
    zoom: 1.2,
    showGrooveCard: true,
    bandFollowDrummer: false,
    enabledPieces: [...PIECE_ORDER],
  };
}

export function parseKind(value: unknown): ProfileKind {
  return value === "adult" ? "adult" : "kid";
}

export function sanitizeAvatar(value: unknown): string {
  if (typeof value !== "string") return "🥁";
  const trimmed = value.trim();
  if (!trimmed || [...trimmed].length > 8) return "🥁";
  return trimmed;
}

export function parsePrefs(value: unknown, kind: ProfileKind): ProfilePrefs {
  const base = defaultPrefs(kind);
  if (!isRecord(value)) return base;
  const theme: ThemeId = resolveThemeId(value.theme, base.theme);
  return {
    theme,
    pro: typeof value.pro === "boolean" ? value.pro : base.pro,
    laneLayout: value.laneLayout === "kit" ? "kit" : "song",
    visualMode: isMode(value.visualMode) ? value.visualMode : base.visualMode,
    metronome: typeof value.metronome === "boolean" ? value.metronome : base.metronome,
    guide: typeof value.guide === "boolean" ? value.guide : base.guide,
    hitSound: typeof value.hitSound === "boolean" ? value.hitSound : base.hitSound,
    volume: clamp(value.volume, 0, 1, base.volume),
    latency: clamp(value.latency, -100, 100, base.latency),
    lastPresetId: typeof value.lastPresetId === "string" && value.lastPresetId ? value.lastPresetId : null,
    countIn: isCountInStyle(value.countIn) ? value.countIn : base.countIn,
    countInAnimation: typeof value.countInAnimation === "boolean" ? value.countInAnimation : base.countInAnimation,
    region: isRegionChoice(value.region) ? value.region : base.region,
    festivity: isFestivityChoice(value.festivity) ? value.festivity : base.festivity,
    visualEffects: typeof value.visualEffects === "boolean" ? value.visualEffects : base.visualEffects,
    showSideMascot:
      typeof value.showSideMascot === "boolean" ? value.showSideMascot : base.showSideMascot,
    noteParticles:
      typeof value.noteParticles === "boolean"
        ? value.noteParticles
        : typeof value.visualEffects === "boolean"
          ? value.visualEffects
          : base.noteParticles,
    themeAnimations:
      typeof value.themeAnimations === "boolean"
        ? value.themeAnimations
        : typeof value.visualEffects === "boolean"
          ? value.visualEffects
          : base.themeAnimations,
    streakGlow: typeof value.streakGlow === "boolean" ? value.streakGlow : base.streakGlow,
    sheetBgColor: isValidHexColor(value.sheetBgColor) ? value.sheetBgColor.trim().toLowerCase() : null,
    judgeDifficulty: isJudgeDifficulty(value.judgeDifficulty) ? value.judgeDifficulty : base.judgeDifficulty,
    crosstalkFilter: typeof value.crosstalkFilter === "boolean" ? value.crosstalkFilter : base.crosstalkFilter,
    useUniversalStickingNotation:
      typeof value.useUniversalStickingNotation === "boolean"
        ? value.useUniversalStickingNotation
        : base.useUniversalStickingNotation,
    leftHanded: typeof value.leftHanded === "boolean" ? value.leftHanded : base.leftHanded,
    autoStickingDefault:
      typeof value.autoStickingDefault === "boolean" ? value.autoStickingDefault : base.autoStickingDefault,
    zoom: Math.round(clamp(value.zoom, 0.8, 2, base.zoom) * 10) / 10,
    showGrooveCard: typeof value.showGrooveCard === "boolean" ? value.showGrooveCard : base.showGrooveCard,
    bandFollowDrummer:
      typeof value.bandFollowDrummer === "boolean" ? value.bandFollowDrummer : base.bandFollowDrummer,
    enabledPieces: parseEnabledPieces(value.enabledPieces),
  };
}

const VALID_PIECE_SET = new Set<string>(PIECE_ORDER);

export function parseEnabledPieces(value: unknown): PieceId[] {
  if (!Array.isArray(value)) return [...PIECE_ORDER];
  const seen = new Set<PieceId>();
  for (const item of value) {
    if (typeof item === "string" && VALID_PIECE_SET.has(item)) {
      seen.add(item as PieceId);
    }
  }
  if (seen.size === 0) return [...PIECE_ORDER];
  return PIECE_ORDER.filter((id) => seen.has(id));
}

function isMode(value: unknown): value is VisualMode {
  return value === "rockband" || value === "melodics" || value === "staff";
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
