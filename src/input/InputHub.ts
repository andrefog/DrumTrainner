import type { AudioClock } from "../audio/AudioClock";
import { hitTrace } from "../debug/hitTrace";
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

/** Max callback scheduling lag (ms) safe to compensate in hit timing without trusting bogus epochs. */
export const MAX_COMPENSABLE_CALLBACK_LAG_MS = 100;

/**
 * Clamp a measured Web MIDI callback lag (`performance.now() - event.timeStamp`) to the safe
 * compensation range `(0, 100] ms`, returning `0` when negative, zero, NaN, or out of range.
 */
export function sanitizeCallbackLagMs(rawLagMs: number | null | undefined): number {
  if (rawLagMs == null || !Number.isFinite(rawLagMs)) return 0;
  return rawLagMs > 0 && rawLagMs <= MAX_COMPENSABLE_CALLBACK_LAG_MS ? rawLagMs : 0;
}

/**
 * Zero-allocation MIDI 1.0 packet parser supporting multi-message `MIDIMessageEvent.data` buffers:
 * - System Real-Time 1-byte messages (`0xF8..0xFF`: MIDI Clock, Active Sensing, etc.), even interleaved
 * - Channel Voice 2-byte (`0xC0..0xDF`) and 3-byte (`0x80..0xBF`, `0xE0..0xEF`) messages
 * - System Common (`0xF1..0xF7`) and SysEx (`0xF0..0xF7`)
 * - Running Status inside the same packet
 * Returns the total number of decoded MIDI messages.
 */
export function forEachMidiMessage(
  data: Uint8Array,
  onMessage: (status: number, d1: number, d2: number) => void,
): number {
  const len = data.length;
  let i = 0;
  let runningStatus = 0;
  let count = 0;

  while (i < len) {
    const b = data[i];

    // 1. System Real-Time (0xF8..0xFF): 1 byte, never alters runningStatus
    if (b >= 0xf8) {
      count += 1;
      onMessage(b, 0, 0);
      i += 1;
      continue;
    }

    // 2. SysEx (0xF0 ... 0xF7): clears runningStatus, skips payload while preserving interleaved real-time
    if (b === 0xf0) {
      runningStatus = 0;
      count += 1;
      onMessage(0xf0, 0, 0);
      i += 1;
      while (i < len) {
        const sb = data[i];
        if (sb >= 0xf8) {
          count += 1;
          onMessage(sb, 0, 0);
          i += 1;
          continue;
        }
        if (sb === 0xf7) {
          i += 1;
          break;
        }
        if (sb >= 0x80) {
          // Terminated implicitly by a new non-realtime status byte; leave `i` on it.
          break;
        }
        i += 1;
      }
      continue;
    }

    // 3. System Common (0xF1..0xF7): clears runningStatus
    if (b >= 0xf1) {
      runningStatus = 0;
      const expectedData = b === 0xf2 ? 2 : b === 0xf1 || b === 0xf3 ? 1 : 0;
      i += 1;
      let d1 = 0;
      let d2 = 0;
      let read = 0;
      while (read < expectedData && i < len) {
        const nb = data[i];
        if (nb >= 0xf8) {
          count += 1;
          onMessage(nb, 0, 0);
          i += 1;
          continue;
        }
        if (nb >= 0x80) break;
        if (read === 0) d1 = nb;
        else d2 = nb;
        read += 1;
        i += 1;
      }
      count += 1;
      onMessage(b, d1, d2);
      continue;
    }

    // 4. Channel Voice status (0x80..0xEF) or Running Status data byte (< 0x80)
    let status: number;
    let d1 = 0;
    let d2 = 0;
    let read = 0;
    if (b >= 0x80) {
      status = b;
      runningStatus = b;
      i += 1;
    } else if (runningStatus >= 0x80 && runningStatus < 0xf0) {
      status = runningStatus;
      d1 = b;
      read = 1;
      i += 1;
    } else {
      // Stray data byte without running status
      i += 1;
      continue;
    }

    const cmd = status & 0xf0;
    const expectedData = cmd === 0xc0 || cmd === 0xd0 ? 1 : 2;
    while (read < expectedData && i < len) {
      const nb = data[i];
      if (nb >= 0xf8) {
        count += 1;
        onMessage(nb, 0, 0);
        i += 1;
        continue;
      }
      if (nb >= 0x80) break;
      if (read === 0) d1 = nb;
      else d2 = nb;
      read += 1;
      i += 1;
    }
    if (read === expectedData) {
      count += 1;
      onMessage(status, d1, d2);
    }
  }

  return count;
}

