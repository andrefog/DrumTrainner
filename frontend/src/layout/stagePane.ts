export const SIDE_BY_SIDE_MIN_WIDTH = 1100;

export type StagePane = "both" | "sheet" | "highway";
export type StageAxis = "row" | "column";

export function fitsSideBySide(width: number, height: number): boolean {
  return width >= SIDE_BY_SIDE_MIN_WIDTH && width >= height;
}

export function defaultPane(width: number, height: number): StagePane {
  return fitsSideBySide(width, height) ? "both" : "highway";
}

export function stageAxis(width: number, height: number): StageAxis {
  return height > width ? "column" : "row";
}

export function cyclePane(pane: StagePane): StagePane {
  if (pane === "both") return "sheet";
  if (pane === "sheet") return "highway";
  return "both";
}

export function paneLabel(pane: StagePane): string {
  if (pane === "both") return "Partitura e pista";
  if (pane === "sheet") return "Só partitura";
  return "Só pista";
}
