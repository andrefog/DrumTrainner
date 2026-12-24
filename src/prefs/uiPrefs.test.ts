import { describe, expect, it } from "vitest";
import {
  DOCK_KEY,
  NOTE_STYLE_KEY,
  PRO_KEY,
  SHEET_KEY,
  overlayAnchor,
  parseDockEdge,
  parseNoteStyle,
  parsePro,
  parseSheetForm,
  readDockEdge,
  readNoteStyle,
  writeDockEdge,
  writeNoteStyle,
  writePro,
  writeSheetForm,
  readPro,
  readSheetForm,
  readLaneLayout,
  writeLaneLayout,
  LANE_LAYOUT_KEY,
  parseLaneLayout,
  type PrefsStorage,
} from "./uiPrefs";

function memory(): PrefsStorage & { dump: Map<string, string> } {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key) => dump.get(key) ?? null,
    setItem: (key, value) => {
      dump.set(key, value);
    },
  };
}

describe("drawer dock", () => {
  it("defaults to the right edge", () => {
    expect(parseDockEdge(null)).toBe("right");
    expect(parseDockEdge("nope")).toBe("right");
    expect(readDockEdge(memory())).toBe("right");
  });

  it("round-trips a saved edge", () => {
    const storage = memory();
    writeDockEdge(storage, "bottom");
    expect(storage.dump.get(DOCK_KEY)).toBe("bottom");
    expect(readDockEdge(storage)).toBe("bottom");
    for (const edge of ["top", "left", "right"] as const) {
      writeDockEdge(storage, edge);
      expect(readDockEdge(storage)).toBe(edge);
    }
  });
});

describe("note style", () => {
  it("defaults to instrument icons", () => {
    expect(parseNoteStyle(null)).toBe("instruments");
    expect(parseNoteStyle("dots")).toBe("instruments");
  });

  it("persists the three styles", () => {
    const storage = memory();
    expect(readNoteStyle(storage)).toBe("instruments");
    writeNoteStyle(storage, "shapes");
    expect(storage.dump.get(NOTE_STYLE_KEY)).toBe("shapes");
    expect(readNoteStyle(storage)).toBe("shapes");
    writeNoteStyle(storage, "notation");
    expect(readNoteStyle(storage)).toBe("notation");
  });
});

describe("pro density and sheet form", () => {
  it("keeps pro mode off until it is saved", () => {
    const storage = memory();
    expect(parsePro(null)).toBe(false);
    expect(parsePro("yes")).toBe(false);
    expect(readPro(storage)).toBe(false);
    writePro(storage, true);
    expect(storage.dump.get(PRO_KEY)).toBe("1");
    expect(readPro(storage)).toBe(true);
    writePro(storage, false);
    expect(readPro(storage)).toBe(false);
  });

  it("defaults the sheet to the compact form", () => {
    const storage = memory();
    expect(parseSheetForm(null)).toBe("compact");
    expect(readSheetForm(storage)).toBe("compact");
    writeSheetForm(storage, "expanded");
    expect(storage.dump.get(SHEET_KEY)).toBe("expanded");
    expect(readSheetForm(storage)).toBe("expanded");
  });
});

describe("lane layout", () => {
  it("defaults to the lanes the song uses", () => {
    expect(parseLaneLayout(null)).toBe("song");
    expect(parseLaneLayout("full")).toBe("song");
    expect(readLaneLayout(memory())).toBe("song");
  });

  it("persists the kit layout", () => {
    const storage = memory();
    writeLaneLayout(storage, "kit");
    expect(storage.dump.get(LANE_LAYOUT_KEY)).toBe("kit");
    expect(readLaneLayout(storage)).toBe("kit");
  });
});

describe("overlay anchor", () => {
  it("spreads readouts on the highway and stacks them beside notation", () => {
    expect(overlayAnchor("rockband", "right")).toBe("spread");
    expect(overlayAnchor("melodics", "right")).toBe("left");
    expect(overlayAnchor("staff", "top")).toBe("left");
    expect(overlayAnchor("staff", "left")).toBe("right");
  });
});
