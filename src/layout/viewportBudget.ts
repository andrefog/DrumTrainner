import { getHighwayTrapezoid } from "../render/arcadePads";
import type { SheetDockPosition } from "../prefs/uiPrefs";
import type { VisualMode } from "../types/score";
import {
  HUD_SLOT_MAX_WIDTH,
  HUD_SLOT_MIN_WIDTH,
  computePerspectiveHudSlot,
  type PerspectiveHudPlacement,
} from "./perspectiveHudSlot";
import type { StagePane } from "./stagePane";

/**
 * Display Priority Budget thresholds (P0 -> P3).
 *
 * P0 (Untouchable Core): 3D Highway / 2D Lane Stage / Dedicated Full-Screen Sheet.
 * P1 (Essential Controls): Top bar & piece dock, compacted on low-height / narrow viewports.
 * P2 (Auxiliary Sheet beside 3D/2D): Enabled (with toggle button) only when 2 columns fit cleanly.
 * P3 (Stage Mascot): Analytically fitted into the free upper-left sky triangle beside the slanted
 *    3D highway trapezoid (`computePerspectiveHudSlot`) with zero overlap and zero compression of P0.
 */
export const AUX_SHEET_MIN_WIDTH = 640;
export const AUX_SHEET_MIN_HEIGHT = 240;
export const AUX_SHEET_MIN_HIGHWAY_WIDTH = 340;
export const AUX_SHEET_MIN_SHEET_WIDTH = 260;

export const COMPACT_HEADER_MAX_HEIGHT = 500;
export const COMPACT_HEADER_MAX_WIDTH = 640;

export const MASCOT_MIN_SIZE = HUD_SLOT_MIN_WIDTH;
export const MASCOT_MAX_SIZE = HUD_SLOT_MAX_WIDTH;
export const STAGE_GAP_PX = 12;

export type ViewportOrientation = "portrait" | "landscape";

export type ViewportBudgetInput = {
  /** Measured usable container width in CSS pixels. */
  width: number;
  /** Measured usable container height in CSS pixels. */
  height: number;
  /** Active visual mode ("rockband" 3D, "melodics" 2D, or dedicated "staff" sheet). */
  mode: VisualMode;
  /** User preference for showing the P2 auxiliary sheet when the budget allows it. */
  auxSheetWanted: boolean;
  /** Where the auxiliary sheet docks when open ("side" beside highway, or "bottom" below it). */
  sheetDock?: SheetDockPosition;
  /** Whether the P3 mascot is eligible in the current theme/mode/state (e.g. Infantil 3D, not count-in). */
  mascotEnabled: boolean;
  /** Active lane count for exact 3D trapezoid geometry (defaults to 6). */
  laneCount?: number;
};

export type ViewportLayoutBudget = {
  width: number;
  height: number;
  orientation: ViewportOrientation;
  /** P1: compact vertical header & chrome on low-height landscape phones or narrow screens. */
  compactHeader: boolean;
  /** P2: true when viewport budget supports a healthy 2-column split (Highway + Aux Sheet). */
  canShowAuxSheet: boolean;
  /** P2: whether to display the auxiliary sheet toggle button in the top bar. */
  showAuxSheetToggle: boolean;
  /** P2: true when the auxiliary sheet is actively rendered alongside the highway. */
  auxSheetVisible: boolean;
  /** Active CSS stage-split pane mode ("highway" | "both" | "sheet"). */
  visiblePane: StagePane;
  /** CSS grid-template-columns value for 2-column split when `visiblePane === "both"`. */
  splitColumns: string;
  /** P3: `"perspective-corner"` when the mascot fits in the slanted 3D sky triangle; `"edge-dock"` otherwise. */
  hudPlacement: PerspectiveHudPlacement;
  /** P3: true when the proportional mascot HUD fits cleanly without touching the 3D track. */
  mascotVisible: boolean;
  /** Allocated width/size (px) for the proportional mascot HUD (0 when degraded to `edge-dock`). */
  mascotSize: number;
};

