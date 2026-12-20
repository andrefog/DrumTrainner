import { describe, expect, it } from "vitest";
import { CAST, defaultCountCharacter, pickCountCharacter, resolveCountCharacter } from "./cast";

describe("count-in cast", () => {
  it("registers the spider as one entry and resolves the profile choice", () => {
    expect(CAST.map((member) => member.id)).toEqual(["hedgehog", "metalhead", "ghostSpider", "liz"]);
    expect(CAST.filter((member) => member.id === "ghostSpider")).toHaveLength(1);
    expect(defaultCountCharacter("kid")).toBe("ghostSpider");
    expect(defaultCountCharacter("adult")).toBe("auto");
    expect(resolveCountCharacter("auto", "kids-sky")).toBe("hedgehog");
    expect(resolveCountCharacter("auto", "kids-pink-pop")).toBe("hedgehog");
    expect(resolveCountCharacter("auto", "studio-light")).toBe("metalhead");
    expect(resolveCountCharacter("auto", "studio-dark")).toBe("metalhead");
    expect(resolveCountCharacter("ghostSpider", "studio-light")).toBe("ghostSpider");
    expect(resolveCountCharacter("missing", "studio-dark")).toBe("metalhead");
    expect(resolveCountCharacter("liz", "studio-light")).toBe("liz");
    expect(pickCountCharacter(() => 0)).toBe("hedgehog");
    expect(pickCountCharacter(() => 0.99)).toBe("liz");
  });
});
