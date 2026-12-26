import type { MidiDevice } from "../../input/InputHub";
import type { MidiStatus } from "../../input/midiMap";

export function midiStatusSummary(
  status: MidiStatus,
  devices: readonly MidiDevice[],
  selectedId: string,
): {
  connected: boolean;
  deviceName: string;
  label: string;
} {
  const selected = devices.find((d) => d.id === selectedId) ?? devices[0] ?? null;
  if (status === "connected" && selected) {
    return {
      connected: true,
      deviceName: selected.name,
      label: "USB-MIDI Conectado",
    };
  }
  if (status === "available" && devices.length > 0) {
    return {
      connected: false,
      deviceName: devices[0].name,
      label: "MIDI detectado (selecione abaixo)",
    };
  }
  if (status === "unsupported") {
    return {
      connected: false,
      deviceName: "Teclado / Toque",
      label: "Web MIDI indisponível",
    };
  }
  if (status === "denied") {
    return {
      connected: false,
      deviceName: "Teclado / Toque",
      label: "Permissão MIDI negada",
    };
  }
  if (status === "error") {
    return {
      connected: false,
      deviceName: "Teclado / Toque",
      label: "Erro ao conectar MIDI",
    };
  }
  return {
    connected: false,
    deviceName: "Modo Teclado / Toque",
    label: "Nenhuma bateria USB-MIDI",
  };
}
