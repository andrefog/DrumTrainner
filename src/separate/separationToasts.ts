export type ToastTone = "info" | "success" | "error";

export type SeparationToastEvent = {
  readonly id: number;
  readonly text: string;
  readonly tone: ToastTone;
};

export const SEPARATION_START_TOAST =
  "Iniciando separação de trilhas. O tempo pode variar bastante conforme o dispositivo em uso — mantenha o app aberto.";

export const SEPARATION_DONE_TOAST =
  "Separação concluída! Agora você já pode ativar e ajustar cada faixa separadamente no Mix.";

export const SEPARATION_CANCELLED_TOAST =
  "Separação cancelada. Você pode continuar tocando normalmente em Música ou MIDI.";

export const SEPARATION_WAKE_LOCK_TIP =
  "Tela mantida ligada — se precisar abrir outro app no tablet, use Tela Dividida.";

export function separationErrorToast(detail?: string): string {
  const clean = detail?.trim();
  if (clean) {
    return `Não foi possível separar as trilhas: ${clean} Você pode continuar tocando normalmente em Música ou MIDI.`;
  }
  return "Não foi possível separar as trilhas. Você pode continuar tocando normalmente em Música ou MIDI.";
}

export type OnDemandSeparationCallbacks<TResult> = {
  isBusy: () => boolean;
  startJob: () => Promise<{ outcome: "done"; result: TResult } | { outcome: "cancelled" } | { outcome: "error"; error?: string }>;
  applyResult: (result: TResult) => Promise<boolean>;
  emitToast: (text: string, tone: ToastTone) => void;
};

/**
 * Orchestrates user-triggered on-demand stem separation with duplicate-start guard
 * and consistent PT-BR toast notifications across start, completion, cancel, and error.
 */
export async function executeOnDemandSeparation<TResult>(
  cb: OnDemandSeparationCallbacks<TResult>,
): Promise<"busy" | "done" | "cancelled" | "error"> {
  if (cb.isBusy()) return "busy";
  cb.emitToast(SEPARATION_START_TOAST, "info");
  try {
    const job = await cb.startJob();
    if (job.outcome === "cancelled") {
      cb.emitToast(SEPARATION_CANCELLED_TOAST, "info");
      return "cancelled";
    }
    if (job.outcome === "error") {
      cb.emitToast(separationErrorToast(job.error), "error");
      return "error";
    }
    const applied = await cb.applyResult(job.result);
    if (!applied) {
      cb.emitToast(separationErrorToast(), "error");
      return "error";
    }
    cb.emitToast(SEPARATION_DONE_TOAST, "success");
    return "done";
  } catch (caught) {
    const detail = caught instanceof Error ? caught.message : undefined;
    cb.emitToast(separationErrorToast(detail), "error");
    return "error";
  }
}
