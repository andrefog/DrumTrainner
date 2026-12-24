import { describe, expect, it, vi } from "vitest";
import {
  SEPARATION_CANCELLED_TOAST,
  SEPARATION_DONE_TOAST,
  SEPARATION_START_TOAST,
  executeOnDemandSeparation,
  separationErrorToast,
  type ToastTone,
} from "./separationToasts";

describe("on-demand separation flow & PT-BR toasts", () => {
  it("emits start info toast, applies separated stems, and emits completion success toast", async () => {
    const toasts: Array<{ text: string; tone: ToastTone }> = [];
    const applied: string[][] = [];

    const outcome = await executeOnDemandSeparation({
      isBusy: () => false,
      emitToast: (text, tone) => toasts.push({ text, tone }),
      startJob: async () => ({
        outcome: "done",
        result: ["drums", "vocals", "bass", "other"],
      }),
      applyResult: async (stems) => {
        applied.push(stems);
        return true;
      },
    });

    expect(outcome).toBe("done");
    expect(applied).toEqual([["drums", "vocals", "bass", "other"]]);
    expect(toasts).toEqual([
      { tone: "info", text: SEPARATION_START_TOAST },
      { tone: "success", text: SEPARATION_DONE_TOAST },
    ]);
  });

  it("prevents duplicate triggers while separation is already in progress", async () => {
    const toasts: Array<{ text: string; tone: ToastTone }> = [];
    const startJob = vi.fn(async () => ({ outcome: "done" as const, result: "ok" }));

    const outcome = await executeOnDemandSeparation({
      isBusy: () => true,
      emitToast: (text, tone) => toasts.push({ text, tone }),
      startJob,
      applyResult: async () => true,
    });

    expect(outcome).toBe("busy");
    expect(startJob).not.toHaveBeenCalled();
    expect(toasts).toEqual([]);
  });

  it("emits cancellation toast when separation is cancelled", async () => {
    const toasts: Array<{ text: string; tone: ToastTone }> = [];

    const outcome = await executeOnDemandSeparation({
      isBusy: () => false,
      emitToast: (text, tone) => toasts.push({ text, tone }),
      startJob: async () => ({ outcome: "cancelled" }),
      applyResult: async () => true,
    });

    expect(outcome).toBe("cancelled");
    expect(toasts).toEqual([
      { tone: "info", text: SEPARATION_START_TOAST },
      { tone: "info", text: SEPARATION_CANCELLED_TOAST },
    ]);
  });

  it("emits clear PT-BR error toast on failure while keeping app recoverable", async () => {
    const toasts: Array<{ text: string; tone: ToastTone }> = [];

    const outcome = await executeOnDemandSeparation({
      isBusy: () => false,
      emitToast: (text, tone) => toasts.push({ text, tone }),
      startJob: async () => {
        throw new Error("Sem memória disponível");
      },
      applyResult: async () => true,
    });

    expect(outcome).toBe("error");
    expect(toasts).toEqual([
      { tone: "info", text: SEPARATION_START_TOAST },
      { tone: "error", text: separationErrorToast("Sem memória disponível") },
    ]);
  });
});
