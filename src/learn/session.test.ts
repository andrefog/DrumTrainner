import { describe, expect, it } from "vitest";
import { clampSessionMinutes, projectSession, SessionTimer, sessionLimitSec } from "./session";

describe("session timer", () => {
  it("suggests a session inside 5 to 10 minutes", () => {
    expect(clampSessionMinutes(4)).toBe(5);
    expect(clampSessionMinutes(8)).toBe(8);
    expect(clampSessionMinutes(7.5)).toBe(7.5);
    expect(clampSessionMinutes(12)).toBe(10);
    expect(clampSessionMinutes(Number.NaN)).toBe(8);
    expect(sessionLimitSec(8)).toBe(480);
    expect(sessionLimitSec(5)).toBe(300);
    expect(sessionLimitSec(10)).toBe(600);
  });

  it("signals a gentle wrap-up and then the end", () => {
    const idle = projectSession(null, 0, 480);
    expect(idle.phase).toBe("idle");
    expect(idle.message).toContain("8 minutos");

    const running = projectSession(0, 434_000, 480);
    expect(running.phase).toBe("running");
    expect(running.message).toBeNull();

    const wrap = projectSession(0, 435_000, 480, 45);
    expect(wrap.phase).toBe("wrap-up");
    expect(wrap.message).toContain("descansinho");

    const done = projectSession(0, 480_000, 480, 45);
    expect(done.phase).toBe("done");
    expect(done.remainingSec).toBe(0);
    expect(done.message).toContain("descansar");
    expect(projectSession(0, 500_000, 480).phase).toBe("done");
  });

  it("reads the clock that was injected", () => {
    let now = 1_000;
    const timer = new SessionTimer(() => now, 300, 45);
    expect(timer.snapshot().phase).toBe("idle");
    timer.start();
    now = 1_000 + 200_000;
    expect(timer.snapshot().phase).toBe("running");
    now = 1_000 + 300_000;
    expect(timer.snapshot().phase).toBe("done");
    timer.reset();
    expect(timer.snapshot().phase).toBe("idle");
  });
});
