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
  computeBottomStripGeometry,
  computeBottomStripPlayhead,
} from "../notation/bottomSheetLayout";
import {
  SHEET_GAP,
  SHEET_MEASURE_W,
  SHEET_STAFF_TOP,
  SHEET_STICKING_Y_ROW0,
  SHEET_STICKING_Y_ROW1,
  SHEET_SYSTEM_H,
  buildSheetStickingMarks,
  measuresPerRow,
  noteX,
  playheadBox,
  sheetNoteStemAnchor,
} from "../notation/geometry";
import { beatInMeasureFromX, decideSheetClickAction } from "../notation/sheetSeek";
import type { BottomSheetFlow } from "../prefs/uiPrefs";
import { groupBeamsByBeat, type BeamableNote } from "../notation/beamGroups";
import { computeFlamGraceGeometry, scoreMeasureWidth } from "../notation/flamGeometry";
import { formatHandLabel, HAND_VISUAL_COLORS, resolveDisplayHand } from "../notation/sticking";
import type { ExperienceMode, ThemeId } from "../theme/themes";
import type { Score } from "../types/score";
import {
  BottomStaffPanelIcon,
  CollapsePanelIcon,
  CompactStaffIcon,
  ExpandedStaffIcon,
  PencilIcon,
} from "./toolIcons";

