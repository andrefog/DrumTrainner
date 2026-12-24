import type { KitProfileId } from "../input/kitProfile";
import type { LaneId } from "../song/types";
import type { PieceId } from "../types/score";

/** One sticker color per piece. None of these match. */
export const DEFAULT_COLORS: Record<PieceId, string> = {
  kick: "#f97316",
  snare: "#ef4444",
  hihat_closed: "#eab308",
  hihat_open: "#ec4899",
  hihat_pedal: "#06b6d4",
  tom_high: "#a855f7",
  tom_mid: "#3b82f6",
  tom_floor: "#14b8a6",
  ride: "#6366f1",
  crash: "#22c55e",
};

/** Clear sticker colors the drummer can tap. Includes every default. */
export const STICKER_PALETTE: readonly string[] = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#84cc16",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
  "#f43f5e",
];

const LANE_PIECE: Record<LaneId, PieceId> = {
  kick: "kick",
  snare: "snare",
  hihat: "hihat_closed",
  tom_a: "tom_high",
  tom_m: "tom_mid",
  surdo: "tom_floor",
  crash: "crash",
  ride: "ride",
};

/** Editor rows follow the piece sticker. An open hi-hat uses its own color. */
export function colorForLane(colors: PieceColors, lane: LaneId, open = false): string {
  if (lane === "hihat" && open) return colors.hihat_open;
  return colors[LANE_PIECE[lane]];
}

export type PieceColors = Record<PieceId, string>;
export type ColorOverrides = Partial<Record<PieceId, string>>;

export const COLOR_STORAGE_KEY = "drumtrainner.pieceColors.v1";

export type ColorStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

type StoredBook = Partial<Record<KitProfileId, ColorOverrides>>;

/** #RGB or #RRGGBB, returned as lowercase #rrggbb. */
export function normalizeHex(raw: string): string | null {
  const text = raw.trim().toLowerCase();
  const short = /^#([0-9a-f]{3})$/.exec(text);
  if (short) {
    const [r, g, b] = short[1].split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return /^#[0-9a-f]{6}$/.test(text) ? text : null;
}

export function resolveColors(
  overrides: ColorOverrides | null | undefined,
  base?: Partial<Record<PieceId, string>>,
): PieceColors {
  const colors = { ...DEFAULT_COLORS };
  if (base) {
    for (const id of Object.keys(DEFAULT_COLORS) as PieceId[]) {
      const hex = base[id];
      if (typeof hex !== "string") continue;
      const normal = normalizeHex(hex);
      if (normal) colors[id] = normal;
    }
  }
  if (!overrides) return colors;
  for (const id of Object.keys(DEFAULT_COLORS) as PieceId[]) {
    const hex = overrides[id];
    if (typeof hex !== "string") continue;
    const normal = normalizeHex(hex);
    if (normal) colors[id] = normal;
  }
  return colors;
}

export function readOverrides(storage: ColorStorage, profile: KitProfileId): ColorOverrides {
  const book = readBook(storage);
  return { ...(book[profile] ?? {}) };
}

export function writeColor(storage: ColorStorage, profile: KitProfileId, piece: PieceId, raw: string): ColorOverrides {
  const hex = normalizeHex(raw);
  const book = readBook(storage);
  const current = { ...(book[profile] ?? {}) };
  if (!hex || hex === DEFAULT_COLORS[piece]) delete current[piece];
  else current[piece] = hex;
  book[profile] = current;
  writeBook(storage, book);
  return current;
}

export function resetColors(storage: ColorStorage, profile: KitProfileId): ColorOverrides {
  const book = readBook(storage);
  delete book[profile];
  writeBook(storage, book);
  return {};
}

/** Groups of active pieces that wear the same sticker. */
export function duplicateColors(colors: PieceColors, active: readonly PieceId[]): PieceId[][] {
  const groups = new Map<string, PieceId[]>();
  for (const id of active) {
    const hex = normalizeHex(colors[id]) ?? colors[id];
    const list = groups.get(hex);
    if (list) list.push(id);
    else groups.set(hex, [id]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

function readBook(storage: ColorStorage): StoredBook {
  let raw: string | null = null;
  try {
    raw = storage.getItem(COLOR_STORAGE_KEY);
  } catch {
    return {};
  }
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as StoredBook;
  } catch {
    return {};
  }
}

function writeBook(storage: ColorStorage, book: StoredBook) {
  try {
    storage.setItem(COLOR_STORAGE_KEY, JSON.stringify(book));
  } catch {
    /* private mode */
  }
}
