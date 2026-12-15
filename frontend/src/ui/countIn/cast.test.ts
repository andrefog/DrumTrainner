import { describe, expect, it } from "vitest";
import { CAST, defaultCountCharacter, resolveCountCharacter } from "./cast";

describe("count-in cast", () => {
  it("registers the spider as one entry and resolves the profile choice", () => {
    expect(CAST.map((member) => member.id)).toEqual(["hedgehog", "metalhead", "ghostSpider"]);
    expect(CAST.filter((member) => member.id === "ghostSpider")).toHaveLength(1);
    expect(defaultCountCharacter("kid")).toBe("ghostSpider");
    expect(defaultCountCharacter("adult")).toBe("auto");
    expect(resolveCountCharacter("auto", "infantil")).toBe("hedgehog");
    expect(resolveCountCharacter("auto", "claro")).toBe("metalhead");
    expect(resolveCountCharacter("auto", "escuro")).toBe("metalhead");
    expect(resolveCountCharacter("ghostSpider", "claro")).toBe("ghostSpider");
    expect(resolveCountCharacter("missing", "escuro")).toBe("metalhead");
  });
});
