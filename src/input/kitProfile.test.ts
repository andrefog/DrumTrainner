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
  it("starts the XL without the extra tom and crash", () => {
    const pieces = initialPieces(KIT_PROFILES["alesis-nitro-pro-xl"]);
    expect(pieces).not.toContain("tom_mid");
    expect(pieces).not.toContain("crash");
    expect(pieces).toContain("kick");
    expect(pieces).toContain("ride");
    expect(initialPieces(KIT_PROFILES["alesis-nitro-pro"])).toContain("crash");
    expect(initialPieces(KIT_PROFILES["alesis-nitro-pro"])).not.toContain("tom_mid");
  });

  it("enables an extra pad the first time it is hit", () => {
    const profile = KIT_PROFILES["alesis-nitro-pro-xl"];
    const base = initialPieces(profile);
    const withTom = enableExtraPiece(base, profile, "tom_mid");
    expect(withTom).toContain("tom_mid");
    expect(withTom).not.toContain("crash");
    expect(enableExtraPiece(withTom ?? base, profile, "tom_mid")).toBeNull();
    expect(enableExtraPiece(base, profile, "snare")).toBeNull();
    const withCrash = enableExtraPiece(base, profile, "crash");
    expect(withCrash).toContain("crash");
  });
});
