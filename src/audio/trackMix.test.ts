import { describe, expect, it } from "vitest";
import { buildMixRows, mixForListenMode, showTrackList } from "./mixRows";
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

  it("keeps one row when a separated stem and the chart MIDI share an instrument", () => {
    const rows = buildMixRows({
      mode: "stems",
      separated: true,
      stemIds: ["drums", "bass", "other", "vocals"],
      parts: [
        { id: "chart-Baixo", label: "Baixo" },
        { id: "chart-Guitarra", label: "Guitarra" },
        { id: "midi-4", label: "Baixo 2" },
        { id: "chart-Teclado", label: "Teclado" },
      ],
      hasChart: true,
    });
    expect(rows.map((row) => `${row.label}:${row.kind}`)).toEqual([
      "Bateria:audio",
      "Voz:audio",
      "Baixo:audio",
      "Guitarra:audio",
      "Teclado:midi",
    ]);
    const mix = mixForListenMode({ muted: { "chart-Baixo": false }, solo: "chart-Baixo" }, rows, "stems");
    expect(mix.solo).toBeNull();
  });

  it("keeps the chart bass when that stem is not on the list", () => {
    const rows = buildMixRows({
      mode: "song",
      separated: false,
      stemIds: ["other"],
      parts: [{ id: "chart-Baixo", label: "Baixo" }],
      hasChart: true,
    });
    expect(rows.map((row) => `${row.label}:${row.kind}`)).toEqual(["Bateria:guide", "Música:audio", "Baixo:midi"]);
  });
});
