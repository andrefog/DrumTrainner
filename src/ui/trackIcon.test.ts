import { describe, expect, it } from "vitest";
import { iconForMixRow } from "./trackIcon";

describe("mixer row icons", () => {
  it("matches the printed name, and keeps the waveform for the full mix only", () => {
    expect(iconForMixRow({ id: "other", label: "Guitarra", stem: "other" })).toBe("guitar");
    expect(iconForMixRow({ id: "song", label: "Música", stem: "other" })).toBe("other");
    expect(iconForMixRow({ id: "song", label: "Música", stem: null })).toBe("other");
    expect(iconForMixRow({ id: "vocals", label: "Voz", stem: "vocals" })).toBe("vocals");
    expect(iconForMixRow({ id: "bass", label: "Baixo", stem: "bass" })).toBe("bass");
    expect(iconForMixRow({ id: "drums", label: "Bateria", stem: "drums" })).toBe("drums");
    expect(iconForMixRow({ id: "drums", label: "Bateria", stem: null })).toBe("drums");
  });

  it("reads MIDI parts from the Portuguese label", () => {
    expect(iconForMixRow({ id: "chart-Teclado", label: "Teclado", stem: null })).toBe("keyboard");
    expect(iconForMixRow({ id: "chart-Guitarra", label: "Guitarra", stem: null })).toBe("guitar");
    expect(iconForMixRow({ id: "midi-4", label: "Baixo 2", stem: null })).toBe("bass");
    expect(iconForMixRow({ id: "midi-9", label: "Violino", stem: null })).toBe("violin");
    expect(iconForMixRow({ id: "midi-3", label: "Saxofone", stem: null })).toBe("saxophone");
  });
});
