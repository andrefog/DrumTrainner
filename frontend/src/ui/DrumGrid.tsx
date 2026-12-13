import { memo, useMemo, useRef, type RefObject } from "react";
import { EDITOR_LANES } from "../editor/lanes";
import { colorForLane, type PieceColors } from "../pieces/colors";
import { barTicks, stepsPerBeat } from "../editor/meter";
import { occupancy, type PaintMode } from "../editor/notes";
import type { CellRef } from "../editor/session";
import { cellKey, quantizeTick, type EditorDoc } from "../editor/types";
import type { LaneId, Song, SongNote } from "../song/types";

type Props = {
  doc: EditorDoc;
  step: number;
  bar: number;
  selection: CellRef | null;
  headRef: RefObject<HTMLDivElement | null>;
  barsRef: RefObject<HTMLDivElement | null>;
  onPaint: (lane: LaneId, tick: number, mode: PaintMode) => void;
  onStrokeEnd: () => void;
  colors: PieceColors;
  onSelect: (cell: CellRef) => void;
  onSelectBar: (bar: number) => void;
};

export function DrumGrid({ doc, step, bar, selection, headRef, barsRef, colors, onPaint, onStrokeEnd, onSelect, onSelectBar }: Props) {
  const painting = useRef(false);
  const mode = useRef<PaintMode>("add");
  const lastKey = useRef("");
  const columns = columnsFor(doc.song, doc.barCount, step);
  const taken = useMemo(() => occupancy(doc.song.notes, step), [doc.song.notes, step]);
  const perBeat = stepsPerBeat(doc.song, step);
  const selectedTick = selection ? quantizeTick(selection.tick, step) : null;

  function paintAt(target: EventTarget | null, chooseMode: boolean) {
    const cell = readCell(target);
    if (!cell) return;
    const key = cellKey(cell.lane, cell.tick);
    if (!chooseMode && key === lastKey.current) return;
    lastKey.current = key;
    if (chooseMode) mode.current = taken.get(cellKey(cell.lane, cell.tick)) ? "remove" : "add";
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
            <div key={lane.id} className="lane-label" style={{ color: colorForLane(colors, lane.id) }}>
              <span className="swatch" style={{ background: colorForLane(colors, lane.id) }} />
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
                  {column.ticks.map((tick, index) => (
                    <GridCell
                      key={tick}
                      laneId={lane.id}
                      label={lane.label}
                      color={colorForLane(colors, lane.id, Boolean(taken.get(cellKey(lane.id, tick))?.flags?.open))}
                      tick={tick}
                      note={taken.get(cellKey(lane.id, tick))}
                      beat={perBeat > 0 && index % perBeat === 0}
                      selected={selection?.lane === lane.id && selectedTick === tick}
                      barNumber={column.bar + 1}
                    />
                  ))}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function columnsFor(song: Song, barCount: number, step: number): { bar: number; ticks: number[] }[] {
  const columns = [];
  for (let bar = 0; bar < barCount; bar++) columns.push({ bar, ticks: barTicks(song, bar, step) });
  return columns;
}

const GridCell = memo(function GridCell({
  laneId,
  label,
  color,
  tick,
  note,
  beat,
  selected,
  barNumber,
}: {
  laneId: LaneId;
  label: string;
  color: string;
  tick: number;
  note: SongNote | undefined;
  beat: boolean;
  selected: boolean;
  barNumber: number;
}) {
  return (
    <button
      type="button"
      className={`cell${note ? " on" : ""}${note?.flags?.accent ? " accent" : ""}${note?.flags?.ghost ? " ghost" : ""}${beat ? " beat" : ""}${selected ? " selected" : ""}`}
      style={note ? { background: color } : undefined}
      data-lane={laneId}
      data-tick={tick}
      aria-label={`${label}, compasso ${barNumber}`}
      aria-pressed={Boolean(note)}
    />
  );
});

function readCell(target: EventTarget | null): CellRef | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>("[data-lane][data-tick]");
  if (!el?.dataset.lane || el.dataset.tick == null) return null;
  const tick = Number(el.dataset.tick);
  if (!Number.isFinite(tick)) return null;
  return { lane: el.dataset.lane as LaneId, tick };
}
