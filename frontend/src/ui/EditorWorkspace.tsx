import { useEffect, useRef, useState } from "react";
import { addBar, clearBar, copyBar, duplicateBar, pasteBar, removeBar } from "../editor/bars";
import { METERS, setArtist, setMeter, setOffsetMs, setOpeningBpm, setTitle } from "../editor/document";
import { buildExport, downloadExport, type ExportFormat } from "../editor/export/download";
import { editorLane, partnerOf } from "../editor/lanes";
import { barTicks, openingMeter } from "../editor/meter";
import { quartersPerBar } from "../song/time";
import {
  findExact,
  noteInCell,
  paintCell,
  setAccent,
  setGhost,
  setOpenHat,
  setVelocity,
  swapTomCymbal,
} from "../editor/notes";
import { EditorPreview } from "../editor/preview";
import { useEditorSession, type CellRef } from "../editor/session";
import { SUBDIVISIONS, type EditorDoc, type SubdivisionId } from "../editor/types";
import type { LaneId, Song } from "../song/types";
import { DrumGrid } from "./DrumGrid";
import { Modal } from "./Modal";

type Props = {
  initial: EditorDoc;
  backingUrl: string | null;
  preserveAudio: boolean;
  active: boolean;
  onTest: (song: Song, keepAudio: boolean) => void;
};