/**
 * Classify errors thrown by `navigator.requestMIDIAccess({ sysex: false })`.
 * Only true permission rejections (`SecurityError` / `NotAllowedError`) map to `"denied"`;
 * all other errors map to `"error"` with the real `err.name: err.message` preserved for diagnostics.
 */
export function classifyMidiInitError(err: unknown): {
  status: "denied" | "error";
  detail: string;
} {
  let name = "";
  let message = "";
  if (err && typeof err === "object") {
    if ("name" in err && typeof (err as { name: unknown }).name === "string") {
      name = (err as { name: string }).name.trim();
    }
    if ("message" in err && typeof (err as { message: unknown }).message === "string") {
      message = (err as { message: string }).message.trim();
    }
  } else if (err != null) {
    message = String(err).trim();
  }
  const detail = name ? (message ? `${name}: ${message}` : name) : message || "Erro desconhecido";
  if (name === "SecurityError" || name === "NotAllowedError") {
    return { status: "denied", detail };
  }
  return { status: "error", detail };
}

export type InputListeners = {
  onMidiMonitor?: (text: string) => void;
  onMidiEvent?: (event: MidiMonitorEvent) => void;
  onDevices?: (devices: MidiDevice[], selectedId: string) => void;
  onStatus?: (status: MidiStatus, errorDetail?: string | null) => void;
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
  /** Real browser error (`name: message`) when Web MIDI init or port attachment fails. */
  midiError: string | null = null;
  learnPiece: PieceId | null = null;
  lastKind: InputKind | null = null;
  readonly pads = new PadMap(browserMidiStorage);
  readonly bindings: BindingStore;
  readonly crosstalk = new CrosstalkFilter();
  debounceMs = DEFAULT_DEBOUNCE_MS;
  minVelocity = DEFAULT_MIN_VELOCITY;
  listeners: InputListeners = {};
  /** Optional modal/mode interceptor that receives debounced hits instead of HitJudge. */
  private hitInterceptor:
    | ((pieceId: PieceId, velocity: number, source: InputSource, callbackLagMs?: number) => void)
    | null = null;
  /** Optional predicate for isolated modes (e.g. WaitMode) indicating whether a piece is expected right now. */
  private expectedPieceInterceptor: ((pieceId: PieceId) => boolean) | null = null;
  /** Optional predicate for isolated modes indicating whether playback is currently active. */
  private playingInterceptor: (() => boolean) | null = null;
  private denied = false;
  private unsupported = false;
  private permissionWatched = false;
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
    this._watchMidiPermission();
    await this.initMidi();
  }

  /**
   * Request Web MIDI access (`sysex: false` always) and attach input ports in separate try/catch blocks
   * so port-attachment errors or non-permission failures are never misreported as "Permissão MIDI negada".
   */
  async initMidi(force = false): Promise<boolean> {
    if (typeof navigator === "undefined" || typeof navigator.requestMIDIAccess !== "function") {
      this.unsupported = true;
      this.denied = false;
      this.midiError = null;
      this.status = "unsupported";
      this.listeners.onMidiMonitor?.("Web MIDI indisponível neste navegador. O teclado segue ativo.");
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status, null);
      return false;
    }

    if (force && this.midiAccess) {
      this.detach();
      this.midiAccess.onstatechange = null;
      this.midiAccess = null;
    }

    this.unsupported = false;
    this.denied = false;
    this.midiError = null;

    let access: MIDIAccess;
    try {
      access = await navigator.requestMIDIAccess({ sysex: false });
    } catch (err) {
      const classified = classifyMidiInitError(err);
      this.midiAccess = null;
      this.denied = classified.status === "denied";
      this.midiError = classified.status === "error" ? classified.detail : null;
      this.status = classified.status;
      this.listeners.onMidiMonitor?.(
        classified.status === "denied"
          ? "Permissão MIDI negada pelo navegador. Libere nas configurações do site e tente reconectar."
          : `Erro ao iniciar MIDI (${classified.detail}). O teclado segue ativo.`,
      );
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status, this.midiError);
      console.warn("[InputHub] requestMIDIAccess failed:", err);
      return false;
    }

    try {
      this.midiAccess = access;
      this._attachInputs();
      return true;
    } catch (err) {
      const classified = classifyMidiInitError(err);
      this.denied = false;
      this.midiError = classified.detail;
      this.status = "error";
      this.listeners.onMidiMonitor?.(`Erro ao anexar portas MIDI (${classified.detail}).`);
      this.listeners.onDevices?.([], "");
      this.listeners.onStatus?.(this.status, this.midiError);
      console.warn("[InputHub] Failed to attach MIDI inputs:", err);
      return false;
    }
  }

  private _attachInputs() {
    if (!this.midiAccess) return;
    this._populateDevices();
    this.midiAccess.onstatechange = () => {
      try {
        this._populateDevices();
      } catch (err) {
        const classified = classifyMidiInitError(err);
        this.midiError = classified.detail;
        this.status = "error";
        this.listeners.onStatus?.(this.status, this.midiError);
        console.warn("[InputHub] onstatechange error:", err);
      }
    };
  }

  private _watchMidiPermission() {
    if (this.permissionWatched) return;
    if (typeof navigator === "undefined" || typeof navigator.permissions?.query !== "function") return;
    this.permissionWatched = true;
    void navigator.permissions
      .query({ name: "midi" as PermissionName })
      .then((permStatus) => {
        const onGrant = () => {
          if (permStatus.state === "granted" && (!this.midiAccess || this.status === "denied" || this.status === "error")) {
            void this.initMidi(true);
          }
        };
        permStatus.onchange = onGrant;
      })
      .catch(() => {
        /* Permissions API for "midi" is optional across browsers */
      });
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
    if (this.midiAccess && this.status !== "denied" && this.status !== "error") {
      try {
        this._populateDevices();
      } catch (err) {
        const classified = classifyMidiInitError(err);
        this.midiError = classified.detail;
        this.status = "error";
        this.listeners.onStatus?.(this.status, this.midiError);
      }
      return;
    }
    await this.initMidi(true);
  }

  /** Redirect debounced MIDI/keyboard/gamepad hits to an isolated mode (e.g. Wait Mode). */
  setHitInterceptor(
    interceptor:
      | ((pieceId: PieceId, velocity: number, source: InputSource, callbackLagMs?: number) => void)
      | null,
    expectedPieceCheck?: ((pieceId: PieceId) => boolean) | null,
    isPlayingCheck?: (() => boolean) | null,
  ) {
    this.hitInterceptor = interceptor;
    this.expectedPieceInterceptor = interceptor ? (expectedPieceCheck ?? null) : null;
    this.playingInterceptor = interceptor ? (isPlayingCheck ?? null) : null;
  }

  private isActivelyPlaying(): boolean {
    if (this.hitInterceptor) {
      return this.playingInterceptor ? this.playingInterceptor() : true;
    }
    return this.clock.playing && !this.clock.paused;
  }

  private isPieceExpectedInWindow(pieceId: PieceId): boolean {
    if (this.hitInterceptor) {
      return this.expectedPieceInterceptor ? this.expectedPieceInterceptor(pieceId) : false;
    }
    return this.judge.hasExpectedUnhitInWindow(pieceId);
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
    else if (this.midiError) this.status = "error";
    else if (this.activeInput && this.activeInput.state === "connected") this.status = "connected";
    else if (this.midiAccess && [...this.midiAccess.inputs.values()].some((input) => input.state === "connected")) {
      this.status = "available";
    } else this.status = "disconnected";
    this.listeners.onStatus?.(this.status, this.midiError);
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
    const tracing = hitTrace.isRecording();
    const isPlaying = tracing ? this.isActivelyPlaying() : false;
    if (!data || data.length === 0) {
      if (tracing) hitTrace.recordNonNoteOnMidi("other", isPlaying);
      return;
    }
    const rawTimeStamp =
      typeof event.timeStamp === "number" && Number.isFinite(event.timeStamp) ? event.timeStamp : null;

    const messageCount = forEachMidiMessage(data, (status, d1, d2) => {
      const cmd = status & 0xf0;
      if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
        if (tracing) hitTrace.recordNonNoteOnMidi("noteOff", isPlaying, status);
        return;
      }
      if (cmd !== 0x90) {
        if (tracing) {
          hitTrace.recordNonNoteOnMidi(cmd === 0xb0 && d1 === 4 ? "cc4" : "other", isPlaying, status);
        }
        return;
      }
      this._handleMidiNoteOn(status, d1, d2, rawTimeStamp, tracing, isPlaying);
    });

    if (tracing) {
      hitTrace.recordMidiPacketMeta(data.length, messageCount, isPlaying);
    }
  }

  private _handleMidiNoteOn(
    status: number,
    note: number,
    velocity: number,
    rawTimeStamp: number | null,
    tracing: boolean,
    isPlaying: boolean,
  ) {
    if (this.learnPiece) {
      this.capture(this.learnPiece, { kind: "midi", note });
      return;
    }

    const piece = this.bindings.pieceFor({ kind: "midi", note });
    const label = piece ? PIECES[piece].label : "sem peça";
    const now = this.nowMs();
    const channel = status & 0x0f;
    const rawLagMs =
      rawTimeStamp != null && Math.abs(now - rawTimeStamp) < 60_000 ? now - rawTimeStamp : null;
    const callbackLagMs = rawLagMs != null ? Math.round(rawLagMs * 100) / 100 : null;
    const lagCompMs = sanitizeCallbackLagMs(rawLagMs);
    const audioSec = tracing && this.clock.ctx ? this.clock.effectiveNow() - lagCompMs / 1000 : null;
    const effectiveBeat = tracing && this.clock.playing ? this.clock.effectiveBeat() : null;

    if (shouldIgnoreMidiVelocity(velocity, this.minVelocity)) {
      const reasonText = `vel < ${this.minVelocity}`;
      if (tracing) {
        hitTrace.recordInput({
          wallMs: now,
          midiEventTimeStamp: rawTimeStamp,
          callbackLagMs,
          audioSec,
          effectiveBeat,
          source: "midi",
          rawStatus: status,
          rawNote: note,
          velocity,
          channel,
          mappedPiece: piece,
          stageBlocked: "minVelocity",
          filterDetail: { minVelocity: this.minVelocity },
          isPlaying,
        });
      }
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

    let crosstalkBypassed = false;
    let bypassedDetail = null;
    if (piece) {
      const evalRes = this.crosstalk.evaluateDetailed(piece, velocity, now, (p) =>
        this.isPieceExpectedInWindow(p),
      );
      if (evalRes.reason) {
        const tag = evalRes.reason === "hihat_pedal" ? "pedal" : "crosstalk";
        if (tracing) {
          hitTrace.recordInput({
            wallMs: now,
            midiEventTimeStamp: rawTimeStamp,
            callbackLagMs,
            audioSec,
            effectiveBeat,
            source: "midi",
            rawStatus: status,
            rawNote: note,
            velocity,
            channel,
            mappedPiece: piece,
            stageBlocked: "crosstalk",
            filterDetail: evalRes.detail,
            isPlaying,
          });
        }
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
      if (evalRes.bypassedForExpectedNote) {
        crosstalkBypassed = true;
        bypassedDetail = evalRes.detail;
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
    if (!piece) {
      if (tracing) {
        hitTrace.recordInput({
          wallMs: now,
          midiEventTimeStamp: rawTimeStamp,
          callbackLagMs,
          audioSec,
          effectiveBeat,
          source: "midi",
          rawStatus: status,
          rawNote: note,
          velocity,
          channel,
          mappedPiece: null,
          stageBlocked: "unmapped",
          isPlaying,
        });
      }
      return;
    }
    if (tracing) {
      hitTrace.recordInput({
        wallMs: now,
        midiEventTimeStamp: rawTimeStamp,
        callbackLagMs,
        audioSec,
        effectiveBeat,
        source: "midi",
        rawStatus: status,
        rawNote: note,
        velocity,
        channel,
        mappedPiece: piece,
        stageBlocked: null,
        filterDetail: bypassedDetail,
        crosstalkBypassed,
        isPlaying,
      });
    }
    this.emit(piece, velocity, "midi", true, lagCompMs);
  }

  private _bindKeyboard() {
    if (this._keyBound || typeof window === "undefined") return;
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
    if (typeof requestAnimationFrame === "undefined") return;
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

  emit(
    pieceId: PieceId,
    velocity: number,
    source: InputSource = "pointer",
    alreadyTraced = false,
    callbackLagMs = 0,
  ) {
    const now = this.nowMs();
    const tracing = hitTrace.isRecording();
    if (tracing && !alreadyTraced) {
      hitTrace.recordInput({
        wallMs: now,
        audioSec: this.clock.ctx ? this.clock.effectiveNow() : null,
        effectiveBeat: this.clock.playing ? this.clock.effectiveBeat() : null,
        source,
        velocity,
        mappedPiece: pieceId,
        stageBlocked: null,
        isPlaying: this.isActivelyPlaying(),
      });
    }
    const last = this._lastPieceAt[pieceId] ?? -Infinity;
    const elapsed = now - last;
    if (elapsed >= 0 && elapsed < this.debounceMs) {
      if (tracing) {
        hitTrace.markActiveInputBlocked("debounce", {
          dtMs: Math.round(elapsed * 10) / 10,
          debounceMs: this.debounceMs,
        });
      }
      return;
    }
    this._lastPieceAt[pieceId] = now;
    if (this.hitInterceptor) {
      this.hitInterceptor(pieceId, velocity, source, callbackLagMs);
      return;
    }
    this.listeners.onPiece?.(pieceId);
    this.judge.registerInput(pieceId, velocity, source, callbackLagMs);
  }
}
