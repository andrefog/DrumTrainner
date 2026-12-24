export type DockEdge = "top" | "bottom" | "left" | "right";
export type NoteStyle = "instruments" | "shapes" | "notation";
export type SheetFormPref = "compact" | "expanded";
export type SheetDockPosition = "side" | "bottom";
export type BottomSheetFlow = "rolling" | "paged";
export type LaneLayoutMode = "song" | "kit";
export type PracticeStartMode = "count-in" | "first-hit";

export const DOCK_KEY = "drumtrainner.dockEdge";
export const NOTE_STYLE_KEY = "drumtrainner.noteStyle";
export const PRO_KEY = "drumtrainner.proMode";
export const SHEET_KEY = "drumtrainner.sheetForm";
export const SHEET_DOCK_KEY = "drumtrainner.sheetDock";
export const BOTTOM_SHEET_FLOW_KEY = "drumtrainner.bottomSheetFlow";
export const LANE_LAYOUT_KEY = "drumtrainner.laneLayout";
export const PRACTICE_START_MODE_KEY = "drumtrainner.practiceStartMode";

export type PrefsStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const EDGES: readonly DockEdge[] = ["top", "bottom", "left", "right"];
const STYLES: readonly NoteStyle[] = ["instruments", "shapes", "notation"];

export function parseDockEdge(raw: string | null): DockEdge {
  return EDGES.includes(raw as DockEdge) ? (raw as DockEdge) : "right";
}

export function parseNoteStyle(raw: string | null): NoteStyle {
  return STYLES.includes(raw as NoteStyle) ? (raw as NoteStyle) : "instruments";
}

export function parsePro(raw: string | null): boolean {
  return raw === "1";
}

export function parseSheetForm(raw: string | null): SheetFormPref {
  return raw === "expanded" ? "expanded" : "compact";
}

export function parseSheetDock(raw: string | null): SheetDockPosition {
  return raw === "bottom" ? "bottom" : "side";
}

export function parseBottomSheetFlow(raw: string | null): BottomSheetFlow {
  return raw === "paged" ? "paged" : "rolling";
}

export function parseLaneLayout(raw: string | null): LaneLayoutMode {
  return raw === "kit" ? "kit" : "song";
}

export function parsePracticeStartMode(raw: string | null): PracticeStartMode {
  return raw === "count-in" ? "count-in" : "first-hit";
}

export function readDockEdge(storage: PrefsStorage): DockEdge {
  return parseDockEdge(read(storage, DOCK_KEY));
}

export function writeDockEdge(storage: PrefsStorage, edge: DockEdge) {
  storage.setItem(DOCK_KEY, edge);
}

export function readNoteStyle(storage: PrefsStorage): NoteStyle {
  return parseNoteStyle(read(storage, NOTE_STYLE_KEY));
}

export function writeNoteStyle(storage: PrefsStorage, style: NoteStyle) {
  storage.setItem(NOTE_STYLE_KEY, style);
}

export function readPro(storage: PrefsStorage): boolean {
  return parsePro(read(storage, PRO_KEY));
}

export function writePro(storage: PrefsStorage, on: boolean) {
  storage.setItem(PRO_KEY, on ? "1" : "0");
}

export function readSheetForm(storage: PrefsStorage): SheetFormPref {
  return parseSheetForm(read(storage, SHEET_KEY));
}

export function writeSheetForm(storage: PrefsStorage, form: SheetFormPref) {
  storage.setItem(SHEET_KEY, form);
}

export function readSheetDock(storage: PrefsStorage): SheetDockPosition {
  return parseSheetDock(read(storage, SHEET_DOCK_KEY));
}

export function writeSheetDock(storage: PrefsStorage, dock: SheetDockPosition) {
  storage.setItem(SHEET_DOCK_KEY, dock);
}

export function readBottomSheetFlow(storage: PrefsStorage): BottomSheetFlow {
  return parseBottomSheetFlow(read(storage, BOTTOM_SHEET_FLOW_KEY));
}

export function writeBottomSheetFlow(storage: PrefsStorage, flow: BottomSheetFlow) {
  storage.setItem(BOTTOM_SHEET_FLOW_KEY, flow);
}

export function readLaneLayout(storage: PrefsStorage): LaneLayoutMode {
  return parseLaneLayout(read(storage, LANE_LAYOUT_KEY));
}

export function writeLaneLayout(storage: PrefsStorage, mode: LaneLayoutMode) {
  storage.setItem(LANE_LAYOUT_KEY, mode);
}

export function readPracticeStartMode(storage: PrefsStorage): PracticeStartMode {
  return parsePracticeStartMode(read(storage, PRACTICE_START_MODE_KEY));
}

export function writePracticeStartMode(storage: PrefsStorage, mode: PracticeStartMode) {
  storage.setItem(PRACTICE_START_MODE_KEY, mode);
}

/** Rock Band keeps corner readouts. Notation modes stack them on one side, off the dock. */
export function overlayAnchor(mode: "rockband" | "melodics" | "staff", dock: DockEdge): "spread" | "left" | "right" {
  if (mode === "rockband") return "spread";
  return dock === "left" ? "right" : "left";
}

export const browserPrefs: PrefsStorage = {
  getItem(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* private mode */
    }
  },
};

function read(storage: PrefsStorage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}
