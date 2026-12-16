import { describe, expect, it } from "vitest";
import { buildMixRows, showTrackList } from "./mixRows";
import { isAudible, toggleMute, toggleSolo, type TrackMix } from "./trackMix";

const open: TrackMix = { muted: { drums: false, bass: false, guitar: false }, solo: null };

describe("track mute and solo", () => {
  it("keeps a single solo and moves it when another track is soloed", () => {
    const bass = toggleSolo(open, "bass");
    expect(bass.solo).toBe("bass");
    expect(isAudible(bass, "bass")).toBe(true);
    expect(isAudible(bass, "guitar")).toBe(false);
    expect(isAudible(bass, "drums")).toBe(false);

    const guitar = toggleSolo(bass, "guitar");
    expect(guitar.solo).toBe("guitar");
    expect(isAudible(guitar, "guitar")).toBe(true);
    expect(isAudible(guitar, "bass")).toBe(false);

    expect(toggleSolo(guitar, "guitar").solo).toBeNull();
  });

  it("mutes a track and clears solo when that track was the solo", () => {
    const solo = toggleSolo(open, "bass");
    const muted = toggleMute(solo, "bass");
    expect(muted.muted.bass).toBe(true);
    expect(muted.solo).toBeNull();
    expect(isAudible(muted, "bass")).toBe(false);
    expect(isAudible(muted, "guitar")).toBe(true);

    const again = toggleMute(muted, "bass");
    expect(again.muted.bass).toBe(false);
    expect(isAudible(again, "bass")).toBe(true);
  });

  it("hides the headphones when the only row is the drum guide", () => {
    const drumsOnly = buildMixRows({ mode: "none", separated: false, stemIds: [], parts: [], hasChart: true });
    expect(drumsOnly.map((row) => row.label)).toEqual(["Bateria"]);
    expect(showTrackList(drumsOnly)).toBe(false);

    const withGuitar = buildMixRows({
      mode: "none",
      separated: false,
      stemIds: [],
      parts: [{ id: "midi-1", label: "Guitarra" }],
      hasChart: true,
    });
    expect(showTrackList(withGuitar)).toBe(true);
    expect(withGuitar.map((row) => row.id)).toEqual(["drums", "midi-1"]);
  });
});
