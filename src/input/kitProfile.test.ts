import { describe, expect, it } from "vitest";
import { KIT_PROFILES, detectKitProfile, enableExtraPiece, initialPieces } from "./kitProfile";

describe("device auto-detect", () => {
  it("maps Alesis Nitro names onto the Pro and XL profiles", () => {
    expect(detectKitProfile({ name: "Nitro Pro", manufacturer: "Alesis" })).toBe("alesis-nitro-pro");
    expect(detectKitProfile({ name: "Nitro Pro XL", manufacturer: "Alesis" })).toBe("alesis-nitro-pro-xl");
    expect(detectKitProfile({ name: "ALESIS Nitro XL", manufacturer: "" })).toBe("alesis-nitro-pro-xl");
    expect(detectKitProfile({ name: "Impact", manufacturer: "Alesis" })).toBe("generic");
    expect(detectKitProfile({ name: "Keystation 49", manufacturer: "M-Audio" })).toBe("generic");
    expect(detectKitProfile({ name: "Alesis Nitro Pro XL", manufacturer: "Alesis" })).toBe("alesis-nitro-pro-xl");
  });
});

describe("kit profiles", () => {
  it("includes tom_mid and all standard kit pads on both Alesis Nitro Pro and XL profiles by default", () => {
    const proPieces = initialPieces(KIT_PROFILES["alesis-nitro-pro"]);
    const xlPieces = initialPieces(KIT_PROFILES["alesis-nitro-pro-xl"]);
    expect(proPieces).toContain("tom_mid");
    expect(proPieces).toContain("crash");
    expect(proPieces).toContain("kick");
    expect(proPieces).toContain("ride");
    expect(xlPieces).toContain("tom_mid");
    expect(xlPieces).toContain("crash");
  });

  it("enables an extra pad the first time it is hit when a custom profile marks it as extra", () => {
    const customProfile = {
      ...KIT_PROFILES["alesis-nitro-pro-xl"],
      extra: ["tom_mid", "crash"] as const,
    };
    const base = initialPieces(customProfile);
    expect(base).not.toContain("tom_mid");
    const withTom = enableExtraPiece(base, customProfile, "tom_mid");
    expect(withTom).toContain("tom_mid");
    expect(withTom).not.toContain("crash");
    expect(enableExtraPiece(withTom ?? base, customProfile, "tom_mid")).toBeNull();
    expect(enableExtraPiece(base, customProfile, "snare")).toBeNull();
    const withCrash = enableExtraPiece(base, customProfile, "crash");
    expect(withCrash).toContain("crash");
  });
});
