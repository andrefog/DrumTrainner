import { describe, expect, it } from "vitest";
import { cyclePane, defaultPane, fitsSideBySide, stageAxis } from "./stagePane";

describe("stage split", () => {
  it("shows the sheet beside the highway on a wide landscape screen", () => {
    expect(fitsSideBySide(1920, 1080)).toBe(true);
    expect(defaultPane(1920, 1080)).toBe("both");
    expect(defaultPane(1280, 800)).toBe("both");
    expect(stageAxis(1280, 800)).toBe("row");
  });

  it("asks for a toggle on a narrow or portrait screen", () => {
    expect(fitsSideBySide(800, 1280)).toBe(false);
    expect(defaultPane(800, 1280)).toBe("highway");
    expect(stageAxis(800, 1280)).toBe("column");
    expect(cyclePane("highway")).toBe("both");
    expect(cyclePane("both")).toBe("sheet");
  });
});
