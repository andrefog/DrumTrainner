export type SeparateBackend = "webgpu" | "wasm";

export type SeparateSupport = {
  ok: boolean;
  /** Shown when separation cannot run. */
  blocked: string;
  /** Shown when it can run, including the single-thread warning. */
  note: string;
};

export function separationSupport(flags: {
  wasm: boolean;
  isolated: boolean;
  gpu: boolean;
}): SeparateSupport {
  if (!flags.wasm) {
    return {
      ok: false,
      blocked: "Este navegador não executa WebAssembly, então a separação não roda aqui.",
      note: "",
    };
  }
  if (!flags.isolated) {
    return {
      ok: true,
      blocked: "",
      note: "Sem COOP/COEP o modelo usa um só núcleo (WASM) e fica bem mais lento. No dev local os headers já vêm ligados.",
    };
  }
  if (flags.gpu) {
    return { ok: true, blocked: "", note: "WebGPU disponível. Se a GPU falhar, a separação continua em WASM." };
  }
  return { ok: true, blocked: "", note: "Sem WebGPU nesta máquina: a separação usa a CPU (WASM)." };
}
