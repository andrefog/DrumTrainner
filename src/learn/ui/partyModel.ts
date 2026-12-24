import { STICKERS, stickerById } from "../copy";
import type { RewardEvent } from "../rewards";
import type { StarRating, Unit } from "../types";

export type PartyStickerIconId =
  | "gold_snare"
  | "eighth_snare"
  | "rest_pause"
  | "snare_pause"
  | "gold_kick"
  | "accent_snare"
  | "kick_snare"
  | "hihat_shine"
  | "rock_band"
  | "first_groove"
  | "tom_fill"
  | "tom_sticks"
  | "streak_fire";

export type PartyStickerItem = {
  id: string;
  shortLabel: string;
  phrase: string;
  icon: PartyStickerIconId;
  pastel: string;
  border: string;
  pill: string;
  darkBorder: string;
};

export type PartyUnitItem = {
  unitId: string;
  title: string;
  description: string;
  icon: PartyStickerIconId;
  kidsGrad: string;
  darkBorder: string;
  lightAccent: string;
};

export type PartySummaryModel = {
  achievementCount: number;
  headline: string;
  subtext: string;
  stars: StarRating;
  streakLabel: string;
  studioMetrics: string[];
  stickers: PartyStickerItem[];
  units: PartyUnitItem[];
  stickerGridLayout: "empty" | "compact" | "full";
};

type StickerVisualSpec = Omit<PartyStickerItem, "id" | "phrase">;

const STICKER_VISUALS: Record<string, StickerVisualSpec> = {
  [STICKERS.threeStars.id]: {
    shortLabel: "Adesivo de Ouro",
    icon: "gold_snare",
    pastel: "#fef3c7",
    border: "#f59e0b",
    pill: "#d97706",
    darkBorder: "rgba(251, 191, 36, 0.48)",
  },
  [STICKERS.caixa.id]: {
    shortLabel: "Caixa Sorridente",
    icon: "snare_pause",
    pastel: "#e0f2fe",
    border: "#0ea5e9",
    pill: "#0369a1",
    darkBorder: "rgba(14, 165, 233, 0.48)",
  },
  [STICKERS.colcheias.id]: {
    shortLabel: "Colcheias na Caixa",
    icon: "eighth_snare",
    pastel: "#e0f2fe",
    border: "#38bdf8",
    pill: "#0284c7",
    darkBorder: "rgba(56, 189, 248, 0.48)",
  },
  [STICKERS.pausas.id]: {
    shortLabel: "Pausa Esperta",
    icon: "rest_pause",
    pastel: "#f3e8ff",
    border: "#a855f7",
    pill: "#7c3aed",
    darkBorder: "rgba(168, 85, 247, 0.48)",
  },
  [STICKERS.bumbo.id]: {
    shortLabel: "Bumbo Dourado",
    icon: "gold_kick",
    pastel: "#fef9c3",
    border: "#eab308",
    pill: "#ca8a04",
    darkBorder: "rgba(234, 179, 8, 0.48)",
  },
  [STICKERS.acentos.id]: {
    shortLabel: "Acento Forte",
    icon: "accent_snare",
    pastel: "#ffe4e6",
    border: "#fb7185",
    pill: "#e11d48",
    darkBorder: "rgba(251, 113, 133, 0.48)",
  },
  [STICKERS.juntos.id]: {
    shortLabel: "Bumbo e Caixa",
    icon: "kick_snare",
    pastel: "#ffedd5",
    border: "#fb923c",
    pill: "#ea580c",
    darkBorder: "rgba(251, 146, 60, 0.48)",
  },
  [STICKERS.chimbal.id]: {
    shortLabel: "Chimbal Brilhante",
    icon: "hihat_shine",
    pastel: "#fef3c7",
    border: "#f59e0b",
    pill: "#b45309",
    darkBorder: "rgba(245, 158, 11, 0.48)",
  },
  [STICKERS.rock.id]: {
    shortLabel: "Banda de Rock",
    icon: "rock_band",
    pastel: "#fce7f3",
    border: "#f472b6",
    pill: "#db2777",
    darkBorder: "rgba(244, 114, 182, 0.48)",
  },
  [STICKERS.toms.id]: {
    shortLabel: "Virada Colorida",
    icon: "tom_fill",
    pastel: "#f3e8ff",
    border: "#c084fc",
    pill: "#9333ea",
    darkBorder: "rgba(192, 132, 252, 0.48)",
  },
  [STICKERS.crash.id]: {
    shortLabel: "Crash de Festa",
    icon: "tom_sticks",
    pastel: "#e0e7ff",
    border: "#818cf8",
    pill: "#4f46e5",
    darkBorder: "rgba(129, 140, 248, 0.48)",
  },
  [STICKERS.streak3.id]: {
    shortLabel: "3 Dias Seguidos",
    icon: "streak_fire",
    pastel: "#ffedd5",
    border: "#f97316",
    pill: "#c2410c",
    darkBorder: "rgba(249, 115, 22, 0.48)",
  },
  [STICKERS.streak7.id]: {
    shortLabel: "Semana Inteira",
    icon: "streak_fire",
    pastel: "#dcfce7",
    border: "#22c55e",
    pill: "#15803d",
    darkBorder: "rgba(34, 197, 94, 0.48)",
  },
  [STICKERS.unitHats.id]: {
    shortLabel: "Porta do Chimbal",
    icon: "hihat_shine",
    pastel: "#cffafe",
    border: "#06b6d4",
    pill: "#0e7490",
    darkBorder: "rgba(34, 211, 238, 0.48)",
  },
  [STICKERS.unitFills.id]: {
    shortLabel: "Porta das Viradas",
    icon: "tom_fill",
    pastel: "#fae8ff",
    border: "#d946ef",
    pill: "#a21caf",
    darkBorder: "rgba(217, 70, 239, 0.48)",
  },
};

