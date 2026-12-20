import { memo, useEffect, useRef, useState } from "react";
import { formatDeltaMs, judgmentText } from "../../engine/hud";
import type { WaitPage, WaitStatus } from "../../engine/waitMode";
import { formatHandLabel, HAND_VISUAL_COLORS, isFootPiece, resolveDisplayHand, type StickingOrigin } from "../../notation/sticking";
import { beatToTrackRatio, type WaitGridLine } from "../../notation/waitLayout";
import { SHEET_STEP, isCymbalPiece } from "../../pieces/art";
import { DEFAULT_COLORS, type PieceColors } from "../../pieces/colors";
import { PIECES } from "../../pieces/mapping";
import type { ExperienceMode, ThemeId } from "../../theme/themes";
import type { Hand, Judgment, PieceId } from "../../types/score";
import { hudFeedback } from "../hudFeedback";

const STAFF_HEIGHT = 140;
const STAFF_TOP = 32;
const STAFF_GAP = 10.5;

type Props = {
  page: WaitPage;
  gridLines: readonly WaitGridLine[];
  colors: PieceColors;
  colored: boolean;
  experienceMode?: ExperienceMode;
  theme?: ThemeId;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  resolveNoteHand?: (stepId: number, piece: PieceId, fallbackHand?: Hand, fallbackOrigin?: StickingOrigin) => {
    hand?: Hand;
    origin?: StickingOrigin;
  };
  status: WaitStatus;
  waitingStepId: number | null;
  pendingPieces: readonly PieceId[];
  completedStepIds: ReadonlySet<number>;
  missedStepIds: ReadonlySet<number>;
  lastJudgment: Judgment | null;
  lastDeltaMs: number;
  judgmentSeq: number;
  satisfiedForStep: (stepId: number) => ReadonlySet<PieceId>;
  playheadRef: React.RefObject<HTMLDivElement | null>;
};

/**
 * Fixed 5-line percussion staff anchored to the bottom of Wait Mode.
 * Uses the exact same left gutter width and `beatToTrackRatio` mapping as the 2D grid above
 * so every beat, barline, note, and playhead aligns pixel-for-pixel.
 */
