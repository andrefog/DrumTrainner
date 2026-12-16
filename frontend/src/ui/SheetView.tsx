import { memo, useEffect, useMemo, useRef, useState } from "react";
import { SHEET_STEP, isCymbalPiece } from "../pieces/art";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import type { PieceId } from "../types/score";
import {
  barsFromScore,
  layoutSheet,
  sectionCaptions,
  type SheetForm,
  type SheetMeasure,
  type SourceBar,
} from "../notation/compact";
import {
  SHEET_GAP,
  SHEET_MEASURE_W,
  SHEET_STAFF_TOP,
  SHEET_SYSTEM_H,
  measuresPerRow,
  playheadBox,
} from "../notation/geometry";
import type { Score } from "../types/score";
import { CollapseIcon } from "./toolIcons";

type Clock = { currentBeat(): number; beatsPerBar: number };

type Props = {
  score: Score | null;
  form: SheetForm;
  colored: boolean;
  colors: PieceColors;
  /** Pieces that still score. Notes outside this list are drawn faded. */
  enabledPieces: readonly string[];
  looping: boolean;
  clock: Clock;
  selection: { start: number; end: number } | null;
  collapseLabel: string;
  onForm: (form: SheetForm) => void;
  onSelect: (start: number, end: number) => void;
  onCollapse: () => void;
};