const FALLBACK_PALETTES: readonly StickerVisualSpec[] = [
  {
    shortLabel: "Conquista",
    icon: "gold_snare",
    pastel: "#fef3c7",
    border: "#f59e0b",
    pill: "#d97706",
    darkBorder: "rgba(251, 191, 36, 0.45)",
  },
  {
    shortLabel: "Conquista",
    icon: "first_groove",
    pastel: "#dcfce7",
    border: "#4ade80",
    pill: "#16a34a",
    darkBorder: "rgba(74, 222, 128, 0.45)",
  },
  {
    shortLabel: "Conquista",
    icon: "eighth_snare",
    pastel: "#e0f2fe",
    border: "#38bdf8",
    pill: "#0284c7",
    darkBorder: "rgba(56, 189, 248, 0.45)",
  },
  {
    shortLabel: "Conquista",
    icon: "tom_sticks",
    pastel: "#e0e7ff",
    border: "#818cf8",
    pill: "#4f46e5",
    darkBorder: "rgba(129, 140, 248, 0.45)",
  },
];

const UNIT_STYLE_BY_ID: Record<
  string,
  { icon: PartyStickerIconId; kidsGrad: string; darkBorder: string; lightAccent: string }
> = {
  c2: {
    icon: "kick_snare",
    kidsGrad: "linear-gradient(135deg, #f97316 0%, #ea580c 100%)",
    darkBorder: "rgba(251, 146, 60, 0.48)",
    lightAccent: "#ea580c",
  },
  c3: {
    icon: "hihat_shine",
    kidsGrad: "linear-gradient(135deg, #06b6d4 0%, #2563eb 100%)",
    darkBorder: "rgba(34, 211, 238, 0.48)",
    lightAccent: "#2563eb",
  },
  c4: {
    icon: "tom_fill",
    kidsGrad: "linear-gradient(135deg, #ec4899 0%, #9333ea 55%, #f97316 100%)",
    darkBorder: "rgba(244, 114, 182, 0.48)",
    lightAccent: "#9333ea",
  },
};

const DEFAULT_UNIT_STYLE = {
  icon: "first_groove" as PartyStickerIconId,
  kidsGrad: "linear-gradient(135deg, #06b6d4 0%, #4f46e5 100%)",
  darkBorder: "rgba(56, 189, 248, 0.48)",
  lightAccent: "#2563eb",
};

const STICKER_BY_LINE = new Map<string, (typeof STICKERS)[keyof typeof STICKERS]>(
  Object.values(STICKERS).map((s) => [s.line, s]),
);

