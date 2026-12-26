import { describe, expect, it } from "vitest";
import { KIT_PROFILES } from "../input/kitProfile";
import { foldOpenHihat, piecesInScore, visibleLanes, type LaneLayoutMode } from "./laneLayout";

const groove = [
  { piece: "hihat_closed" },
  { piece: "kick" },
  { piece: "snare" },
  { piece: "hihat_closed" },
  { piece: "kick" },
];

function lanes(mode: LaneLayoutMode, notes: readonly { piece: string }[], kit = KIT_PROFILES.generic.pieces) {
  return visibleLanes({
    mode,
    songPieces: piecesInScore(notes),
    kitPieces: kit,
  });
}

describe("lane set", () => {
  it("shows only the pieces a groove uses, in a fixed order", () => {
    expect(lanes("song", groove)).toEqual(["kick", "snare", "hihat_closed"]);
  });

  it("ignores duplicate hits and unknown piece ids", () => {
    expect(piecesInScore([{ piece: "snare" }, { piece: "snare" }, { piece: "cowbell" }, { piece: "crash" }])).toEqual([
      "snare",
      "crash",
    ]);
  });

  it("orders hi-hat, then toms from high to low, then cymbals", () => {
    const notes = [
      { piece: "crash" },
      { piece: "tom_floor" },
      { piece: "ride" },
      { piece: "tom_high" },
      { piece: "hihat_open" },
      { piece: "tom_mid" },
      { piece: "hihat_closed" },
    ];
    expect(lanes("song", notes)).toEqual([
      "hihat_closed",
      "hihat_open",
      "tom_high",
      "tom_mid",
      "tom_floor",
      "ride",
      "crash",
    ]);
  });

  it("keeps a chart piece on its lane when that piece is turned off", () => {
    expect(lanes("song", groove)).toEqual(["kick", "snare", "hihat_closed"]);
    expect(lanes("song", [{ piece: "crash" }, { piece: "kick" }])).toEqual(["kick", "crash"]);
  });

  it("keeps the whole kit in kit mode, including pads the song never uses", () => {
    const kit = KIT_PROFILES["alesis-nitro-pro-xl"].pieces;
    expect(lanes("kit", groove, kit)).toEqual([
      "kick",
      "snare",
      "hihat_closed",
      "hihat_open",
      "hihat_pedal",
      "tom_high",
      "tom_mid",
      "tom_floor",
      "ride",
      "crash",
    ]);
  });

  it("keeps tom_mid on the Nitro Pro kit in kit mode", () => {
    expect(lanes("kit", groove, KIT_PROFILES["alesis-nitro-pro"].pieces)).toContain("tom_mid");
  });

  it("folds an open hi-hat lane into the closed hi-hat lane", () => {
    expect(foldOpenHihat(["kick", "hihat_closed", "hihat_open", "crash"])).toEqual(["kick", "hihat_closed", "crash"]);
    expect(foldOpenHihat(["hihat_open", "snare"])).toEqual(["hihat_closed", "snare"]);
    expect(foldOpenHihat(["hihat_pedal", "hihat_closed"])).toEqual(["hihat_closed"]);
  });

  it("returns no lanes for an empty chart in song mode", () => {
    expect(lanes("song", [])).toEqual([]);
  });
});
