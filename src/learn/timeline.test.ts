import { describe, expect, it } from "vitest";
import { playRound, reduceRound, roundScript } from "./timeline";

describe("lesson timeline", () => {
  it("restarts with a count-in between the call and the response", () => {
    expect(roundScript("classic")).toEqual(["count-in-call", "call", "count-in-turn", "turn", "result"]);
    expect(playRound("classic")).toEqual(["count-in-call", "call", "count-in-turn", "turn", "result"]);
    expect(playRound("simple")).toEqual(playRound("classic"));
  });

  it("still stops between the passes when the count-in is off, without skipping ahead", () => {
    expect(playRound("off")).toEqual(["call", "turn", "result"]);
    const calling = reduceRound("ready", { type: "start" }, "off");
    expect(calling).toBe("call");
    expect(reduceRound(calling, { type: "downbeat" }, "off")).toBe("call");
    expect(reduceRound(calling, { type: "phrase-end" }, "off")).toBe("turn");
  });

  it("refuses to jump from the call straight into another pile of notes", () => {
    const listening = reduceRound("ready", { type: "start" }, "classic");
    expect(reduceRound(listening, { type: "phrase-end" }, "classic")).toBe("count-in-call");
    const calling = reduceRound(listening, { type: "downbeat" }, "classic");
    expect(reduceRound(calling, { type: "again" }, "classic")).toBe("call");
    expect(reduceRound(calling, { type: "start" }, "classic")).toBe("call");
    const again = reduceRound("result", { type: "again" }, "classic");
    expect(again).toBe("count-in-call");
    expect(reduceRound(again, { type: "stop" }, "classic")).toBe("ready");
    expect(reduceRound("ready", { type: "stop" }, "classic")).toBe("ready");
  });
});
