import type { AudioClock } from "../audio/AudioClock";
import type { HitJudge } from "../judge/HitJudge";
import { PIECES } from "../pieces/mapping";
import { DEFAULT_DEBOUNCE_MS, DEFAULT_MIN_VELOCITY } from "../prefs/globalSettings";
import type { PieceId } from "../types/score";
import { BindingStore, bookFromLegacy, type Binding, type InputKind } from "./bindings";
import { CrosstalkFilter } from "./crosstalk";
import type { InputSource } from "./hitAudio";
import { detectKitProfile } from "./kitProfile";
import { PadMap, browserMidiStorage, type MidiStatus } from "./midiMap";

export type MidiDevice = { id: string; name: string; manufacturer: string };

export type MidiMonitorEvent = {
  rawNote: number;
  piece: PieceId | null;
  pieceLabel: string;
  velocity: number;
  ignoredReason: string | null;
  timestamp: number;
};

/** Pure velocity gate used to drop ghost/crosstalk MIDI hits below the configured floor. */
export function shouldIgnoreMidiVelocity(velocity: number, minVelocity: number): boolean {
  return velocity < Math.max(0, Math.min(127, minVelocity));
}

export type InputListeners = {
  onMidiMonitor?: (text: string) => void;
  onMidiEvent?: (event: MidiMonitorEvent) => void;
  onDevices?: (devices: MidiDevice[], selectedId: string) => void;
  onStatus?: (status: MidiStatus) => void;
  onHit?: (text: string) => void;
  onPiece?: (piece: PieceId) => void;
  onMap?: () => void;
  onLearn?: (piece: PieceId | null) => void;
  onKind?: (kind: InputKind) => void;
};

export class InputHub {
  midiAccess: MIDIAccess | null = null;
  activeInput: MIDIInput | null = null;
  selectedId = "";
  /** Kit preset chosen from the connected port name. XL notes apply when this is the XL. */
  presetId = "generic";
  status: MidiStatus = "disconnected";
  learnPiece: PieceId | null = null;
  lastKind: InputKind | null = null;
  readonly pads = new PadMap(browserMidiStorage);
  readonly bindings: BindingStore;
  readonly crosstalk = new CrosstalkFilter();
  debounceMs = DEFAULT_DEBOUNCE_MS;
  minVelocity = DEFAULT_MIN_VELOCITY;
  listeners: InputListeners = {};
  /** Optional modal/mode interceptor that receives debounced hits instead of HitJudge. */
  private hitInterceptor: ((pieceId: PieceId, velocity: number, source: InputSource) => void) | null = null;
  private denied = false;
  private unsupported = false;
  private _lastPieceAt: Record<string, number> = {};
  private _keyBound = false;
  private _padWas = new Map<string, boolean>();
  private clock: AudioClock;
  private judge: HitJudge;

  constructor(clock: AudioClock, judge: HitJudge) {
    this.clock = clock;
    this.judge = judge;
    this.pads.load();
    this.bindings = new BindingStore(browserMidiStorage);
    if (!this.bindings.saved && this.pads.learned.length) this.bindings.replace(bookFromLegacy(this.pads.learned));
  }