export const SheetView = memo(function SheetView({ score, form, colored, colors, enabledPieces, looping, clock, selection, collapseLabel, onForm, onSelect, onCollapse }: Props) {
  const bars = useMemo(() => (score ? barsFromScore(score) : []), [score]);
  const enabled = useMemo(() => new Set(enabledPieces), [enabledPieces]);
  const layout = useMemo(() => layoutSheet(bars, form), [bars, form]);
  const captions = useMemo(() => sectionCaptions(layout.measures), [layout]);
  const beats = score?.timeSignature[0] || 4;
  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const [perRow, setPerRow] = useState(4);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const apply = () => {
      const next = measuresPerRow(el.clientWidth);
      setPerRow((prev) => (prev === next ? prev : next));
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const head = headRef.current;
    const scroller = scrollRef.current;
    if (!head || !scroller || layout.measures.length === 0) return;
    head.style.height = `${playheadBox(0, 0, beats, perRow).h}px`;
    let frame = 0;
    let lastRow = -1;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const beat = clock.currentBeat();
      const span = Math.max(1, beats);
      let bar = Math.floor(beat / span);
      const count = bars.length;
      if (count <= 0) return;
      if (looping) bar = ((bar % count) + count) % count;
      else bar = Math.min(count - 1, Math.max(0, bar));
      const measure = layout.barToMeasure[bar] ?? 0;
      const beatInBar = ((beat % span) + span) % span;
      const box = playheadBox(measure, beatInBar, span, perRow);
      head.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
      if (box.row === lastRow) return;
      lastRow = box.row;
      const top = box.row * SHEET_SYSTEM_H;
      const view = scroller.clientHeight;
      const current = scroller.scrollTop;
      if (top < current + 4 || top + SHEET_SYSTEM_H > current + view - 4) {
        scroller.scrollTop = Math.max(0, top - 4);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [bars.length, beats, clock, layout, looping, perRow]);

  const drag = useRef<number | null>(null);
  const rows: SheetMeasure[][] = [];
  for (let index = 0; index < layout.measures.length; index += perRow) {
    rows.push(layout.measures.slice(index, index + perRow));
  }

  function barFrom(event: { target: EventTarget | null }) {
    const node = (event.target as Element | null)?.closest?.("[data-bar]");
    const raw = node?.getAttribute("data-bar");
    if (raw == null) return null;
    const bar = Number(raw);
    return Number.isInteger(bar) ? bar : null;
  }

  return (
    <div className="sheet" data-sheet-form={form}>
      <div className="sheet-form">
        <button type="button" className="sheet-collapse" aria-label={collapseLabel} title={collapseLabel} onClick={onCollapse}>
          <CollapseIcon />
        </button>
        <div className="sheet-form-modes" role="group" aria-label="Forma da partitura">
          <button type="button" aria-pressed={form === "compact"} onClick={() => onForm("compact")}>
            Compacta
          </button>
          <button type="button" aria-pressed={form === "expanded"} onClick={() => onForm("expanded")}>
            Completa
          </button>
        </div>
      </div>
      <div
        className="sheet-scroll"
        ref={scrollRef}
        onPointerDown={(event) => {
          const bar = barFrom(event);
          if (bar == null) return;
          drag.current = bar;
          onSelect(bar, bar);
        }}
        onPointerMove={(event) => {
          if (drag.current == null) return;
          const bar = barFrom(event);
          if (bar == null) return;
          onSelect(drag.current, bar);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <div className="sheet-page" style={{ width: perRow * SHEET_MEASURE_W }}>
          {rows.map((row, rowIndex) => (
            <div className="sheet-system" key={rowIndex} style={{ height: SHEET_SYSTEM_H }}>
              {row.map((measure, column) => {
                const index = rowIndex * perRow + column;
                const selected = selection != null && measure.source >= Math.min(selection.start, selection.end) && measure.source <= Math.max(selection.start, selection.end);
                return (
                  <div key={`${measure.kind}-${measure.source}-${index}`} className={selected ? "sheet-measure is-selected" : "sheet-measure"} data-bar={measure.source}>
                  <Measure
                    measure={measure}
                    bar={bars[measure.source]}
                    caption={captions[index] ?? null}
                    beats={beats}
                    colored={colored}
                    colors={colors}
                    enabled={enabled}
                    clef={column === 0}
                  />
                  </div>
                );
              })}
            </div>
          ))}
          <div className="sheet-playhead" ref={headRef} data-playhead="" />
        </div>
      </div>
    </div>
  );
});

function Measure({
  measure,
  bar,
  caption,
  beats,
  colored,
  colors,
  enabled,
  clef,
}: {
  measure: SheetMeasure;
  bar: SourceBar | undefined;
  colors: PieceColors;
  caption: string | null;
  beats: number;
  colored: boolean;
  enabled: ReadonlySet<string>;
  clef: boolean;
}) {
  const ink = "var(--sheet-ink)";
  return (
    <svg className="sheet-measure" viewBox={`0 0 ${SHEET_MEASURE_W} ${SHEET_SYSTEM_H}`} width={SHEET_MEASURE_W} height={SHEET_SYSTEM_H}>
      {caption ? (
        <text x="8" y="16" fontSize="13" fontWeight="800" fill="var(--accent)">
          {caption}
        </text>
      ) : null}
      <Bracket measure={measure} />
      {Array.from({ length: 5 }, (_, line) => (
        <line
          key={line}
          x1="8"
          x2={SHEET_MEASURE_W - 6}
          y1={SHEET_STAFF_TOP + line * SHEET_GAP}
          y2={SHEET_STAFF_TOP + line * SHEET_GAP}
          stroke={ink}
          strokeWidth="1.2"
        />
      ))}
      <line x1={SHEET_MEASURE_W - 4} y1={SHEET_STAFF_TOP - 2} x2={SHEET_MEASURE_W - 4} y2={SHEET_STAFF_TOP + 4 * SHEET_GAP + 2} stroke={ink} strokeWidth="1.6" />
      {clef ? <Clef /> : null}
      {measure.kind === "simile" ? (
        <text x={SHEET_MEASURE_W / 2} y={SHEET_STAFF_TOP + SHEET_GAP * 2} textAnchor="middle" dominantBaseline="middle" fontSize="32" fontWeight="800" fill={ink}>
          %
        </text>
      ) : (
        bar?.notes.map((note, index) => (
          <SheetNoteGlyph
            key={`${note.piece}-${note.t}-${index}`}
            piece={note.piece}
            t={note.t}
            beats={beats}
            color={colored ? (colors[note.piece as PieceId] ?? DEFAULT_COLORS[note.piece as PieceId] ?? ink) : ink}
            dimmed={!enabled.has(note.piece)}
          />
        ))
      )}
    </svg>
  );
}

function Clef() {
  const top = SHEET_STAFF_TOP;
  const bot = SHEET_STAFF_TOP + 4 * SHEET_GAP;
  return (
    <g fill="var(--sheet-ink)">
      <rect x="8" y={top} width="3.5" height={bot - top} />
      <rect x="14" y={top} width="3.5" height={bot - top} />
    </g>
  );
}

function Bracket({ measure }: { measure: SheetMeasure }) {
  if (!measure.repeatStart && !measure.repeatEnd) return null;
  const y = 34;
  const x1 = measure.repeatStart ? 12 : 0;
  const x2 = measure.repeatEnd ? SHEET_MEASURE_W - 12 : SHEET_MEASURE_W;
  const startHook = measure.repeatStart ? `M${x1} ${y + 8} V${y}` : `M${x1} ${y}`;
  const endHook = measure.repeatEnd ? `V${y + 8}` : "";
  return (
    <g>
      <path d={`${startHook} H${x2} ${endHook}`} fill="none" stroke="var(--sheet-ink)" strokeWidth="1.7" />
      {measure.repeatText ? (
        <text x={SHEET_MEASURE_W / 2} y="30" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--accent)">
          {measure.repeatText}
        </text>
      ) : null}
    </g>
  );
}

function SheetNoteGlyph({ piece, t, beats, color, dimmed }: { piece: string; t: number; beats: number; color: string; dimmed: boolean }) {
  const step = SHEET_STEP[piece] ?? 2;
  const left = 26;
  const right = SHEET_MEASURE_W - 16;
  const span = Math.max(1, beats);
  const x = left + (Math.min(span, Math.max(0, t)) / span) * (right - left);
  const y = SHEET_STAFF_TOP + step * SHEET_GAP;
  const cymbal = isCymbalPiece(piece);
  const stemDown = piece === "kick" || step < 2;
  const stemX = x + (stemDown ? -6 : 6);
  const stemY = y + (stemDown ? SHEET_GAP * 2.2 : -SHEET_GAP * 2.2);
  return (
    <g className={dimmed ? "sheet-note is-off" : "sheet-note"}>
      <Ledgers step={step} x={x} />
      {cymbal ? (
        <path d={`M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      ) : (
        <ellipse cx={x} cy={y} rx="6.2" ry="4.6" fill={color} />
      )}
      <line x1={stemX} y1={y} x2={stemX} y2={stemY} stroke={color} strokeWidth="1.5" />
      {piece === "hihat_open" ? <circle cx={x} cy={y - 12} r="3.2" fill="none" stroke={color} strokeWidth="1.5" /> : null}
      {piece === "crash" ? <line x1={x - 8} y1={y - 13} x2={x + 8} y2={y - 16} stroke={color} strokeWidth="1.6" /> : null}
    </g>
  );
}

function Ledgers({ step, x }: { step: number; x: number }) {
  const lines: number[] = [];
  if (step <= -1) for (let value = -1; value >= Math.floor(step); value -= 1) lines.push(value);
  if (step >= 5) for (let value = 5; value <= Math.ceil(step); value += 1) lines.push(value);
  return (
    <g stroke="var(--sheet-ink)" strokeWidth="1.2">
      {lines.map((value) => (
        <line key={value} x1={x - 10} x2={x + 10} y1={SHEET_STAFF_TOP + value * SHEET_GAP} y2={SHEET_STAFF_TOP + value * SHEET_GAP} />
      ))}
    </g>
  );
}
