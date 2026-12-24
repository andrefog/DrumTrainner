import { describe, expect, it } from "vitest";
import {
  bandChoices,
  bandMenuLabel,
  initialMixRoute,
  stemGains,
  withBand,
  withDrums,
  withDrumsPercent,
  withFullMix,
} from "./mixRouting";

describe("mix routing", () => {
  it("starts drumless with every band stem on and the full mix off", () => {
    const route = initialMixRoute();
    expect(route.fullMix).toBe(false);
    expect(route.band).toEqual({ vocals: true, other: true, bass: true });
    expect(route.drumsOn).toBe(false);
    expect(stemGains(route)).toEqual({ vocals: 1, other: 1, bass: 1, drums: 0 });
  });

  it("lets any band stem be muted on its own", () => {
    const route = withBand(initialMixRoute(), "other", false);
    const gains = stemGains(route);
    expect(gains.other).toBe(0);
    expect(gains.vocals).toBe(1);
    expect(gains.bass).toBe(1);
  });

  it("makes the drums audible at the remembered level when Bateria is checked", () => {
    const on = withDrums(initialMixRoute(), true);
    expect(on.drumsOn).toBe(true);
    expect(on.drumsVolume).toBeCloseTo(0.5);
    expect(stemGains(on).drums).toBeCloseTo(0.5);

    const quieter = withDrumsPercent(on, 30);
    const off = withDrums(quieter, false);
    expect(stemGains(off).drums).toBe(0);
    const again = withDrums(off, true);
    expect(again.drumsVolume).toBeCloseTo(0.3);
  });

  it("bypasses every stem while Mix completo is on and restores them when it is off", () => {
    const armed = withBand(withDrums(initialMixRoute(), true), "bass", false);
    const full = withFullMix(armed, false);
    const bypassed = withFullMix(full, true);
    expect(stemGains(bypassed)).toEqual({ vocals: 0, other: 0, bass: 0, drums: 0 });
    const back = withFullMix(bypassed, false);
    expect(stemGains(back).vocals).toBe(1);
    expect(stemGains(back).bass).toBe(0);
    expect(stemGains(back).drums).toBeCloseTo(0.5);
  });

  it("names the 4-stem band menu and the cached 2-stem fallback", () => {
    const four = bandChoices(true, ["vocals", "other", "bass", "drums"]);
    expect(four.map((item) => item.label)).toEqual(["Voz", "Guitarra / Outros", "Baixo"]);
    expect(bandMenuLabel(initialMixRoute(), four)).toBe("Faixas da banda (3/3)");
    const two = bandChoices(true, ["other", "drums"]);
    expect(two).toEqual([{ id: "other", label: "Banda (sem bateria)" }]);
    expect(bandChoices(false, ["other"])).toEqual([{ id: "other", label: "Áudio do chart" }]);
  });
});
