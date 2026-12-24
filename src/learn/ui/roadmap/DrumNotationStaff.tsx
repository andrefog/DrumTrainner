import { PIECES } from "../../../pieces/mapping";
import { staffY } from "../../../render/staffDraw";
import type { RoadmapPatternNote } from "./roadmapModel";

/**
 * 1-bar 5-line percussion staff SVG reusing the app's canonical `staffY` and `PIECES`.
 * Renders cleanly both inside compact lesson cards and enlarged in the lesson inspector.
 */
export function DrumNotationStaff({
  pattern,
  stepsPerBar = 8,
  isDark,
  enlarged = false,
  activeStep = null,
}: {
  pattern: readonly RoadmapPatternNote[];
  stepsPerBar?: number;
  isDark: boolean;
  enlarged?: boolean;
  activeStep?: number | null;
}) {
  const w = enlarged ? 440 : 216;
  const h = enlarged ? 114 : 54;
  const clefX = enlarged ? 22 : 12;
  const startX = enlarged ? 60 : 30;
  const endX = w - (enlarged ? 22 : 11);
  const topLineY = enlarged ? 30 : 14;
  const gap = enlarged ? 11.5 : 5.6;
  const safeSteps = Math.max(4, stepsPerBar);
  const stepSpacing = (endX - startX) / Math.max(1, safeSteps - 1);

  const staffColor = isDark ? "rgba(255,255,255,0.20)" : "rgba(15,23,42,0.22)";
  const barColor = isDark ? "rgba(255,255,255,0.46)" : "rgba(15,23,42,0.45)";
  const subdivisions = staffSubdivisions(safeSteps);

  const upperEvents = pattern.filter((e) => e.pieceId !== "kick");
  const upperBeamY = topLineY - (enlarged ? 21 : 9.5);
  const halfSteps = safeSteps / 2;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="rm-staff-svg"
      role="img"
      aria-label={pattern.length ? "Partitura de bateria de 1 compasso" : "Partitura sem prévia estruturada"}
    >
      {/* Playhead column highlight during live audio audition */}
      {enlarged && activeStep !== null && (
        <rect
          x={startX + activeStep * stepSpacing - (safeSteps === 16 ? 10 : 14)}
          y={4}
          width={safeSteps === 16 ? 20 : 28}
          height={h - 8}
          rx={6}
          fill={isDark ? "rgba(56, 189, 248, 0.18)" : "rgba(14, 165, 233, 0.15)"}
        />
      )}

      {/* 5 horizontal staff lines */}
      {[0, 1, 2, 3, 4].map((idx) => (
        <line
          key={idx}
          x1={enlarged ? 10 : 5}
          y1={topLineY + idx * gap}
          x2={w - (enlarged ? 10 : 5)}
          y2={topLineY + idx * gap}
          stroke={staffColor}
          strokeWidth={enlarged ? 1.1 : 0.85}
        />
      ))}

      {/* Left & right barlines */}
      <line
        x1={enlarged ? 10 : 5}
        y1={topLineY}
        x2={enlarged ? 10 : 5}
        y2={topLineY + 4 * gap}
        stroke={barColor}
        strokeWidth={enlarged ? 2 : 1.4}
      />
      <line
        x1={w - (enlarged ? 10 : 5)}
        y1={topLineY}
        x2={w - (enlarged ? 10 : 5)}
        y2={topLineY + 4 * gap}
        stroke={barColor}
        strokeWidth={enlarged ? 2 : 1.4}
      />

      {/* Neutral percussion clef */}
      <rect
        x={clefX}
        y={topLineY + gap * 1.05}
        width={enlarged ? 3.5 : 2}
        height={gap * 1.9}
        rx={0.5}
        fill={barColor}
      />
      <rect
        x={clefX + (enlarged ? 6.5 : 3.6)}
        y={topLineY + gap * 1.05}
        width={enlarged ? 3.5 : 2}
        height={gap * 1.9}
        rx={0.5}
        fill={barColor}
      />

      {pattern.length === 0 ? (
        <text
          x={w / 2 + 8}
          y={topLineY + gap * 2.35}
          textAnchor="middle"
          fontSize={enlarged ? 12 : 8.5}
          fontWeight="600"
          fill={isDark ? "#94A3B8" : "#64748B"}
        >
          Prévia rítmica indisponível
        </text>
      ) : null}

      {/* Subdivision labels in enlarged view */}
      {enlarged &&
        subdivisions.map((lbl, idx) => {
          const cx = startX + idx * stepSpacing;
          const isBeat = idx % (safeSteps / 4) === 0;
          const isCurrent = activeStep === idx;
          return (
            <text
              key={idx}
              x={cx}
              y={h - 6}
              textAnchor="middle"
              fontSize={safeSteps === 16 ? 9.5 : 11}
              fontWeight={isBeat || isCurrent ? "700" : "500"}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fill={
                isCurrent
                  ? "#38BDF8"
                  : isDark
                  ? isBeat
                    ? "#CBD5E1"
                    : "#64748B"
                  : isBeat
                  ? "#0F172A"
                  : "#94A3B8"
              }
            >
              {lbl}
            </text>
          );
        })}

      {/* Upper beams in two 2-beat groups */}
      {upperEvents.length >= 2 &&
        [
          [0, halfSteps - 1],
          [halfSteps, safeSteps - 1],
        ].map(([minS, maxS], gIdx) => {
          const groupSteps = Array.from(
            new Set(upperEvents.filter((e) => e.step >= minS && e.step <= maxS).map((e) => e.step)),
          ).sort((a, b) => a - b);
          if (groupSteps.length < 2) return null;
          const x1 = startX + groupSteps[0] * stepSpacing + (enlarged ? 3.6 : 2);
          const x2 = startX + groupSteps[groupSteps.length - 1] * stepSpacing + (enlarged ? 3.6 : 2);
          return (
            <line
              key={gIdx}
              x1={x1}
              y1={upperBeamY}
              x2={x2}
              y2={upperBeamY}
              stroke={isDark ? "rgba(226,232,240,0.55)" : "rgba(15,23,42,0.55)"}
              strokeWidth={enlarged ? 2.8 : 1.7}
              strokeLinecap="round"
            />
          );
        })}

      {/* Noteheads, ledger lines, stems, and accents */}
      {pattern.map((ev, i) => {
        const piece = PIECES[ev.pieceId];
        const cx = startX + ev.step * stepSpacing;
        const cy = staffY(ev.pieceId, topLineY, gap);
        const col = piece?.color ?? "#38BDF8";
        const r = enlarged ? 4.4 : 2.5;
        const isKick = ev.pieceId === "kick";
        const isCymbal =
          piece?.kind.includes("cymbal") ||
          ev.pieceId === "crash" ||
          ev.pieceId === "ride" ||
          ev.pieceId.includes("hihat");
        const stemX = isKick ? cx - r * 0.8 : cx + r * 0.8;
        const stemEndY = isKick ? cy + (enlarged ? 16 : 8.2) : upperBeamY;

        return (
          <g key={`${ev.pieceId}-${ev.step}-${i}`}>
            {ev.pieceId === "crash" && (
              <line
                x1={cx - (enlarged ? 8.5 : 4.5)}
                y1={cy}
                x2={cx + (enlarged ? 8.5 : 4.5)}
                y2={cy}
                stroke={barColor}
                strokeWidth={enlarged ? 1.2 : 0.9}
              />
            )}

            <line
              x1={stemX}
              y1={cy}
              x2={stemX}
              y2={stemEndY}
              stroke={col}
              strokeWidth={enlarged ? 1.5 : 1}
              opacity="0.86"
            />

            {isCymbal ? (
              <g stroke={col} strokeWidth={enlarged ? 2 : 1.35} strokeLinecap="round">
                <line x1={cx - r} y1={cy - r} x2={cx + r} y2={cy + r} />
                <line x1={cx + r} y1={cy - r} x2={cx - r} y2={cy + r} />
              </g>
            ) : (
              <ellipse
                cx={cx}
                cy={cy}
                rx={r * 1.22}
                ry={r * 0.86}
                transform={`rotate(-18 ${cx} ${cy})`}
                fill={col}
              />
            )}

            {ev.accent && (
              <text
                x={cx}
                y={upperBeamY - (enlarged ? 4.5 : 2)}
                textAnchor="middle"
                fontSize={enlarged ? 11 : 7.5}
                fontWeight="800"
                fill={col}
              >
                &gt;
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function staffSubdivisions(steps: number): string[] {
  if (steps === 16) return ["1", "e", "&", "a", "2", "e", "&", "a", "3", "e", "&", "a", "4", "e", "&", "a"];
  if (steps === 8) return ["1", "e", "2", "e", "3", "e", "4", "e"];
  return Array.from({ length: steps }, (_, index) => {
    if (index % 2 === 0) return String(Math.floor(index / 2) + 1);
    return "e";
  });
}
