import { describe, expect, it } from "vitest";
import { applyTempo, startTempo } from "./tempo";

describe("adaptive tempo", () => {
  it("starts at the slow BPM and raises by the step after two passes", () => {
    let state = startTempo({ bpmMin: 60, bpmTarget: 80 });
    expect(state.bpm).toBe(60);
    expect(state.step).toBe(4);

    const first = applyTempo(state, true);
    expect(first).toMatchObject({ move: "held" });
    expect(first.state.bpm).toBe(60);

    const second = applyTempo(first.state, true);
    expect(second.move).toBe("raised");
    expect(second.state.bpm).toBe(64);
    expect(second.message).toContain("64");
  });

  it("climbs to the target and does not go past it", () => {
    let state = startTempo({ bpmMin: 60, bpmTarget: 80 });
    let arrived = false;
    for (let i = 0; i < 20 && !arrived; i++) {
      const decision = applyTempo(state, true);
      state = decision.state;
      arrived = decision.move === "arrived";
    }
    expect(arrived).toBe(true);
    expect(state.bpm).toBe(80);
    const again = applyTempo(state, true);
    expect(again.move).toBe("arrived");
    expect(again.state.bpm).toBe(80);
  });

  it("lowers after repeated misses and stops at the floor", () => {
    let state = startTempo({ bpmMin: 60, bpmTarget: 80 });
    state = applyTempo(state, true).state;
    state = applyTempo(state, true).state;
    expect(state.bpm).toBe(64);

    const oneMiss = applyTempo(state, false);
    expect(oneMiss.move).toBe("held");
    expect(oneMiss.state.bpm).toBe(64);

    const lowered = applyTempo(oneMiss.state, false);
    expect(lowered.move).toBe("lowered");
    expect(lowered.state.bpm).toBe(60);
    expect(lowered.message).toContain("60");

    const still = applyTempo(lowered.state, false);
    expect(still.move).toBe("held");
    const floor = applyTempo(still.state, false);
    expect(floor.move).toBe("floor");
    expect(floor.state.bpm).toBe(60);
  });

  it("lets a pass cancel a miss streak", () => {
    let state = startTempo({ bpmMin: 60, bpmTarget: 80 });
    state = applyTempo(state, true).state;
    state = applyTempo(state, true).state;
    state = applyTempo(state, false).state;
    state = applyTempo(state, true).state;
    const miss = applyTempo(state, false);
    expect(miss.move).toBe("held");
    expect(miss.state.bpm).toBe(64);
  });
});