export const WaitStaffFooter = memo(function WaitStaffFooter({
  page,
  gridLines,
  colors,
  colored,
  experienceMode = "adult",
  theme = "studio-light",
  useUniversalStickingNotation = true,
  leftHanded = false,
  resolveNoteHand,
  status,
  waitingStepId,
  pendingPieces,
  completedStepIds,
  missedStepIds,
  lastJudgment,
  lastDeltaMs,
  judgmentSeq,
  satisfiedForStep,
  playheadRef,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const next = el.clientWidth;
      if (next > 0) setWidth((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isKids = experienceMode === "kids";
  const ink = "var(--dt-staff-line, var(--sheet-ink))";
  const staffBot = STAFF_TOP + 4 * STAFF_GAP;
  const statusLabel = status === "waiting" ? "Aguardando" : status === "playing" ? "Tocando" : "Pronto";
  const [jWord, jClass] = judgmentText(lastJudgment);
  const feedback = hudFeedback({
    judgment: jWord,
    judgmentClass: jClass,
    pro: !isKids,
    experienceMode,
    theme,
    msText: formatDeltaMs(lastDeltaMs),
  });

  return (
    <footer className="wm-staff-footer" aria-label="Partitura alinhada">
      <div className="wm-staff-gutter">
        <span className={`wm-status-pill is-${status}`}>{statusLabel}</span>
        {feedback.word ? (
          <div key={judgmentSeq} className={`wm-judge-chip is-${feedback.tone}`} aria-live="polite">
            <span className="wm-judge-word">{feedback.word}</span>
            {feedback.offset ? <span className="wm-judge-ms">{feedback.offset}</span> : null}
          </div>
        ) : null}
        {status === "waiting" && pendingPieces.length > 0 ? (
          <div className="wm-pending-chips">
            {pendingPieces.map((id) => (
              <span
                key={id}
                className="wm-pending-chip"
                style={{ "--piece-color": colors[id] ?? DEFAULT_COLORS[id] } as React.CSSProperties}
              >
                <span className="wm-pending-dot" aria-hidden="true" />
                {PIECES[id].label}
              </span>
            ))}
          </div>
        ) : !feedback.word ? (
          <span className="wm-waiting-sub">Partitura 5 linhas</span>
        ) : null}
      </div>

      <div className="wm-staff-track" ref={trackRef}>
        <svg
          className="wm-staff-svg"
          width={width}
          height={STAFF_HEIGHT}
          viewBox={`0 0 ${width} ${STAFF_HEIGHT}`}
          aria-hidden="true"
        >
          {/* 5 standard percussion staff lines */}
          {Array.from({ length: 5 }, (_, line) => (
            <line
              key={line}
              x1={8}
              x2={Math.max(16, width - 8)}
              y1={STAFF_TOP + line * STAFF_GAP}
              y2={STAFF_TOP + line * STAFF_GAP}
              stroke={ink}
              strokeOpacity="0.72"
              strokeWidth="1.2"
            />
          ))}

          {/* Neutral percussion clef at left edge */}
          <g fill={ink} opacity="0.82">
            <rect x="10" y={STAFF_TOP + STAFF_GAP} width="3" height={STAFF_GAP * 2} rx="0.5" />
            <rect x="15.5" y={STAFF_TOP + STAFF_GAP} width="3" height={STAFF_GAP * 2} rx="0.5" />
          </g>

          {/* Barlines and subtle beat guides aligned 1:1 with 2D grid */}
          {gridLines.map((line) => {
            const x = line.ratio * width;
            if (line.kind === "sub") return null;
            return (
              <line
                key={`${line.kind}-${line.beat}`}
                x1={x}
                x2={x}
                y1={line.kind === "bar" ? STAFF_TOP - 1 : STAFF_TOP}
                y2={line.kind === "bar" ? staffBot + 1 : staffBot}
                stroke={ink}
                strokeOpacity={line.kind === "bar" ? "0.7" : "0.14"}
                strokeWidth={line.kind === "bar" ? "1.6" : "1"}
                strokeDasharray={line.kind === "beat" ? "3 3" : undefined}
              />
            );
          })}

          {/* Highlight band for the currently awaited column */}
          {waitingStepId != null
            ? page.steps
                .filter((s) => s.id === waitingStepId)
                .map((step) => {
                  const x = beatToTrackRatio(step.pageBeat, page.totalBeats) * width;
                  return (
                    <rect
                      key={`wait-col-${step.id}`}
                      x={x - 14}
                      y={6}
                      width={28}
                      height={STAFF_HEIGHT - 12}
                      rx={8}
                      fill="var(--playhead)"
                      fillOpacity="0.14"
                    />
                  );
                })
            : null}

          {/* Notes mapped with exact same beatToTrackRatio as the 2D grid */}
          {page.steps.map((step) => {
            const x = beatToTrackRatio(step.pageBeat, page.totalBeats) * width;
            const stepCompleted = completedStepIds.has(step.id);
            const stepMissed = missedStepIds.has(step.id);
            const isWaitingStep = waitingStepId === step.id;
            const partial = satisfiedForStep(step.id);

            // Collect up to 2 unique hand labels at this column (top piece on row 0, lower piece on row 1)
            const handMarks: { hand: Hand; isAuto: boolean; row: 0 | 1 }[] = [];
            const seenHands = new Set<Hand>();
            const sortedForHands = [...step.notes].sort(
              (a, b) => (SHEET_STEP[a.piece] ?? 2) - (SHEET_STEP[b.piece] ?? 2),
            );
            for (const n of sortedForHands) {
              if (isFootPiece(n.piece)) continue;
              const resolved = resolveNoteHand
                ? resolveNoteHand(step.id, n.piece, n.hand, n.stickingOrigin)
                : { hand: n.hand, origin: n.stickingOrigin };
              if (!resolved.hand || seenHands.has(resolved.hand)) continue;
              seenHands.add(resolved.hand);
              handMarks.push({
                hand: resolved.hand,
                isAuto: resolved.origin === "auto",
                row: handMarks.length === 0 ? 0 : 1,
              });
              if (handMarks.length >= 2) break;
            }

            return (
              <g key={step.id}>
                {step.notes.map((note) => {
                  const stepPos = SHEET_STEP[note.piece] ?? 2;
                  const y = STAFF_TOP + stepPos * STAFF_GAP;
                  const cymbal = isCymbalPiece(note.piece);
                  const stemDown = note.piece === "kick" || stepPos < 2;
                  const stemX = x + (stemDown ? -5.8 : 5.8);
                  const stemY = y + (stemDown ? STAFF_GAP * 2.1 : -STAFF_GAP * 2.1);

                  const isMiss = note.required && stepMissed;
                  const isHit = note.required && !isMiss && (stepCompleted || partial.has(note.piece));
                  const isWaiting = note.required && isWaitingStep && !isHit && !isMiss;
                  const dimmed = !note.required;
                  const baseColor = colored
                    ? (colors[note.piece] ?? DEFAULT_COLORS[note.piece] ?? ink)
                    : ink;
                  const strokeColor = isMiss ? "#f87171" : isHit ? "var(--green)" : baseColor;

                  return (
                    <g
                      key={`${step.id}-${note.piece}`}
                      className={`wm-staff-note${dimmed ? " is-dimmed" : ""}${isWaiting ? " is-waiting" : ""}${isHit ? " is-hit" : ""}${isMiss ? " is-miss" : ""}`}
                    >
                      {isWaiting ? (
                        <circle
                          cx={x}
                          cy={y}
                          r="11.5"
                          fill="none"
                          stroke="var(--playhead)"
                          strokeWidth="2.2"
                          className="wm-staff-pulse"
                        />
                      ) : null}
                      {isHit ? (
                        <circle
                          cx={x}
                          cy={y}
                          r="10"
                          fill="var(--green)"
                          fillOpacity="0.18"
                        />
                      ) : null}
                      <StaffLedgers step={stepPos} x={x} />
                      {cymbal ? (
                        <path
                          d={`M${x - 4.8} ${y - 4.8} L${x + 4.8} ${y + 4.8} M${x + 4.8} ${y - 4.8} L${x - 4.8} ${y + 4.8}`}
                          stroke={strokeColor}
                          strokeWidth="2.3"
                          fill="none"
                          strokeLinecap="round"
                        />
                      ) : (
                        <ellipse cx={x} cy={y} rx="6" ry="4.4" fill={strokeColor} />
                      )}
                      {note.piece === "hihat_open" ? (
                        <circle cx={x} cy={y - 9.5} r="2.7" fill="none" stroke={strokeColor} strokeWidth="1.5" />
                      ) : null}
                      {note.piece === "hihat_pedal" ? (
                        <path d={`M${x - 3} ${y + 8} h6`} stroke={strokeColor} strokeWidth="1.6" strokeLinecap="round" />
                      ) : null}
                      <line x1={stemX} y1={y} x2={stemX} y2={stemY} stroke={strokeColor} strokeWidth="1.5" />
                    </g>
                  );
                })}
                {handMarks.map((mark) => {
                  const displayHand = resolveDisplayHand(mark.hand, leftHanded);
                  const label = formatHandLabel(mark.hand, {
                    useUniversalNotation: useUniversalStickingNotation,
                    leftHanded,
                  });
                  const hc = HAND_VISUAL_COLORS[displayHand];
                  const markY = mark.row === 0 ? 120 : 134;
                  return (
                    <g
                      key={`wm-hand-${step.id}-${mark.hand}-${mark.row}`}
                      className={`wm-staff-hand${mark.isAuto ? " is-auto" : ""}`}
                      opacity={mark.isAuto ? 0.78 : 1}
                    >
                      {isKids ? (
                        <>
                          <rect
                            x={x - 7.5}
                            y={markY - 10}
                            width={15}
                            height={13}
                            rx={4.5}
                            fill={hc.bg}
                            stroke={mark.isAuto ? "#ffffff" : hc.border}
                            strokeWidth={1.1}
                            strokeDasharray={mark.isAuto ? "2 1.5" : undefined}
                          />
                          <text
                            x={x}
                            y={markY}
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
                          x={x}
                          y={markY}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="800"
                          fontStyle={mark.isAuto ? "italic" : undefined}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                          fill={mark.hand === "R" ? "#38bdf8" : "#f472b6"}
                        >
                          {label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        <div className="wm-playhead" ref={playheadRef} aria-hidden="true" />
      </div>
    </footer>
  );
});

function StaffLedgers({ step, x }: { step: number; x: number }) {
  const lines: number[] = [];
  if (step <= -1) lines.push(STAFF_TOP - STAFF_GAP);
  if (step >= 5) lines.push(STAFF_TOP + 5 * STAFF_GAP);
  return (
    <>
      {lines.map((y) => (
        <line key={y} x1={x - 9} x2={x + 9} y1={y} y2={y} stroke="var(--sheet-ink)" strokeWidth="1.2" />
      ))}
    </>
  );
}
