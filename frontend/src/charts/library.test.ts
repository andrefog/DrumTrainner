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
    charts = addLocalChart(charts, { identity: songIdentity("Limp Bizkit", "Break Stuff"), title: "Break Stuff", artist: "Limp Bizkit", label: "Break Stuff", song }, "2026-12-14T00:00:00.000Z", "c2");
    expect(matchingLocalCharts("bizkit", charts).map((chart) => chart.id)).toEqual(["c2"]);
    expect(matchingLocalCharts("break", charts).map((chart) => chart.id)).toEqual(["c2"]);

    charts = renameLocalChart(charts, "c1", "Minha virada");
    const renamed = charts.find((chart) => chart.id === "c1");
    expect(renamed?.label).toBe("Minha virada");
    expect(matchingLocalCharts("Sad But True", charts)).toHaveLength(1);
    expect(editedLabel(renamed!)).toBe("[editado] Minha virada");

    const again = chartsFromJson(chartsToJson(charts));
    expect(again[0].song.notes).toHaveLength(1);
    expect(removeLocalChart(again, "c1").map((chart) => chart.id)).toEqual(["c2"]);
  });
});
