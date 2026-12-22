import { memo, useEffect, useMemo, useRef, useState } from "react";
import { SHEET_STEP, isCymbalPiece } from "../pieces/art";
import { DEFAULT_COLORS, type PieceColors } from "../pieces/colors";
import type { PieceId } from "../types/score";
import {
  barsFromScore,
  layoutSheet,
  measureEndBars,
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
  noteX,
  playheadBox,
} from "../notation/geometry";
import { groupBeamsByBeat, type BeamableNote } from "../notation/beamGroups";
import { computeFlamGraceGeometry } from "../notation/flamGeometry";
import { formatHandLabel, HAND_VISUAL_COLORS, isFootPiece, resolveDisplayHand } from "../notation/sticking";
import type { ExperienceMode, ThemeId } from "../theme/themes";
import type { Hand, Score } from "../types/score";
import { CollapsePanelIcon, CompactStaffIcon, ExpandedStaffIcon } from "./toolIcons";

type Clock = {
  currentBeat(): number;
  projectedBeat?(): number;
  beatsPerBar: number;
  silentBeforeBeat?: number | null;
};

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
  experienceMode?: ExperienceMode;
  theme?: ThemeId;
  showSticking?: boolean;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  canTrain?: boolean;
  onTrain?: () => void;
  onForm: (form: SheetForm) => void;
  onSelect: (start: number, end: number) => void;
  onSeek?: (bar: number, keepSelection?: boolean) => void;
  onCollapse: () => void;
  /** Hide sheet chrome when the staff is embedded as an editor navigator. */
  embedded?: boolean;
  playingBar?: number | null;
};

