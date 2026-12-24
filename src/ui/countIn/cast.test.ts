import { describe, expect, it } from "vitest";
import { PLAY_MASCOTS } from "../mascot/mood";
import { CAST, castById } from "./cast";

describe("count-in cast", () => {
  it("mirrors every play mascot so the count-in always matches the active mascot", () => {
    expect(CAST.map((member) => member.id)).toEqual([...PLAY_MASCOTS]);
    for (const id of PLAY_MASCOTS) {
      const member = castById(id);
      expect(member?.label).toBeTruthy();
      expect(member?.aria).toContain("baquetas");
      expect(typeof member?.loadSheet).toBe("function");
    }
  });
});