function stickerItemFromId(stickerId: string, fallbackPhrase?: string): PartyStickerItem {
  const def = stickerById(stickerId);
  const visual = STICKER_VISUALS[stickerId] ?? FALLBACK_PALETTES[0];
  return {
    id: stickerId,
    shortLabel: visual.shortLabel || def?.name || "Adesivo",
    phrase: def?.line ?? fallbackPhrase ?? visual.shortLabel,
    icon: visual.icon,
    pastel: visual.pastel,
    border: visual.border,
    pill: visual.pill,
    darkBorder: visual.darkBorder,
  };
}

function unitItemFromId(unitId: string, unitsCatalog: readonly Unit[], fallbackMessage?: string): PartyUnitItem {
  const unit = unitsCatalog.find((u) => u.id === unitId);
  const style = UNIT_STYLE_BY_ID[unitId] ?? DEFAULT_UNIT_STYLE;
  const rawTitle = unit?.title ?? fallbackMessage?.replace(/^Unidade nova:\s*/i, "").replace(/\.$/, "") ?? "Nova Unidade";
  return {
    unitId,
    title: rawTitle.toUpperCase(),
    description: unit?.description ?? fallbackMessage ?? "Nova etapa liberada na sua trilha!",
    icon: style.icon,
    kidsGrad: style.kidsGrad,
    darkBorder: style.darkBorder,
    lightAccent: style.lightAccent,
  };
}

function extractShortLabel(phrase: string): string {
  const cleaned = phrase
    .replace(/^Três estrelas em\s+/i, "")
    .replace(/^Lição pronta:\s*/i, "")
    .replace(/[!.]$/g, "")
    .trim();
  if (cleaned.length <= 22) return cleaned || "Conquista";
  return `${cleaned.slice(0, 20).trim()}…`;
}

export type BuildPartySummaryInput = {
  events?: readonly RewardEvent[];
  /** Optional explicit sticker items (useful for tests or custom sessions). */
  stickers?: readonly PartyStickerItem[];
  /** Optional legacy text reward lines for backwards compatibility. */
  lines?: readonly string[];
  unitsCatalog?: readonly Unit[];
  streak: number;
  completedLessons?: number;
  threeStarLessons?: number;
};

/**
 * Pure view-model builder transforming real Learn session reward events into the
 * compact celebratory Party summary (stickers grid, unlocked units, stars, headline, metrics).
 */
