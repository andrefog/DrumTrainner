import { describe, expect, it } from "vitest";
import { KIT_PROFILES } from "../input/kitProfile";
import { piecesInScore, visibleLanes, type LaneLayoutMode } from "./laneLayout";

const groove = [
  { piece: "hihat_closed" },
  { piece: "kick" },
  { piece: "snare" },
  { piece: "hihat_closed" },
  { piece: "kick" },
];

const enabledAll = [
  "kick",
  "snare",
  "hihat_closed",
  "hihat_open",
  "tom_high",
  "tom_mid",
  "tom_floor",
  "ride",
  "crash",
] as const;

function lanes(mode: LaneLayoutMode, notes: readonly { piece: string }[], enabled: readonly string[], kit = KIT_PROFILES.generic.pieces) {
  return visibleLanes({
    mode,
    songPieces: piecesInScore(notes),
    kitPieces: kit,
    enabled: enabled as never,
  });
}

describe("lane set", () => {
  it("shows only the pieces a groove uses, in a fixed order", () => {
    expect(lanes("song", groove, enabledAll)).toEqual(["kick", "snare", "hihat_closed"]);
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
    expect(lanes("song", notes, enabledAll)).toEqual([
      "hihat_closed",
      "hihat_open",
      "tom_high",
      "tom_mid",
      "tom_floor",
      "ride",
      "crash",
    ]);
  });

  it("hides pieces the beginner filter turned off", () => {
    expect(lanes("song", groove, ["kick", "snare"])).toEqual(["kick", "snare"]);
    expect(lanes("song", [{ piece: "crash" }, { piece: "kick" }], ["kick"])).toEqual(["kick"]);
  });

  it("keeps the whole kit in kit mode, including pads the song never uses", () => {
    const kit = KIT_PROFILES["alesis-nitro-pro-xl"].pieces;
    expect(lanes("kit", groove, ["kick"], kit)).toEqual([
      "kick",
      "snare",
      "hihat_closed",
      "hihat_open",
      "tom_high",
      "tom_mid",
      "tom_floor",
      "ride",
      "crash",
    ]);
  });

  it("drops the extra tom from the Nitro Pro kit", () => {
    expect(lanes("kit", groove, enabledAll, KIT_PROFILES["alesis-nitro-pro"].pieces)).not.toContain("tom_mid");
  });

  it("returns no lanes for an empty chart in song mode", () => {
    expect(lanes("song", [], enabledAll)).toEqual([]);
  });
});