  async init() {
    this._bindKeyboard();
    this._pollPads();
    if (!navigator.requestMIDIAccess) {
      this.unsupported = true;
      this.status = "unsupported";
      this.listeners.onMidiMonitor?.("Web MIDI indisponível neste navegador. O teclado segue ativo.");
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status);
      return;
    }
    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      this._populateDevices();
      this.midiAccess.onstatechange = () => this._populateDevices();
    } catch (err) {
      this.denied = true;
      this.status = "denied";
      this.listeners.onMidiMonitor?.("MIDI indisponível (permissão negada ou sem suporte). O teclado segue ativo.");
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status);
      console.warn(err);
    }
  }

  setCrosstalkFilter(on: boolean) {
    this.crosstalk.setEnabled(on);
  }

  setDebounceMs(ms: number) {
    if (!Number.isFinite(ms)) return;
    this.debounceMs = Math.max(0, Math.min(120, Math.round(ms)));
  }

  setMinVelocity(velocity: number) {
    if (!Number.isFinite(velocity)) return;
    this.minVelocity = Math.max(0, Math.min(127, Math.round(velocity)));
  }

  async refreshDevices() {
    if (this.midiAccess) {
      this._populateDevices();
      return;
    }
    if (!navigator.requestMIDIAccess) {
      this.unsupported = true;
      this.status = "unsupported";
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status);
      return;
    }
    try {
      this.denied = false;
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      this._populateDevices();
      this.midiAccess.onstatechange = () => this._populateDevices();
    } catch {
      this.denied = true;
      this.status = "denied";
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status);
    }
  }

  /** Redirect debounced MIDI/keyboard/gamepad hits to an isolated mode (e.g. Wait Mode). */
  setHitInterceptor(interceptor: ((pieceId: PieceId, velocity: number, source: InputSource) => void) | null) {
    this.hitInterceptor = interceptor;
  }

  getHitInterceptor() {
    return this.hitInterceptor;
  }

  armLearn(piece: PieceId | null) {
    this.learnPiece = piece;
    this.listeners.onLearn?.(piece);
    this.listeners.onMidiMonitor?.(
      piece ? `Bate no pad pra mapear: ${PIECES[piece].label}` : "Mapeamento em espera.",
    );
  }

  resetPadMap() {
    this.bindings.reset();
    this.pads.reset();
    this.learnPiece = null;
    this.listeners.onLearn?.(null);
    this.listeners.onMap?.();
    this.listeners.onMidiMonitor?.("Mapeamento restaurado.");
  }

  private refreshStatus() {
    if (this.unsupported) this.status = "unsupported";
    else if (this.denied) this.status = "denied";
    else if (this.activeInput && this.activeInput.state === "connected") this.status = "connected";
    else if (this.midiAccess && [...this.midiAccess.inputs.values()].some((input) => input.state === "connected")) {
      this.status = "available";
    } else this.status = "disconnected";
    this.listeners.onStatus?.(this.status);
  }

  private _populateDevices() {
    const devices: MidiDevice[] = [];
    const access = this.midiAccess;
    if (access) {
      for (const input of access.inputs.values()) {
        devices.push({ id: input.id, name: input.name || input.id, manufacturer: input.manufacturer || "" });
      }
    }
    let selected = this.selectedId;
    const selectedInput = selected && access ? access.inputs.get(selected) : undefined;
    if (selected && (!selectedInput || selectedInput.state !== "connected")) {
      this.detach();
      selected = "";
    }
    if (!selected && devices.length) {
      const live = devices.find((device) => access?.inputs.get(device.id)?.state === "connected");
      selected = (live ?? devices[0]).id;
      this.selectDevice(selected);
      return;
    }
    this.selectedId = selected;
    this.refreshStatus();
    this.listeners.onDevices?.(devices, selected);
  }

  selectDevice(id: string) {
    this.detach();
    this.selectedId = id;
    if (!id || !this.midiAccess) {
      this.refreshStatus();
      this.listeners.onDevices?.(this.deviceList(), "");
      return;
    }
    const input = this.midiAccess.inputs.get(id);
    if (!input) {
      this.refreshStatus();
      return;
    }
    this.activeInput = input;
    input.onmidimessage = (event) => this._onMidi(event);
    this.presetId = detectKitProfile({ name: input.name, manufacturer: input.manufacturer });
    this.refreshStatus();
    this.listeners.onMidiMonitor?.(
      input.state === "connected" ? `Conectado: ${input.name || "MIDI"}` : "Desconectado",
    );
    this.listeners.onDevices?.(this.deviceList(), id);
  }

  private deviceList(): MidiDevice[] {
    const devices: MidiDevice[] = [];
    if (!this.midiAccess) return devices;
    for (const input of this.midiAccess.inputs.values()) {
      devices.push({ id: input.id, name: input.name || input.id, manufacturer: input.manufacturer || "" });
    }
    return devices;
  }

  private detach() {
    if (this.activeInput) this.activeInput.onmidimessage = null;
    this.activeInput = null;
    this.presetId = "generic";
    this.crosstalk.reset();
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

    if (this.learnPiece) {
      this.capture(this.learnPiece, { kind: "midi", note });
      return;
    }

    const piece = this.bindings.pieceFor({ kind: "midi", note });
    const label = piece ? PIECES[piece].label : "sem peça";
    const now = this.nowMs();
    if (shouldIgnoreMidiVelocity(velocity, this.minVelocity)) {
      const reasonText = `vel < ${this.minVelocity}`;
      this.listeners.onMidiEvent?.({
        rawNote: note,
        piece,
        pieceLabel: label,
        velocity,
        ignoredReason: reasonText,
        timestamp: now,
      });
      if (!this.clock.playing || this.clock.paused) {
        this.listeners.onMidiMonitor?.(`Nota ${note} · vel ${velocity} · ${label} (ignorado: ${reasonText})`);
      }
      return;
    }
    if (piece) {
      const reason = this.crosstalk.evaluate(piece, velocity, now);
      if (reason) {
        const tag = reason === "hihat_pedal" ? "pedal" : "crosstalk";
        this.listeners.onMidiEvent?.({
          rawNote: note,
          piece,
          pieceLabel: label,
          velocity,
          ignoredReason: tag,
          timestamp: now,
        });
        if (!this.clock.playing || this.clock.paused) {
          this.listeners.onMidiMonitor?.(`Nota ${note} · vel ${velocity} · ${label} (ignorado: ${tag})`);
        }
        return;
      }
    }
    const text = `Nota ${note} · vel ${velocity} · ${label}`;
    this.noteKind("midi");
    this.listeners.onMidiEvent?.({
      rawNote: note,
      piece,
      pieceLabel: label,
      velocity,
      ignoredReason: null,
      timestamp: now,
    });
    this.listeners.onMidiMonitor?.(text);
    this.listeners.onHit?.(text);
    if (!piece) return;
    this.emit(piece, velocity, "midi");
  }

  private _bindKeyboard() {
    if (this._keyBound) return;
    this._keyBound = true;
    window.addEventListener("keydown", (event) => {
      if (event.repeat) return;
      const tag = (event.target as HTMLElement | null)?.tagName || "";
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.code === "Escape" || event.code === "Tab") return;
      if (this.learnPiece) {
        event.preventDefault();
        this.capture(this.learnPiece, { kind: "keyboard", code: event.code });
        return;
      }
      const piece = this.bindings.pieceFor({ kind: "keyboard", code: event.code });
      if (!piece) return;
      event.preventDefault();
      this.noteKind("keyboard");
      this.emit(piece, 110, "keyboard");
    });
  }

  private _pollPads() {
    const tick = () => {
      requestAnimationFrame(tick);
      const pads = navigator.getGamepads?.();
      if (!pads) return;
      for (const pad of pads) {
        if (!pad) continue;
        pad.buttons.forEach((button, index) => {
          const key = `${pad.index}:${index}`;
          const was = this._padWas.get(key) ?? false;
          this._padWas.set(key, button.pressed);
          if (!button.pressed || was) return;
          if (this.learnPiece) {
            this.capture(this.learnPiece, { kind: "gamepad", button: index });
            return;
          }
          const piece = this.bindings.pieceFor({ kind: "gamepad", button: index });
          if (!piece) return;
          this.noteKind("gamepad");
          this.emit(piece, 110, "gamepad");
        });
      }
    };
    requestAnimationFrame(tick);
  }

  private capture(piece: PieceId, binding: Binding) {
    this.bindings.add(piece, binding);
    this.learnPiece = null;
    this.noteKind(binding.kind);
    this.listeners.onLearn?.(null);
    this.listeners.onMap?.();
    this.listeners.onMidiMonitor?.(`${PIECES[piece].label} mapeado.`);
  }

  private noteKind(kind: InputKind) {
    this.lastKind = kind;
    this.listeners.onKind?.(kind);
  }

  /**
   * Single monotonic clock strictly for input hygiene (per-piece debounce and crosstalk window).
   * Never mixes `performance.now()` with `AudioContext.currentTime`, which previously caused
   * hits before AudioContext creation to block pads for tens of seconds after Play started.
   */
  private nowMs(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  emit(pieceId: PieceId, velocity: number, source: InputSource = "pointer") {
    const now = this.nowMs();
    const last = this._lastPieceAt[pieceId] ?? -Infinity;
    const elapsed = now - last;
    if (elapsed >= 0 && elapsed < this.debounceMs) return;
    this._lastPieceAt[pieceId] = now;
    if (this.hitInterceptor) {
      this.hitInterceptor(pieceId, velocity, source);
      return;
    }
    this.listeners.onPiece?.(pieceId);
    this.judge.registerInput(pieceId, velocity, source);
  }
}