export const SheetView = memo(function SheetView({
  score,
  form,
  colored,
  colors,
  enabledPieces,
  looping,
  clock,
  selection,
  collapseLabel,
  experienceMode = "adult",
  theme = "studio-light",
  showSticking = true,
  useUniversalStickingNotation = true,
  leftHanded = false,
  canTrain,
  onTrain,
  onForm,
  onSelect,
  onSeek,
  onCollapse,
  embedded = false,
  playingBar = null,
}: Props) {
  const bars = useMemo(() => (score ? barsFromScore(score) : []), [score]);
  const enabled = useMemo(() => new Set(enabledPieces), [enabledPieces]);
  const layout = useMemo(() => layoutSheet(bars, form), [bars, form]);
  const endBars = useMemo(() => measureEndBars(layout), [layout]);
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
      const rawBeat = clock.projectedBeat ? clock.projectedBeat() : clock.currentBeat();
      const beat =
        clock.silentBeforeBeat != null && rawBeat < clock.silentBeforeBeat
          ? clock.silentBeforeBeat
          : rawBeat;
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

  const drag = useRef<{ startMin: number; startMax: number; lastMin: number; lastMax: number; moved: boolean } | null>(null);
  const rows: SheetMeasure[][] = [];
  for (let index = 0; index < layout.measures.length; index += perRow) {
    rows.push(layout.measures.slice(index, index + perRow));
  }

  function barRangeFrom(event: { target: EventTarget | null }): { start: number; end: number } | null {
    const node = (event.target as Element | null)?.closest?.("[data-bar]");
    const rawStart = node?.getAttribute("data-bar");
    if (rawStart == null) return null;
    const start = Number(rawStart);
    if (!Number.isInteger(start)) return null;
    const rawEnd = node?.getAttribute("data-bar-end");
    const end = rawEnd != null && Number.isInteger(Number(rawEnd)) ? Number(rawEnd) : start;
    return { start, end: Math.max(start, end) };
  }

  function selectSectionAt(barIndex: number) {
    const name = bars[barIndex]?.section;
    if (!name) return;
    let start = barIndex;
    while (start > 0 && bars[start - 1]?.section === name) start -= 1;
    let end = barIndex;
    while (end + 1 < bars.length && bars[end + 1]?.section === name) end += 1;
    onSelect(start, end);
    onSeek?.(start, true);
  }

  return (
    <div className={`sheet${embedded ? " is-embedded" : ""}`} data-sheet-form={form} data-playing-bar={playingBar ?? ""}>
      {embedded ? null : (
      <div className="sheet-form">
        <button type="button" className="sheet-collapse" aria-label={collapseLabel} title={collapseLabel} onClick={onCollapse}>
          <CollapsePanelIcon />
        </button>
        <div className="sheet-form-actions">
          {canTrain && onTrain ? (
            <button type="button" className="sheet-train-btn" onClick={onTrain}>
              Treinar
            </button>
          ) : null}
          <div className="sheet-form-modes" role="group" aria-label="Forma da partitura">
            <button
              type="button"
              aria-pressed={form === "compact"}
              aria-label="Partitura compacta"
              title="Partitura compacta"
              onClick={() => onForm("compact")}
            >
              <CompactStaffIcon />
            </button>
            <button
              type="button"
              aria-pressed={form === "expanded"}
              aria-label="Partitura completa"
              title="Partitura completa"
              onClick={() => onForm("expanded")}
            >
              <ExpandedStaffIcon />
            </button>
          </div>
        </div>
      </div>
      )}
      <div
        className="sheet-scroll"
        ref={scrollRef}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const captionNode = (event.target as Element | null)?.closest?.("[data-section-bar]");
          if (captionNode) {
            const bar = Number(captionNode.getAttribute("data-section-bar"));
            if (Number.isInteger(bar)) {
              event.stopPropagation();
              selectSectionAt(bar);
            }
            return;
          }
          const range = barRangeFrom(event);
          if (!range) return;
          drag.current = { startMin: range.start, startMax: range.end, lastMin: range.start, lastMax: range.end, moved: false };
        }}
        onPointerMove={(event) => {
          const state = drag.current;
          if (!state) return;
          const range = barRangeFrom(event);
          if (!range || (range.start === state.lastMin && range.end === state.lastMax)) return;
          state.moved = true;
          state.lastMin = range.start;
          state.lastMax = range.end;
          onSelect(Math.min(state.startMin, range.start), Math.max(state.startMax, range.end));
        }}
        onPointerUp={() => {
          const state = drag.current;
          if (!state) return;
          drag.current = null;
          if (state.moved) {
            const from = Math.min(state.startMin, state.lastMin);
            const to = Math.max(state.startMax, state.lastMax);
            onSelect(from, to);
            onSeek?.(from, true);
          } else {
            const alreadySelectedSameBar =
              selection != null &&
              Math.min(selection.start, selection.end) === state.startMin &&
              Math.max(selection.start, selection.end) === state.startMax;
            if (alreadySelectedSameBar) {
              onSeek?.(state.startMin, false);
            } else {
              onSelect(state.startMin, state.startMax);
              onSeek?.(state.startMin, true);
            }
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <div className="sheet-page" style={{ width: perRow * SHEET_MEASURE_W }}>
          {rows.map((row, rowIndex) => (
            <div className="sheet-system" key={rowIndex} style={{ height: SHEET_SYSTEM_H }}>
              {row.map((measure, column) => {
                const index = rowIndex * perRow + column;
                const mStart = measure.source;
                const mEnd = endBars[index] ?? mStart;
                const selected =
                  selection != null &&
                  mEnd >= Math.min(selection.start, selection.end) &&
                  mStart <= Math.max(selection.start, selection.end);
                const playing = playingBar != null && playingBar >= mStart && playingBar <= mEnd;
                return (
                  <div
                    key={`${measure.source}-${index}`}
                    className={`sheet-measure${selected ? " is-selected" : ""}${playing ? " is-playing" : ""}`}
                    data-bar={mStart}
                    data-bar-end={mEnd}
                    data-repeat-start={measure.repeatStart ? "1" : undefined}
                    data-repeat-end={measure.repeatEnd ? "1" : undefined}
                    data-repeat-count={measure.repeatCount ?? undefined}
                  >
                  <Measure
                    measure={measure}
                    bar={bars[measure.source]}
                    caption={captions[index] ?? null}
                    beats={beats}
                    colored={colored}
                    colors={colors}
                    enabled={enabled}
                    clef={column === 0}
                    experienceMode={experienceMode}
                    theme={theme}
                    showSticking={showSticking}
                    useUniversalStickingNotation={useUniversalStickingNotation}
                    leftHanded={leftHanded}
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
  experienceMode,
  showSticking,
  useUniversalStickingNotation,
  leftHanded,
}: {
  measure: SheetMeasure;
  bar: SourceBar | undefined;
  colors: PieceColors;
  caption: string | null;
  beats: number;
  colored: boolean;
  enabled: ReadonlySet<string>;
  clef: boolean;
  experienceMode: ExperienceMode;
  theme: ThemeId;
  showSticking: boolean;
  useUniversalStickingNotation: boolean;
  leftHanded: boolean;
}) {
  const ink = "var(--sheet-ink)";
  const staffTop = SHEET_STAFF_TOP;
  const staffBot = SHEET_STAFF_TOP + 4 * SHEET_GAP;
  const stickingMarks = showSticking ? buildSheetStickingMarks(bar?.notes ?? [], beats) : [];
  const isKids = experienceMode === "kids";
  const beamNotes: BeamableNote[] = (bar?.notes ?? []).map((note) => {
    const step = SHEET_STEP[note.piece] ?? 2;
    const x = noteX(note.t, beats);
    const y = SHEET_STAFF_TOP + step * SHEET_GAP;
    const stemDown = note.piece === "kick" || step < 2;
    return {
      t: note.t,
      voice: note.piece,
      x,
      stemX: x + (stemDown ? -6 : 6),
      stemTop: y + (stemDown ? SHEET_GAP * 2.2 : -SHEET_GAP * 2.2),
      stemDown,
    };
  });
  const beams = groupBeamsByBeat(beamNotes, beats);
  return (
    <svg className="sheet-measure" viewBox={`0 0 ${SHEET_MEASURE_W} ${SHEET_SYSTEM_H}`} width={SHEET_MEASURE_W} height={SHEET_SYSTEM_H}>
      {caption ? (
        <text
          x="8"
          y="18"
          fontSize="13"
          fontWeight="800"
          fill="var(--accent)"
          data-section-bar={measure.source}
          style={{ cursor: "pointer" }}
        >
          {caption}
        </text>
      ) : null}
      {Array.from({ length: 5 }, (_, line) => (
        <line
          key={line}
          x1={clef ? 4 : 0}
          x2={SHEET_MEASURE_W - 3}
          y1={staffTop + line * SHEET_GAP}
          y2={staffTop + line * SHEET_GAP}
          stroke={ink}
          strokeWidth="1.2"
        />
      ))}
      {clef ? <Clef /> : null}
      {measure.repeatStart ? <RepeatStartBar clef={clef} /> : null}
      {measure.repeatEnd ? (
        <RepeatEndBar label={measure.repeatText} />
      ) : (
        <line x1={SHEET_MEASURE_W - 3} y1={staffTop - 1} x2={SHEET_MEASURE_W - 3} y2={staffBot + 1} stroke={ink} strokeWidth="1.6" />
      )}
      {bar?.notes.map((note, index) => (
        <SheetNoteGlyph
          key={`${note.piece}-${note.t}-${index}`}
          piece={note.piece}
          t={note.t}
          beats={beats}
          color={colored ? (colors[note.piece as PieceId] ?? DEFAULT_COLORS[note.piece as PieceId] ?? ink) : ink}
          dimmed={!enabled.has(note.piece)}
          flam={Boolean(note.graceHand) && note.piece !== "kick"}
        />
      ))}
      {beams.map((group) => {
        const first = group.notes[0];
        const last = group.notes[group.notes.length - 1];
        if (!first || !last) return null;
        const color = colored
          ? (colors[group.voice as PieceId] ?? DEFAULT_COLORS[group.voice as PieceId] ?? ink)
          : ink;
        const offset = first.stemDown ? -3.4 : 3.4;
        return (
          <g key={`beam-${group.voice}-${group.beat}`} className="sheet-beam">
            <line x1={first.stemX} y1={first.stemTop} x2={last.stemX} y2={last.stemTop} stroke={color} strokeWidth="3.1" strokeLinecap="butt" />
            {group.levels === 2 ? (
              <line x1={first.stemX} y1={first.stemTop + offset} x2={last.stemX} y2={last.stemTop + offset} stroke={color} strokeWidth="3.1" strokeLinecap="butt" />
            ) : null}
          </g>
        );
      })}
      {stickingMarks.map((mark, idx) => {
        const displayHand = resolveDisplayHand(mark.hand, leftHanded);
        const label = formatHandLabel(mark.hand, { useUniversalNotation: useUniversalStickingNotation, leftHanded });
        const hc = HAND_VISUAL_COLORS[displayHand];
        const y = mark.row === 0 ? 28 : 40;
        return (
          <g
            key={`hand-${mark.x.toFixed(1)}-${mark.row}-${idx}`}
            className={`sheet-hand-mark${mark.isAuto ? " is-auto" : ""}`}
            opacity={mark.isAuto ? 0.78 : 1}
          >
            {isKids ? (
              <>
                <rect
                  x={mark.x - 7}
                  y={y - 9.5}
                  width={14}
                  height={12.5}
                  rx={4}
                  fill={hc.bg}
                  stroke={mark.isAuto ? "#ffffff" : hc.border}
                  strokeWidth={1.1}
                  strokeDasharray={mark.isAuto ? "2 1.5" : undefined}
                />
                <text
                  x={mark.x}
                  y={y}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="900"
                  fill="#ffffff"
                >
                  {label}
                </text>
              </>
            ) : (
              <text
                x={mark.x}
                y={y}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="800"
                fontStyle={mark.isAuto ? "italic" : undefined}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                fill={mark.hand === "R" ? hc.bg : hc.border}
              >
                {label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

type SheetStickingMark = { x: number; hand: Hand; row: 0 | 1; isAuto: boolean };

function buildSheetStickingMarks(notes: readonly { piece: string; t: number; hand?: Hand; graceHand?: Hand; stickingOrigin?: "explicit" | "auto" }[], beats: number): SheetStickingMark[] {
  const handNotes = notes.filter((n): n is typeof n & { hand: Hand } => n.hand != null && !isFootPiece(n.piece));
  if (handNotes.length === 0) return [];
  const hasGracePairs = handNotes.some((n) => n.graceHand != null);
  const filtered = hasGracePairs ? handNotes.filter((n) => n.graceHand != null) : handNotes;

  const bySlot = new Map<number, typeof filtered>();
  for (const n of filtered) {
    const key = Math.round(n.t * 48);
    const list = bySlot.get(key);
    if (list) list.push(n);
    else bySlot.set(key, [n]);
  }

  const marks: SheetStickingMark[] = [];
  for (const group of bySlot.values()) {
    // Keep highest piece (cymbal) on row 0 and lower piece (snare) on row 1, avoiding duplicate letters at the same beat
    const sorted = [...group].sort((a, b) => (SHEET_STEP[a.piece] ?? 2) - (SHEET_STEP[b.piece] ?? 2));
    const seen = new Set<Hand>();
    let row: 0 | 1 = 0;
    for (const n of sorted) {
      if (seen.has(n.hand)) continue;
      seen.add(n.hand);
      marks.push({
        x: noteX(n.t, beats),
        hand: n.hand,
        row,
        isAuto: n.stickingOrigin === "auto",
      });
      if (row === 0) row = 1;
      else break;
    }
  }
  return marks;
}

function Clef() {
  const top = SHEET_STAFF_TOP;
  const bot = SHEET_STAFF_TOP + 4 * SHEET_GAP;
  return (
    <g fill="var(--sheet-ink)">
      <rect x="4" y={top} width="3" height={bot - top} />
      <rect x="9.5" y={top} width="3" height={bot - top} />
    </g>
  );
}

/** Opening musical repeat barline (‖:) — thick bar, thin bar, and two dots in staff spaces 2 & 3. */
function RepeatStartBar({ clef }: { clef: boolean }) {
  const top = SHEET_STAFF_TOP;
  const bot = SHEET_STAFF_TOP + 4 * SHEET_GAP;
  const x = clef ? 16 : 3;
  const dotY1 = top + 1.5 * SHEET_GAP;
  const dotY2 = top + 2.5 * SHEET_GAP;
  return (
    <g fill="var(--sheet-ink)" stroke="var(--sheet-ink)">
      <rect x={x} y={top - 1} width="4" height={bot - top + 2} stroke="none" />
      <line x1={x + 6.5} y1={top - 1} x2={x + 6.5} y2={bot + 1} strokeWidth="1.6" />
      <circle cx={x + 11.2} cy={dotY1} r="2.2" stroke="none" />
      <circle cx={x + 11.2} cy={dotY2} r="2.2" stroke="none" />
    </g>
  );
}

/** Closing musical repeat barline (:‖) with Nx engraving directly above. */
function RepeatEndBar({ label }: { label: string | null }) {
  const top = SHEET_STAFF_TOP;
  const bot = SHEET_STAFF_TOP + 4 * SHEET_GAP;
  const dotY1 = top + 1.5 * SHEET_GAP;
  const dotY2 = top + 2.5 * SHEET_GAP;
  return (
    <g>
      <g fill="var(--sheet-ink)" stroke="var(--sheet-ink)">
        <circle cx={SHEET_MEASURE_W - 15.2} cy={dotY1} r="2.2" stroke="none" />
        <circle cx={SHEET_MEASURE_W - 15.2} cy={dotY2} r="2.2" stroke="none" />
        <line x1={SHEET_MEASURE_W - 10.5} y1={top - 1} x2={SHEET_MEASURE_W - 10.5} y2={bot + 1} strokeWidth="1.6" />
        <rect x={SHEET_MEASURE_W - 7} y={top - 1} width="4" height={bot - top + 2} stroke="none" />
      </g>
      {label ? (
        <text
          x={SHEET_MEASURE_W - 4}
          y={top - 10}
          textAnchor="end"
          fontSize="14"
          fontWeight="900"
          fill="var(--accent)"
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

function SheetNoteGlyph({
  piece,
  t,
  beats,
  color,
  dimmed,
  flam = false,
}: {
  piece: string;
  t: number;
  beats: number;
  color: string;
  dimmed: boolean;
  flam?: boolean;
}) {
  const step = SHEET_STEP[piece] ?? 2;
  const x = noteX(t, beats);
  const y = SHEET_STAFF_TOP + step * SHEET_GAP;
  const cymbal = isCymbalPiece(piece);
  const stemDown = piece === "kick" || step < 2;
  const stemX = x + (stemDown ? -6 : 6);
  const stemY = y + (stemDown ? SHEET_GAP * 2.2 : -SHEET_GAP * 2.2);
  const flamGeom = flam ? computeFlamGraceGeometry(x, y, 6.2, { stemHeight: SHEET_GAP * 2.05 }) : null;
  return (
    <g className={dimmed ? "sheet-note is-off" : "sheet-note"} data-flam={flam ? "1" : undefined}>
      <Ledgers step={step} x={x} />
      {flamGeom ? (
        <g className="sheet-flam" data-flam-grace="1">
          {cymbal ? (
            <path
              d={`M${flamGeom.graceX - flamGeom.graceRx} ${flamGeom.graceY - flamGeom.graceRx} L${flamGeom.graceX + flamGeom.graceRx} ${flamGeom.graceY + flamGeom.graceRx} M${flamGeom.graceX + flamGeom.graceRx} ${flamGeom.graceY - flamGeom.graceRx} L${flamGeom.graceX - flamGeom.graceRx} ${flamGeom.graceY + flamGeom.graceRx}`}
              stroke={color}
              strokeWidth="1.5"
              fill="none"
              strokeLinecap="round"
            />
          ) : (
            <ellipse cx={flamGeom.graceX} cy={flamGeom.graceY} rx={flamGeom.graceRx} ry={flamGeom.graceRy} fill={color} />
          )}
          <line x1={flamGeom.stemX} y1={flamGeom.stemBottom} x2={flamGeom.stemX} y2={flamGeom.stemTop} stroke={color} strokeWidth="1.15" />
          <path
            d={`M${flamGeom.flag.x} ${flamGeom.flag.y} Q${flamGeom.flag.cx} ${flamGeom.flag.cy} ${flamGeom.flag.tipX} ${flamGeom.flag.tipY}`}
            fill="none"
            stroke={color}
            strokeWidth="1.15"
          />
          <line
            className="sheet-flam-slash"
            x1={flamGeom.slash.x1}
            y1={flamGeom.slash.y1}
            x2={flamGeom.slash.x2}
            y2={flamGeom.slash.y2}
            stroke={color}
            strokeWidth="1.6"
          />
          <path
            className="sheet-flam-slur"
            d={`M${flamGeom.slur.x1} ${flamGeom.slur.y1} Q${flamGeom.slur.cx} ${flamGeom.slur.cy} ${flamGeom.slur.x2} ${flamGeom.slur.y2}`}
            fill="none"
            stroke={color}
            strokeWidth="1.15"
          />
        </g>
      ) : null}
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