/**
 * Pure Display Priority Budget solver for the Gameplay screen.
 * Guarantees P0 is never overlapped or crushed, hides P2 + its toggle when 2 columns don't fit,
 * and computes P3 strictly from the real slanted 3D trapezoid geometry.
 */
export function computeViewportLayoutBudget(input: ViewportBudgetInput): ViewportLayoutBudget {
  const width = Math.max(0, Math.round(input.width));
  const height = Math.max(0, Math.round(input.height));
  const laneCount = Math.max(1, input.laneCount ?? 6);
  const orientation: ViewportOrientation = height > width ? "portrait" : "landscape";
  const compactHeader =
    (height > 0 && height <= COMPACT_HEADER_MAX_HEIGHT) ||
    (width > 0 && width <= COMPACT_HEADER_MAX_WIDTH);

  // Dedicated 3rd mode ("staff") is P0 full-screen sheet music — always available on every screen.
  if (input.mode === "staff") {
    return {
      width,
      height,
      orientation,
      compactHeader,
      canShowAuxSheet: false,
      showAuxSheetToggle: false,
      auxSheetVisible: false,
      visiblePane: "sheet",
      splitColumns: "1fr",
      hudPlacement: "edge-dock",
      mascotVisible: false,
      mascotSize: 0,
    };
  }

  const sheetDock: SheetDockPosition = input.sheetDock ?? "side";

  // P2: Auxiliary Sheet beside Highway requires landscape + enough horizontal width for 2 clean columns.
  // When docked at the bottom (replacing the 3D piece dock), it only requires enough height to keep P0 healthy.
  const canShowSideSheet =
    orientation === "landscape" &&
    width >= AUX_SHEET_MIN_WIDTH &&
    height >= AUX_SHEET_MIN_HEIGHT &&
    width - STAGE_GAP_PX >= AUX_SHEET_MIN_HIGHWAY_WIDTH + AUX_SHEET_MIN_SHEET_WIDTH;
  const canShowBottomSheet = width >= 320 && height >= 360;
  const canShowAuxSheet = sheetDock === "bottom" ? canShowBottomSheet : canShowSideSheet;

  const showAuxSheetToggle = canShowAuxSheet;
  const auxSheetVisible = canShowAuxSheet && input.auxSheetWanted;
  const visiblePane: StagePane = auxSheetVisible ? "both" : "highway";

  const splitColumns =
    auxSheetVisible && sheetDock === "side"
      ? width < 960
        ? "minmax(340px, 1.35fr) minmax(260px, 1fr)"
        : "minmax(440px, 1.35fr) minmax(320px, 0.9fr)"
      : "1fr";

  // P3: Estimate highway stage dimensions and solve against the exact 3D trapezoid.
  let hudPlacement: PerspectiveHudPlacement = "edge-dock";
  let mascotVisible = false;
  let mascotSize = 0;

  if (input.mascotEnabled && input.mode === "rockband" && width > 0 && height > 0) {
    const estChromeH = compactHeader ? 104 : 156;
    const estStageH = Math.max(0, height - estChromeH);
    const estStageW =
      auxSheetVisible && sheetDock === "side"
        ? Math.max(
            width < 960 ? 340 : 440,
            Math.round((width - STAGE_GAP_PX) * (width < 960 ? 1.35 / 2.35 : 1.35 / 2.25)),
          )
        : width;

    const trapezoid = getHighwayTrapezoid(estStageW, estStageH, laneCount);
    const slot = computePerspectiveHudSlot({
      trapezoid,
      stageWidth: estStageW,
      stageHeight: estStageH,
    });
    hudPlacement = slot.placement;
    mascotVisible = slot.placement === "perspective-corner";
    mascotSize = slot.width;
  }

  return {
    width,
    height,
    orientation,
    compactHeader,
    canShowAuxSheet,
    showAuxSheetToggle,
    auxSheetVisible,
    visiblePane,
    splitColumns,
    hudPlacement,
    mascotVisible,
    mascotSize,
  };
}
