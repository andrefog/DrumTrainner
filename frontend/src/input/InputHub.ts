import type { HitJudge } from "../judge/HitJudge";
import type { AudioClock } from "../audio/AudioClock";
import { DEBOUNCE_MS, KEY_TO_PIECE, MIDI_TO_PIECE, PIECES } from "../pieces/mapping";
import type { PieceId } from "../types/score";

export type MidiDevice = { id: string; name: string };

export type InputListeners = {
  onMidiMonitor?: (text: string) => void;
  onDevices?: (devices: MidiDevice[], selectedId: string) => void;
};

export class InputHub {
  midiAccess: MIDIAccess | null = null;
  activeInput: MIDIInput | null = null;
  selectedId = "";
  listeners: InputListeners = {};
  private _lastPieceAt: Record<string, number> = {};
  private _keyBound = false;
  private clock: AudioClock;
  private judge: HitJudge;

  constructor(clock: AudioClock, judge: HitJudge) {
    this.clock = clock;
    this.judge = judge;
  }

  async init() {
    this._bindKeyboard();
    if (!navigator.requestMIDIAccess) {
      this.listeners.onMidiMonitor?.("Web MIDI indisponível neste navegador");
      this.listeners.onDevices?.([], "");
      return;
    }
    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      this._populateDevices();
      this.midiAccess.onstatechange = () => this._populateDevices();
    } catch (err) {
      this.listeners.onMidiMonitor?.("MIDI indisponível (permissão negada ou sem suporte). Teclado segue ativo.");
      this.listeners.onDevices?.([], "");
      console.warn(err);
    }
  }

  private _populateDevices() {
    const devices: MidiDevice[] = [];
    const access = this.midiAccess;
    if (access) {
      for (const input of access.inputs.values()) {
        devices.push({ id: input.id, name: input.name || input.id });
      }
    }
    let selected = this.selectedId;
    if (selected && !devices.some((d) => d.id === selected)) selected = "";
    if (!selected && devices.length) {
      selected = devices[0].id;
      this.selectDevice(selected);
    }
    this.listeners.onDevices?.(devices, selected);
  }

  selectDevice(id: string) {
    if (this.activeInput) {
      this.activeInput.onmidimessage = null;
      this.activeInput = null;
    }
    this.selectedId = id;
    if (!id || !this.midiAccess) return;
    const input = this.midiAccess.inputs.get(id);
    if (!input) return;
    this.activeInput = input;
    input.onmidimessage = (e) => this._onMidi(e);
    this.listeners.onMidiMonitor?.(`Conectado: ${input.name}`);
  }

  private _onMidi(event: MIDIMessageEvent) {
    const data = event.data;
    if (!data || data.length < 3) return;
    const status = data[0];
    const note = data[1];
    const velocity = data[2];
    const cmd = status & 0xf0;
    if (cmd === 0x80 || (cmd === 0x90 && velocity === 0)) return;
    if (cmd !== 0x90) return;
    const piece = MIDI_TO_PIECE[note];
    const label = piece ? PIECES[piece].label : "";
    this.listeners.onMidiMonitor?.(
      `Nota ${note} · vel ${velocity}${piece ? " · " + label : ""}`,
    );
    if (!piece) return;
    this.emit(piece, velocity);
  }

  private _bindKeyboard() {
    if (this._keyBound) return;
    this._keyBound = true;
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        this.emit("kick", 110);
        return;
      }
      const piece = KEY_TO_PIECE[e.key.toLowerCase()];
      if (piece) {
        e.preventDefault();
        this.emit(piece, 110);
      }
    });
  }

  emit(pieceId: PieceId, velocity: number) {
    const nowSec = this.clock.ctx ? this.clock.ctx.currentTime : performance.now() / 1000;
    const last = this._lastPieceAt[pieceId] ?? -Infinity;
    if ((nowSec - last) * 1000 < DEBOUNCE_MS) return;
    this._lastPieceAt[pieceId] = nowSec;
    this.judge.registerInput(pieceId, velocity);
  }
}