export function buildPartySummary(input: BuildPartySummaryInput): PartySummaryModel {
  const unitsCatalog = input.unitsCatalog ?? [];
  const stickers: PartyStickerItem[] = [];
  const seenStickerIds = new Set<string>();
  const units: PartyUnitItem[] = [];
  const seenUnitIds = new Set<string>();

  let threeStarEvents = 0;
  let lessonCompleteEvents = 0;

  if (input.stickers) {
    for (const item of input.stickers) {
      if (seenStickerIds.has(item.id)) continue;
      seenStickerIds.add(item.id);
      stickers.push(item);
    }
  }

  for (const ev of input.events ?? []) {
    if (ev.kind === "three-stars") threeStarEvents += 1;
    if (ev.kind === "lesson-complete") lessonCompleteEvents += 1;

    if (ev.kind === "unit-unlocked" && ev.unitId && !seenUnitIds.has(ev.unitId)) {
      seenUnitIds.add(ev.unitId);
      units.push(unitItemFromId(ev.unitId, unitsCatalog, ev.message));
      continue;
    }

    if (ev.stickerId && !seenStickerIds.has(ev.stickerId)) {
      seenStickerIds.add(ev.stickerId);
      stickers.push(stickerItemFromId(ev.stickerId, ev.message));
    } else if (ev.kind === "three-stars" && ev.lessonId) {
      const id = `three-${ev.lessonId}`;
      if (!seenStickerIds.has(id)) {
        seenStickerIds.add(id);
        const palette = FALLBACK_PALETTES[stickers.length % FALLBACK_PALETTES.length];
        stickers.push({
          ...palette,
          id,
          shortLabel: extractShortLabel(ev.message),
          phrase: ev.message,
        });
      }
    }
  }

  // Fallback mapping when legacy `lines` are passed without structured `events`
  if ((input.events?.length ?? 0) === 0 && (input.lines?.length ?? 0) > 0) {
    for (let i = 0; i < input.lines!.length; i++) {
      const line = input.lines![i];
      if (!line) continue;
      if (/^Unidade nova:/i.test(line)) {
        const key = `legacy-unit-${i}`;
        if (!seenUnitIds.has(key)) {
          seenUnitIds.add(key);
          units.push(unitItemFromId(key, unitsCatalog, line));
        }
        continue;
      }
      const matchedSticker = STICKER_BY_LINE.get(line);
      if (matchedSticker) {
        if (matchedSticker.id === STICKERS.unitHats.id) {
          if (!seenUnitIds.has("c3")) {
            seenUnitIds.add("c3");
            units.push(unitItemFromId("c3", unitsCatalog, line));
          }
          continue;
        }
        if (matchedSticker.id === STICKERS.unitFills.id) {
          if (!seenUnitIds.has("c4")) {
            seenUnitIds.add("c4");
            units.push(unitItemFromId("c4", unitsCatalog, line));
          }
          continue;
        }
        if (!seenStickerIds.has(matchedSticker.id)) {
          seenStickerIds.add(matchedSticker.id);
          stickers.push(stickerItemFromId(matchedSticker.id, line));
        }
        continue;
      }
      const fallbackId = `line-${i}`;
      const palette = FALLBACK_PALETTES[i % FALLBACK_PALETTES.length];
      stickers.push({
        ...palette,
        id: fallbackId,
        shortLabel: extractShortLabel(line),
        phrase: line,
      });
    }
  }

  const completedLessons = Math.max(input.completedLessons ?? 0, lessonCompleteEvents);
  const threeStarLessons = Math.max(input.threeStarLessons ?? 0, threeStarEvents);
  const rawEventCount = input.events?.length ?? 0;
  const achievementCount = Math.max(rawEventCount, stickers.length + units.length);

  const safeStreak = Math.max(0, Math.round(input.streak));
  const streakLabel =
    safeStreak === 1 ? "1 DIA DE SEQUÊNCIA" : `${safeStreak} DIAS DE SEQUÊNCIA`;
  const streakMetric =
    safeStreak === 1 ? "1 dia seguido" : `${safeStreak} dias seguidos`;

  const headline =
    achievementCount === 0
      ? "🥁 TREINO RÁPIDO CONCLUÍDO!"
      : achievementCount === 1
        ? "✨ 1 CONQUISTA ALCANÇADA! ✨"
        : `✨ ${achievementCount} CONQUISTAS ALCANÇADAS! ✨`;

  const perfectSession =
    (completedLessons > 0 && threeStarLessons >= completedLessons) ||
    (threeStarLessons > 0 && achievementCount >= 3);

  const subtext =
    achievementCount === 0
      ? "Todo minuto na bateria conta! Volte amanhã para manter o ritmo."
      : perfectSession
        ? "Sessão Perfeita! • 3 Estrelas em tudo!"
        : completedLessons > 0
          ? `Ótima prática! • ${completedLessons} ${completedLessons === 1 ? "lição concluída" : "lições concluídas"} hoje!`
          : "Ótima prática! • Novas conquistas desbloqueadas hoje!";

  const stars: StarRating =
    achievementCount === 0 ? 2 : perfectSession || achievementCount >= 2 ? 3 : 2;

  const studioMetrics =
    achievementCount === 0
      ? ["Treino Rápido", "Ritmo aquecido", streakMetric]
      : [
          achievementCount === 1 ? "1 Conquista" : `${achievementCount} Conquistas`,
          perfectSession
            ? "3★ em todas"
            : completedLessons > 0
              ? `${completedLessons} ${completedLessons === 1 ? "lição" : "lições"}`
              : `${stickers.length} ${stickers.length === 1 ? "adesivo" : "adesivos"}`,
          streakMetric,
        ];

  const stickerGridLayout: PartySummaryModel["stickerGridLayout"] =
    stickers.length === 0 ? "empty" : stickers.length <= 3 ? "compact" : "full";

  return {
    achievementCount,
    headline,
    subtext,
    stars,
    streakLabel,
    studioMetrics,
    stickers,
    units,
    stickerGridLayout,
  };
}
