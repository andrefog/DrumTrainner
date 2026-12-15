import { useMemo, useRef, type RefObject } from "react";
import { EDITOR_LANES } from "../editor/lanes";
import { barTicks, stepsPerBeat } from "../editor/meter";
import { noteInCell, occupancy, type PaintMode } from "../editor/notes";
import type { CellRef } from "../editor/session";
import { cellKey, quantizeTick, type EditorDoc } from "../editor/types";
import type { LaneId } from "../song/types";

type Props = {
  doc: EditorDoc;
  step: number;
  bar: number;
  selection: CellRef | null;
  headRef: RefObject<HTMLDivElement | null>;
  barsRef: RefObject<HTMLDivElement | null>;
  onPaint: (lane: LaneId, tick: number, mode: PaintMode) => void;
  onStrokeEnd: () => void;
  onSelect: (cell: CellRef) => void;
  onSelectBar: (bar: number) => void;
};

export function DrumGrid({ doc, step, bar, selection, headRef, barsRef, onPaint, onStrokeEnd, onSelect, onSelectBar }: Props) {
  const painting = useRef(false);
  const mode = useRef<PaintMode>("add");
  const lastKey = useRef("");
  const columns = useMemo(() => columnsFor(doc, step), [doc, step]);
  const taken = useMemo(() => occupancy(doc.song.notes, step), [doc.song.notes, step]);
  const perBeat = stepsPerBeat(doc.song, step);
  const selectedTick = selection ? quantizeTick(selection.tick, step) : null;

  function paintAt(target: EventTarget | null, chooseMode: boolean) {
    const cell = readCell(target);
    if (!cell) return;
    const key = cellKey(cell.lane, cell.tick);
    if (!chooseMode && key === lastKey.current) return;
    lastKey.current = key;
    if (chooseMode) mode.current = noteInCell(doc.song.notes, cell.lane, cell.tick, step) ? "remove" : "add";
    onPaint(cell.lane, cell.tick, mode.current);
    onSelect(cell);
  }

  return (
    <div
      className="grid-scroll"
      aria-label="Grade da bateria"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        if (!readCell(event.target)) return;
        event.preventDefault();
        painting.current = event.pointerType !== "touch";
        if (painting.current) event.currentTarget.setPointerCapture(event.pointerId);
        lastKey.current = "";
        paintAt(event.target, true);
      }}
      onPointerMove={(event) => {
        if (!painting.current) return;
        paintAt(document.elementFromPoint(event.clientX, event.clientY), false);
      }}
      onPointerUp={() => {
        painting.current = false;
        lastKey.current = "";
        onStrokeEnd();
      }}
      onPointerCancel={() => {
        painting.current = false;
        lastKey.current = "";
        onStrokeEnd();
      }}
    >
      <div className="grid-layout">
        <div className="lane-gutter">
          <div className="gutter-spacer" />
          {EDITOR_LANES.map((lane) => (
            <div key={lane.id} className="lane-label" style={{ color: lane.color }}>
              <span className="swatch" style={{ background: lane.color }} />
              {lane.label}
            </div>
          ))}
        </div>
        <div className="bars" ref={barsRef}>
          <div className="playhead" ref={headRef} />
          {columns.map((column) => (
            <section key={column.bar} className="bar-col">
              <button
                type="button"
                className={`bar-head${column.bar === bar ? " on" : ""}`}
                onClick={() => onSelectBar(column.bar)}
              >
                {column.bar + 1}
              </button>
              {EDITOR_LANES.map((lane) => (
                <div key={lane.id} className="lane-cells">
                  {column.ticks.map((tick, index) => {
                    const note = taken.get(cellKey(lane.id, tick));
                    const beat = perBeat > 0 && index % perBeat === 0;
                    const selected = selection?.lane === lane.id && selectedTick === tick;
                    return (
                      <button
                        key={tick}
                        type="button"
                        className={`cell${note ? " on" : ""}${note?.flags?.accent ? " accent" : ""}${note?.flags?.ghost ? " ghost" : ""}${beat ? " beat" : ""}${selected ? " selected" : ""}`}
                        style={note ? { background: lane.color } : undefined}
                        data-lane={lane.id}
                        data-tick={tick}
                        aria-label={`${lane.label}, compasso ${column.bar + 1}`}
                        aria-pressed={Boolean(note)}
                      />
                    );
                  })}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function columnsFor(doc: EditorDoc, step: number): { bar: number; ticks: number[] }[] {
  const columns = [];
  for (let bar = 0; bar < doc.barCount; bar++) columns.push({ bar, ticks: barTicks(doc.song, bar, step) });
  return columns;
}

function readCell(target: EventTarget | null): CellRef | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>("[data-lane][data-tick]");
  if (!el?.dataset.lane || el.dataset.tick == null) return null;
  const tick = Number(el.dataset.tick);
  if (!Number.isFinite(tick)) return null;
  return { lane: el.dataset.lane as LaneId, tick };
}