type Clock = {
  currentBeat(): number;
  effectiveBeat?(): number;
  projectedBeat?(): number;
  projectedEffectiveBeat?(): number;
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
  onEditInStudio?: () => void;
  /** Optional handler to move the side sheet to the bottom dock. */
  onDockBottom?: () => void;
  /** Lean bottom-dock presentation (Practice Mode style): single horizontal strip, no vertical scroll. */
  leanBottom?: boolean;
  /** Bottom-dock strip flow mode: continuous rolling vs. fixed paged-line. */
  bottomFlow?: BottomSheetFlow;
  onForm: (form: SheetForm) => void;
  onSelect: (start: number, end: number) => void;
  onSeek?: (bar: number, keepSelection?: boolean, beatInBar?: number) => void;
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
  onEditInStudio,
  onDockBottom,
  leanBottom = false,
  bottomFlow = "rolling",
  onForm,
  onSelect,
  onSeek,
  onCollapse,
  embedded = false,
  playingBar = null,
}: Props) {
  const effectiveForm: SheetForm = leanBottom ? "expanded" : form;
  const bars = useMemo(() => (score ? barsFromScore(score) : []), [score]);
  const enabled = useMemo(() => new Set(enabledPieces), [enabledPieces]);
  const layout = useMemo(() => layoutSheet(bars, effectiveForm), [bars, effectiveForm]);
  const endBars = useMemo(() => measureEndBars(layout), [layout]);
  const captions = useMemo(() => sectionCaptions(layout.measures), [layout]);
  const beats = score?.timeSignature[0] || 4;
  const measureW = useMemo(() => scoreMeasureWidth(bars, beats, SHEET_MEASURE_W), [bars, beats]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stripTrackRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const lastSeekedBarRef = useRef<number | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: measureW * 4, h: SHEET_SYSTEM_H + 16 });
  const viewportW = viewportSize.w;
  const viewportH = viewportSize.h;
  const perRow = measuresPerRow(viewportW, measureW);
  const renderedMeasureW = perRow === 1 && viewportW > 0 && viewportW < measureW ? viewportW : measureW;
  const scale = measureW > 0 ? renderedMeasureW / measureW : 1;
  const systemH = Math.round(SHEET_SYSTEM_H * scale);
  const bottomGeom = useMemo(
    () =>
      computeBottomStripGeometry({
        viewportW,
        viewportH,
        baseMeasureW: measureW,
        baseSystemH: SHEET_SYSTEM_H,
        totalMeasures: layout.measures.length,
        mode: bottomFlow,
      }),
    [bottomFlow, layout.measures.length, measureW, viewportH, viewportW],
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const apply = () => {
      const nextW = el.clientWidth;
      const nextH = el.clientHeight;
      if (nextW > 0) {
        setViewportSize((prev) =>
          prev.w === nextW && prev.h === (nextH > 0 ? nextH : prev.h)
            ? prev
            : { w: nextW, h: nextH > 0 ? nextH : prev.h },
        );
      }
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

    if (leanBottom) {
      const track = stripTrackRef.current;
      head.style.height = `${Math.max(48, bottomGeom.systemH - 12)}px`;
      let frame = 0;
      const tick = () => {
        frame = requestAnimationFrame(tick);
        const rawBeat = clock.projectedEffectiveBeat
          ? clock.projectedEffectiveBeat()
          : clock.effectiveBeat
            ? clock.effectiveBeat()
            : clock.projectedBeat
              ? clock.projectedBeat()
              : clock.currentBeat();
        const beat =
          clock.silentBeforeBeat != null && rawBeat < clock.silentBeforeBeat
            ? clock.silentBeforeBeat
            : rawBeat;
        const span = Math.max(1, beats);
        const count = bars.length;
        if (count <= 0) return;
        let bar = 0;
        let beatInBar = 0;
        if (beat >= 0) {
          bar = Math.floor(beat / span);
          if (looping) bar = ((bar % count) + count) % count;
          else bar = Math.min(count - 1, Math.max(0, bar));
          beatInBar = ((beat % span) + span) % span;
        }
        const measure = layout.barToMeasure[bar] ?? 0;
        const noteOffsetX = noteX(beatInBar, span, measureW) * bottomGeom.scale;
        const pos = computeBottomStripPlayhead({
          mode: bottomFlow,
          measureIndex: measure,
          noteOffsetX,
          measureW: bottomGeom.measureW,
          measuresPerPage: bottomGeom.measuresPerPage,
          viewportW,
        });
        if (track) {
          track.style.transform = `translate3d(${pos.trackTranslateX.toFixed(2)}px, 0, 0)`;
        }
        head.style.transform = `translate3d(${pos.playheadX.toFixed(2)}px, 6px, 0)`;
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    }

    head.style.height = `${playheadBox(0, 0, beats, perRow, measureW, renderedMeasureW).h}px`;
    let frame = 0;
    let lastRow = -1;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const rawBeat = clock.projectedEffectiveBeat
        ? clock.projectedEffectiveBeat()
        : clock.effectiveBeat
          ? clock.effectiveBeat()
          : clock.projectedBeat
            ? clock.projectedBeat()
            : clock.currentBeat();
      const beat =
        clock.silentBeforeBeat != null && rawBeat < clock.silentBeforeBeat
          ? clock.silentBeforeBeat
          : rawBeat;
      const span = Math.max(1, beats);
      const count = bars.length;
      if (count <= 0) return;
      let bar = 0;
      let beatInBar = 0;
      if (beat >= 0) {
        bar = Math.floor(beat / span);
        if (looping) bar = ((bar % count) + count) % count;
        else bar = Math.min(count - 1, Math.max(0, bar));
        beatInBar = ((beat % span) + span) % span;
      }
      const measure = layout.barToMeasure[bar] ?? 0;
      const box = playheadBox(measure, beatInBar, span, perRow, measureW, renderedMeasureW);
      head.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
      if (box.row === lastRow) return;
      lastRow = box.row;
      const top = box.row * systemH;
      const view = scroller.clientHeight;
      const current = scroller.scrollTop;
      if (top < current + 4 || top + systemH > current + view - 4) {
        scroller.scrollTop = Math.max(0, top - 4);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    bars.length,
    beats,
    bottomFlow,
    bottomGeom.measureW,
    bottomGeom.measuresPerPage,
    bottomGeom.scale,
    bottomGeom.systemH,
    clock,
    layout,
    leanBottom,
    looping,
    measureW,
    perRow,
    renderedMeasureW,
    systemH,
    viewportW,
  ]);

  const drag = useRef<{
    startMin: number;
    startMax: number;
    lastMin: number;
    lastMax: number;
    clickBeatInBar: number;
    moved: boolean;
  } | null>(null);
  const rows: SheetMeasure[][] = [];
  for (let index = 0; index < layout.measures.length; index += perRow) {
    rows.push(layout.measures.slice(index, index + perRow));
  }

  function barRangeFrom(event: { target: EventTarget | null }): { start: number; end: number; node: Element } | null {
    const node = (event.target as Element | null)?.closest?.("[data-bar]");
    const rawStart = node?.getAttribute("data-bar");
    if (!node || rawStart == null) return null;
    const start = Number(rawStart);
    if (!Number.isInteger(start)) return null;
    const rawEnd = node.getAttribute("data-bar-end");
    const end = rawEnd != null && Number.isInteger(Number(rawEnd)) ? Number(rawEnd) : start;
    return { start, end: Math.max(start, end), node };
  }

  function clickBeatFrom(clientX: number, node: Element, barIndex: number): number {
    const rect = node.getBoundingClientRect();
    const localX = clientX - rect.left;
    const noteBeats = bars[barIndex]?.notes.map((n) => n.t);
    return beatInMeasureFromX(localX, rect.width || renderedMeasureW, measureW, beats, noteBeats);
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

  const hideChrome = embedded || leanBottom;
  const effectiveSelection = leanBottom ? null : selection;

  return (
    <div
      className={`sheet${embedded ? " is-embedded" : ""}${leanBottom ? ` is-lean-bottom is-flow-${bottomFlow}` : ""}`}
      data-sheet-form={effectiveForm}
      data-bottom-flow={leanBottom ? bottomFlow : undefined}
      data-playing-bar={playingBar ?? ""}
    >
      {hideChrome ? null : (
      <div className="sheet-form">
        <div className="sheet-form-left">
          <button type="button" className="sheet-collapse" aria-label={collapseLabel} title={collapseLabel} onClick={onCollapse}>
            <CollapsePanelIcon />
          </button>
          {onDockBottom ? (
            <button
              type="button"
              className="sheet-dock-bottom-btn"
              aria-label="Mover partitura para baixo"
              title="Mover partitura para baixo"
              onClick={onDockBottom}
            >
              <BottomStaffPanelIcon />
            </button>
          ) : null}
        </div>
        <div className="sheet-form-actions">
          {canTrain && onTrain ? (
            <button type="button" className="sheet-train-btn" onClick={onTrain}>
              Treinar
            </button>
          ) : null}
          {onEditInStudio ? (
            <button
              type="button"
              className="sheet-edit-btn icon-action-btn"
              aria-label="Editar no Estúdio"
              title="Editar no Estúdio"
              onClick={onEditInStudio}
            >
              <PencilIcon />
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
      {leanBottom ? (
        <div
          className={`sheet-scroll is-strip is-flow-${bottomFlow}`}
          ref={scrollRef}
          data-strip-layout="horizontal"
        >
          <div
            className="sheet-strip-track"
            ref={stripTrackRef}
            style={{ width: bottomGeom.trackWidth, height: bottomGeom.systemH }}
          >
            {layout.measures.map((measure, index) => {
              const mStart = measure.source;
              const mEnd = endBars[index] ?? mStart;
              const playing = playingBar != null && playingBar >= mStart && playingBar <= mEnd;
              const showClef =
                index === 0 || (bottomFlow === "paged" && index % bottomGeom.measuresPerPage === 0);
              return (
                <div
                  key={`${measure.source}-${index}`}
                  className={`sheet-measure is-strip-measure${playing ? " is-playing" : ""}`}
                  style={{ width: bottomGeom.measureW, height: bottomGeom.systemH }}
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
                    measureW={measureW}
                    renderedMeasureW={bottomGeom.measureW}
                    renderedSystemH={bottomGeom.systemH}
                    colored={colored}
                    colors={colors}
                    enabled={enabled}
                    clef={showClef}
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
          <div className="sheet-playhead is-strip" ref={headRef} data-playhead="" />
        </div>
      ) : (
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
              lastSeekedBarRef.current = null;
              selectSectionAt(bar);
            }
            return;
          }
          const range = barRangeFrom(event);
          if (!range) return;
          const clickBeatInBar = clickBeatFrom(event.clientX, range.node, range.start);
          drag.current = {
            startMin: range.start,
            startMax: range.end,
            lastMin: range.start,
            lastMax: range.end,
            clickBeatInBar,
            moved: false,
          };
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
            lastSeekedBarRef.current = null;
            const from = Math.min(state.startMin, state.lastMin);
            const to = Math.max(state.startMax, state.lastMax);
            onSelect(from, to);
            onSeek?.(from, true);
            return;
          }
          if (embedded) {
            onSelect(state.startMin, state.startMax);
            onSeek?.(state.startMin, true);
            return;
          }
          const rawBeat = clock.projectedBeat ? clock.projectedBeat() : clock.currentBeat();
          const currentPlayheadBeat =
            clock.silentBeforeBeat != null && rawBeat < clock.silentBeforeBeat
              ? clock.silentBeforeBeat
              : rawBeat;
          const action = decideSheetClickAction({
            clickedStartBar: state.startMin,
            clickedEndBar: state.startMax,
            clickedBeatInBar: state.clickBeatInBar,
            currentPlayheadBeat,
            beatsPerBar: beats,
            lastSeekedBar: lastSeekedBarRef.current,
            selection,
          });
          if (action.kind === "select-bar") {
            lastSeekedBarRef.current = null;
            onSelect(action.start, action.end);
            onSeek?.(action.start, true);
          } else {
            lastSeekedBarRef.current = action.bar;
            onSeek?.(action.bar, false, action.beatInBar);
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <div className="sheet-page" style={{ width: perRow * renderedMeasureW }}>
          {rows.map((row, rowIndex) => (
            <div className="sheet-system" key={rowIndex} style={{ height: systemH }}>
              {row.map((measure, column) => {
                const index = rowIndex * perRow + column;
                const mStart = measure.source;
                const mEnd = endBars[index] ?? mStart;
                const selected =
                  effectiveSelection != null &&
                  mEnd >= Math.min(effectiveSelection.start, effectiveSelection.end) &&
                  mStart <= Math.max(effectiveSelection.start, effectiveSelection.end);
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
                    measureW={measureW}
                    renderedMeasureW={renderedMeasureW}
                    renderedSystemH={systemH}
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
      )}
    </div>
  );
});

function Measure({
  measure,
  bar,
  caption,
  beats,
  measureW,
  renderedMeasureW,
  renderedSystemH,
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
  measureW: number;
  renderedMeasureW: number;
  renderedSystemH: number;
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
  const stickingMarks = showSticking ? buildSheetStickingMarks(bar?.notes ?? [], beats, measureW) : [];
  const isKids = experienceMode === "kids";
  const beamNotes: BeamableNote[] = (bar?.notes ?? []).map((note) => {
    const step = SHEET_STEP[note.piece] ?? 2;
    const x = noteX(note.t, beats, measureW);
    const y = SHEET_STAFF_TOP + step * SHEET_GAP;
    const stem = sheetNoteStemAnchor(note.piece, x, y);
    return {
      t: note.t,
      voice: note.piece,
      x,
      stemX: stem.stemX,
      stemTop: stem.stemEndY,
      stemDown: stem.stemDown,
    };
  });
  const beams = groupBeamsByBeat(beamNotes, beats);
  return (
    <svg
      className="sheet-measure"
      viewBox={`0 0 ${measureW} ${SHEET_SYSTEM_H}`}
      width={renderedMeasureW}
      height={renderedSystemH}
      style={{ width: renderedMeasureW, height: renderedSystemH }}
    >
      {caption ? (
        <text
          x="8"
          y="13"
          fontSize="12.5"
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
          x2={measureW - 3}
          y1={staffTop + line * SHEET_GAP}
          y2={staffTop + line * SHEET_GAP}
          stroke={ink}
          strokeWidth="1.2"
        />
      ))}
      {clef ? <Clef /> : null}
      {measure.repeatStart ? <RepeatStartBar clef={clef} /> : null}
      {measure.repeatEnd ? (
        <RepeatEndBar label={measure.repeatText} measureW={measureW} />
      ) : (
        <line x1={measureW - 3} y1={staffTop - 1} x2={measureW - 3} y2={staffBot + 1} stroke={ink} strokeWidth="1.6" />
      )}
      {bar?.notes.map((note, index) => (
        <SheetNoteGlyph
          key={`${note.piece}-${note.t}-${index}`}
          piece={note.piece}
          t={note.t}
          beats={beats}
          measureW={measureW}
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
        const y = mark.row === 0 ? SHEET_STICKING_Y_ROW0 : SHEET_STICKING_Y_ROW1;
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
function RepeatEndBar({ label, measureW = SHEET_MEASURE_W }: { label: string | null; measureW?: number }) {
  const top = SHEET_STAFF_TOP;
  const bot = SHEET_STAFF_TOP + 4 * SHEET_GAP;
  const dotY1 = top + 1.5 * SHEET_GAP;
  const dotY2 = top + 2.5 * SHEET_GAP;
  return (
    <g>
      <g fill="var(--sheet-ink)" stroke="var(--sheet-ink)">
        <circle cx={measureW - 15.2} cy={dotY1} r="2.2" stroke="none" />
        <circle cx={measureW - 15.2} cy={dotY2} r="2.2" stroke="none" />
        <line x1={measureW - 10.5} y1={top - 1} x2={measureW - 10.5} y2={bot + 1} strokeWidth="1.6" />
        <rect x={measureW - 7} y={top - 1} width="4" height={bot - top + 2} stroke="none" />
      </g>
      {label ? (
        <text
          x={measureW - 4}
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
  measureW = SHEET_MEASURE_W,
  color,
  dimmed,
  flam = false,
}: {
  piece: string;
  t: number;
  beats: number;
  measureW?: number;
  color: string;
  dimmed: boolean;
  flam?: boolean;
}) {
  const step = SHEET_STEP[piece] ?? 2;
  const x = noteX(t, beats, measureW);
  const y = SHEET_STAFF_TOP + step * SHEET_GAP;
  const cymbal = isCymbalPiece(piece);
  const { stemX, stemStartY, stemEndY } = sheetNoteStemAnchor(piece, x, y);
  const flamGeom = flam ? computeFlamGraceGeometry(x, y, cymbal ? 5.5 : 5.8, { cymbal, stemHeight: SHEET_GAP * 1.45 }) : null;
  const graceXHalf = flamGeom ? flamGeom.graceRx * 0.74 : 0;
  return (
    <g className={dimmed ? "sheet-note is-off" : "sheet-note"} data-piece={piece} data-flam={flam ? "1" : undefined}>
      <Ledgers step={step} x={x} />
      {flamGeom ? (
        <g className="sheet-flam" data-flam-grace="1">
          {cymbal ? (
            <path
              d={`M${flamGeom.graceX - graceXHalf} ${flamGeom.graceY - graceXHalf} L${flamGeom.graceX + graceXHalf} ${flamGeom.graceY + graceXHalf} M${flamGeom.graceX + graceXHalf} ${flamGeom.graceY - graceXHalf} L${flamGeom.graceX - graceXHalf} ${flamGeom.graceY + graceXHalf}`}
              stroke={color}
              strokeWidth="1.3"
              fill="none"
              strokeLinecap="round"
            />
          ) : (
            <ellipse
              cx={flamGeom.graceX}
              cy={flamGeom.graceY}
              rx={flamGeom.graceRx}
              ry={flamGeom.graceRy}
              transform={`rotate(-22 ${flamGeom.graceX} ${flamGeom.graceY})`}
              fill={color}
            />
          )}
          <line x1={flamGeom.stemX} y1={flamGeom.stemBottom} x2={flamGeom.stemX} y2={flamGeom.stemTop} stroke={color} strokeWidth="1.15" strokeLinecap="round" />
          <path
            d={`M${flamGeom.flag.x} ${flamGeom.flag.y} Q${flamGeom.flag.cx} ${flamGeom.flag.cy} ${flamGeom.flag.tipX} ${flamGeom.flag.tipY}`}
            fill="none"
            stroke={color}
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <line
            className="sheet-flam-slash"
            x1={flamGeom.slash.x1}
            y1={flamGeom.slash.y1}
            x2={flamGeom.slash.x2}
            y2={flamGeom.slash.y2}
            stroke={color}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      ) : null}
      {cymbal ? (
        <path d={`M${x - 4.2} ${y - 4.2} L${x + 4.2} ${y + 4.2} M${x + 4.2} ${y - 4.2} L${x - 4.2} ${y + 4.2}`} stroke={color} strokeWidth="1.9" fill="none" strokeLinecap="round" />
      ) : (
        <ellipse cx={x} cy={y} rx="6" ry="4.5" transform={`rotate(-18 ${x} ${y})`} fill={color} />
      )}
      <line className="sheet-note-stem" x1={stemX} y1={stemStartY} x2={stemX} y2={stemEndY} stroke={color} strokeWidth="1.5" />
      {flamGeom ? (
        <path
          className="sheet-flam-slur"
          d={`M${flamGeom.slur.x1} ${flamGeom.slur.y1} Q${flamGeom.slur.cx} ${flamGeom.slur.cy} ${flamGeom.slur.x2} ${flamGeom.slur.y2}`}
          fill="none"
          stroke={color}
          strokeWidth="1.55"
          strokeLinecap="round"
        />
      ) : null}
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
