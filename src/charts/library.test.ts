import { describe, expect, it } from "vitest";
import { emptySong } from "../editor/document";
import {
  addLocalChart,
  chartsFromJson,
  chartsToJson,
  editedLabel,
  matchingLocalCharts,
  removeLocalChart,
  renameLocalChart,
  songIdentity,
} from "./library";

describe("local chart versions", () => {
  it("keeps an edited Sad But True findable beside the original title", () => {
    const song = emptySong({ title: "Sad But True", artist: "Metallica", bpm: 90, numerator: 4, denominator: 4 });
    song.notes = [{ tick: 0, lane: "snare", velocity: 120 }];
    const identity = songIdentity("Metallica", "Sad But True");
    let charts = addLocalChart([], { identity, title: song.title, artist: song.artist, label: song.title, song }, "2026-12-14T00:00:00.000Z", "c1");
    expect(editedLabel(charts[0])).toBe("[editado] Sad But True");
    expect(matchingLocalCharts("sad but true", charts).map((chart) => chart.id)).toEqual(["c1"]);
    expect(matchingLocalCharts("Enchor", charts)).toEqual([]);

    charts = renameLocalChart(charts, "c1", "Minha virada");
    expect(charts[0].label).toBe("Minha virada");
    expect(matchingLocalCharts("Sad But True", charts)).toHaveLength(1);
    expect(editedLabel(charts[0])).toBe("[editado] Minha virada");

    const again = chartsFromJson(chartsToJson(charts));
    expect(again[0].song.notes).toHaveLength(1);
    expect(removeLocalChart(again, "c1")).toEqual([]);
  });
});