export function EditorWorkspace({ initial, backingUrl, preserveAudio, active, onTest }: Props) {
  const session = useEditorSession(initial);
  const previewRef = useRef<EditorPreview | null>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const metrics = useRef({ beatsPerBar: 4, steps: 8 });
  const stroke = useRef(false);
  const actions = useRef({ undo: () => {}, redo: () => {}, toggle: () => {} });
  const [playing, setPlaying] = useState(false);
  const [seenActive, setSeenActive] = useState(active);
  if (seenActive !== active) {
    setSeenActive(active);
    if (!active) setPlaying(false);
  }
  const [metronome, setMetronome] = useState(true);
  const [hearAudio, setHearAudio] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState("");
  const { doc, step } = session;
  const meter = openingMeter(doc.song);
  const beatsPerBar = quartersPerBar(meter.numerator, meter.denominator);
  const steps = barTicks(doc.song, 0, step).length;

  useEffect(() => {
    metrics.current = { beatsPerBar, steps };
  }, [beatsPerBar, steps]);

  useEffect(() => {
    const preview = new EditorPreview();
    previewRef.current = preview;
    preview.onEnded = () => setPlaying(false);
    return () => {
      preview.dispose();
      previewRef.current = null;
    };
  }, []);

  useEffect(() => {
    previewRef.current?.setChart(doc);
  }, [doc]);

  useEffect(() => {
    if (!active) previewRef.current?.stop();
  }, [active]);

  useEffect(() => {
    if (!hearAudio) return;
    void previewRef.current?.loadBacking(backingUrl);
  }, [hearAudio, backingUrl]);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const preview = previewRef.current;
      const head = headRef.current;
      const bars = barsRef.current;
      if (preview && head && bars) {
        const cell = Number.parseFloat(getComputedStyle(bars).getPropertyValue("--cell")) || 32;
        const { beatsPerBar, steps } = metrics.current;
        const x = beatsPerBar > 0 ? (preview.beat() / beatsPerBar) * steps * cell : 0;
        head.style.transform = `translateX(${Math.max(0, x)}px)`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (isField(event.target)) return;
      const meta = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) actions.current.redo();
        else actions.current.undo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        actions.current.redo();
        return;
      }
      if (event.key === " " && !isButton(event.target)) {
        event.preventDefault();
        actions.current.toggle();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function togglePlay() {
    const preview = previewRef.current;
    if (!preview) return;
    setPlaying(await preview.toggle());
  }

  useEffect(() => {
    actions.current = { undo: session.undo, redo: session.redo, toggle: () => void togglePlay() };
  });

  function exportAs(format: ExportFormat) {
    try {
      downloadExport(buildExport(doc.song, format));
      setExportError("");
      setExportOpen(false);
    } catch (caught) {
      setExportError(caught instanceof Error ? caught.message : "Não foi possível exportar.");
    }
  }

  const selected = session.selection
    ? findExact(doc.song.notes, session.selection.lane, session.selection.tick)
    : undefined;
  const partner = selected ? partnerOf(selected.lane) : null;
  const selectedTick = session.selection?.tick ?? selected?.tick ?? 0;

  return (
    <div className="editor-workspace">
      <div className="editor-toolbar">
        <CommitField label="Título" value={doc.song.title} onCommit={(value) => session.edit((current) => setTitle(current, value))} />
        <CommitField label="Artista" value={doc.song.artist} onCommit={(value) => session.edit((current) => setArtist(current, value))} />
        <CommitField
          label="BPM"
          value={String(Math.round(doc.song.tempo[0]?.bpm ?? 120))}
          numeric
          onCommit={(value) => session.edit((current) => setOpeningBpm(current, Number(value)))}
        />
        <label>
          Compasso
            <select
              aria-label="Compasso"
              value={`${meter.numerator}/${meter.denominator}`}
              onChange={(event) => {
                const next = METERS.find((item) => item.label === event.target.value);
                if (next) session.edit((current) => setMeter(current, next.numerator, next.denominator));
              }}
            >
              {METERS.map((item) => (
                <option key={item.label}>{item.label}</option>
              ))}
              {METERS.every((item) => item.numerator !== meter.numerator || item.denominator !== meter.denominator) && (
                <option>{`${meter.numerator}/${meter.denominator}`}</option>
              )}
            </select>
        </label>
        <CommitField
          label="Offset (ms)"
          value={String(doc.song.offsetMs)}
          numeric
          onCommit={(value) => session.edit((current) => setOffsetMs(current, Number(value)))}
        />
        <label>
          Subdivisão
          <select
            aria-label="Subdivisão"
            value={session.snap}
            onChange={(event) => session.setSnap(event.target.value as SubdivisionId)}
          >
            {SUBDIVISIONS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {doc.song.tempo.length > 1 && <p className="editor-hint">Este chart muda o andamento. O BPM acima é o do começo.</p>}

      <div className="editor-toolbar">
        <button type="button" className="btn primary" onClick={() => void togglePlay()}>
          {playing ? "Pausar" : "Play"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            previewRef.current?.stop();
            setPlaying(false);
          }}
        >
          Parar
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={metronome}
            onChange={(event) => {
              setMetronome(event.target.checked);
              previewRef.current?.setMetronome(event.target.checked);
            }}
          />
          Metrônomo
        </label>
        {backingUrl && (
          <label className="check">
            <input
              type="checkbox"
              checked={hearAudio}
              onChange={(event) => {
                const on = event.target.checked;
                setHearAudio(on);
                previewRef.current?.setBackingEnabled(on);
              }}
            />
            Ouvir áudio
          </label>
        )}
        <button type="button" className="btn" disabled={!session.undoable} title="Ctrl+Z" onClick={session.undo}>
          Desfazer
        </button>
        <button type="button" className="btn" disabled={!session.redoable} title="Ctrl+Y" onClick={session.redo}>
          Refazer
        </button>
        <button type="button" className="btn" onClick={() => setExportOpen(true)}>
          Exportar
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            previewRef.current?.stop();
            onTest(doc.song, preserveAudio);
          }}
        >
          Testar no modo treino
        </button>
      </div>

      <div className="editor-toolbar">
        <span className="editor-hint">Compasso {session.bar + 1}</span>
        <button type="button" className="btn tiny" onClick={() => session.setClip(copyBar(doc, session.bar))}>
          Copiar compasso
        </button>
        <button
          type="button"
          className="btn tiny"
          disabled={!session.clip}
          onClick={() => {
            const clip = session.clip;
            if (clip) session.edit((current) => pasteBar(current, session.bar, clip));
          }}
        >
          Colar compasso
        </button>
        <button type="button" className="btn tiny" onClick={() => session.edit((current) => duplicateBar(current, session.bar))}>
          Duplicar compasso
        </button>
        <button type="button" className="btn tiny" onClick={() => session.edit((current) => clearBar(current, session.bar))}>
          Limpar compasso
        </button>
        <button type="button" className="btn tiny" onClick={() => session.edit((current) => addBar(current, session.bar + 1))}>
          Adicionar compasso
        </button>
        <button type="button" className="btn tiny" onClick={() => session.edit((current) => removeBar(current, session.bar))}>
          Remover compasso
        </button>
      </div>

      {selected && (
        <NoteTools
          lane={selected.lane}
          velocity={selected.velocity}
          accent={Boolean(selected.flags?.accent)}
          ghost={Boolean(selected.flags?.ghost)}
          open={Boolean(selected.flags?.open)}
          partnerLabel={partner ? editorLane(partner).label : null}
          onVelocity={(velocity, coalesce) => {
            const lane = selected.lane;
            session.edit((current) => ({ ...current, song: setVelocity(current.song, lane, selectedTick, velocity) }), coalesce);
          }}
          onAccent={(on) => session.edit((current) => ({ ...current, song: setAccent(current.song, selected.lane, selectedTick, on) }))}
          onGhost={(on) => session.edit((current) => ({ ...current, song: setGhost(current.song, selected.lane, selectedTick, on) }))}
          onOpen={(on) => session.edit((current) => ({ ...current, song: setOpenHat(current.song, selectedTick, on) }))}
          onSwap={() => {
            session.edit((current) => ({ ...current, song: swapTomCymbal(current.song, selected.lane, selectedTick) }));
            if (partner) session.setSelection({ lane: partner, tick: selectedTick });
          }}
        />
      )}

      <DrumGrid
        doc={doc}
        step={step}
        bar={session.bar}
        selection={session.selection}
        headRef={headRef}
        barsRef={barsRef}
        onPaint={(lane, tick, mode) => {
          session.edit((current) => ({ ...current, song: paintCell(current.song, lane, tick, step, mode) }), stroke.current);
          stroke.current = true;
        }}
        onStrokeEnd={() => {
          stroke.current = false;
        }}
        onSelect={(cell) => session.setSelection(resolveSelection(doc, cell, step))}
        onSelectBar={session.setBar}
      />
      <p className="editor-hint">Clique para ligar ou apagar. No computador, arraste para pintar uma sequência.</p>

      {exportOpen && (
        <Modal title="Exportar" onClose={() => setExportOpen(false)}>
          <div className="export-list">
            <ExportRow title="DrumTrainner (.json)" detail="O chart completo, do jeito que o treinador abre." onClick={() => exportAs("json")} />
            <ExportRow title="Chart (.chart)" detail="Texto compatível com Clone Hero e Moonscraper." onClick={() => exportAs("chart")} />
            <ExportRow
              title="MIDI (.mid)"
              detail="Arquivo MIDI com a bateria no canal 10, para a Alesis, um DAW ou o importador daqui."
              onClick={() => exportAs("mid")}
            />
            {exportError && <p className="import-error">{exportError}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function resolveSelection(doc: EditorDoc, cell: CellRef, step: number): CellRef {
  const note = findExact(doc.song.notes, cell.lane, cell.tick) ?? noteInCell(doc.song.notes, cell.lane, cell.tick, step);
  return note?.tick != null ? { lane: note.lane, tick: note.tick } : cell;
}

function isField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.tagName === "BUTTON";
}

function CommitField({
  label,
  value,
  numeric,
  onCommit,
}: {
  label: string;
  value: string;
  numeric?: boolean;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [source, setSource] = useState(value);
  if (source !== value) {
    setSource(value);
    setDraft(value);
  }
  return (
    <label>
      {label}
      <input
        value={draft}
        inputMode={numeric ? "numeric" : undefined}
        aria-label={label}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== value) onCommit(draft);
          setDraft(value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </label>
  );
}

function NoteTools({
  lane,
  velocity,
  accent,
  ghost,
  open,
  partnerLabel,
  onVelocity,
  onAccent,
  onGhost,
  onOpen,
  onSwap,
}: {
  lane: LaneId;
  velocity: number;
  accent: boolean;
  ghost: boolean;
  open: boolean;
  partnerLabel: string | null;
  onVelocity: (velocity: number, coalesce: boolean) => void;
  onAccent: (on: boolean) => void;
  onGhost: (on: boolean) => void;
  onOpen: (on: boolean) => void;
  onSwap: () => void;
}) {
  const drag = useRef(false);
  return (
    <div className="note-tools" aria-label="Nota selecionada">
      <strong>{editorLane(lane).label}</strong>
      <label>
        Velocidade
        <input
          type="range"
          min={1}
          max={127}
          value={velocity}
          aria-label="Velocidade"
          onPointerDown={() => {
            drag.current = false;
          }}
          onChange={(event) => {
            onVelocity(Number(event.target.value), drag.current);
            drag.current = true;
          }}
          onPointerUp={() => {
            drag.current = false;
          }}
        />
        <span className="val">{velocity}</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={accent} onChange={(event) => onAccent(event.target.checked)} /> Acento
      </label>
      <label className="check">
        <input type="checkbox" checked={ghost} onChange={(event) => onGhost(event.target.checked)} /> Fantasma
      </label>
      {lane === "hihat" && (
        <label className="check">
          <input type="checkbox" checked={open} onChange={(event) => onOpen(event.target.checked)} /> Chimbal aberto
        </label>
      )}
      {partnerLabel && (
        <button type="button" className="btn tiny" onClick={onSwap}>
          Trocar para {partnerLabel}
        </button>
      )}
    </div>
  );
}

function ExportRow({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="export-row" onClick={onClick}>
      <strong>{title}</strong>
      <span>{detail}</span>
    </button>
  );
}
