import { describe, expect, it } from "vitest";
import { createLearnKit } from "./kit";
import { progressProfile } from "./profile";
import { seedStarterPlayers } from "./progress";
import { MemoryStorage } from "./storage";

describe("active profile provider", () => {
  it("reads the learner the progress store already has selected", () => {
    const kit = createLearnKit({ storage: new MemoryStorage(), id: () => "liz-id" });
    seedStarterPlayers(kit.progress, ["Liz"]);
    const profile = progressProfile(kit.progress);
    expect(profile.activeId()).toBe("liz-id");
    expect(profile.activeName()).toBe("Liz");
  });

  it("stays empty until a learner exists", () => {
    const kit = createLearnKit({ storage: new MemoryStorage() });
    const profile = progressProfile(kit.progress);
    expect(profile.activeId()).toBeNull();
    expect(profile.activeName()).toBeNull();
  });
});
