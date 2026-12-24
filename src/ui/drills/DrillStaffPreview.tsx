import { formatHandLabel, isFootPiece, resolveDisplayHand } from "../../notation/sticking";
import { DEFAULT_COLORS, type PieceColors } from "../../pieces/colors";
import { PIECES } from "../../pieces/mapping";
import { staffY } from "../../render/staffDraw";
import type { Note } from "../../types/score";

/**
 * 1-bar 5-line percussion staff SVG for Adult drill cards.
 * Reuses the app's canonical `staffY`, `PIECES`, active `PieceColors`, and sticking formatting.
 */
export function DrillStaffPreview({
  notes,
  quarters,
  colors,
  isDark,
  useUniversalStickingNotation = true,
  leftHanded = false,
  showSticking = false,
}: {
  notes: readonly Note[];
  quarters: number;
  colors: PieceColors;
  isDark: boolean;
  useUniversalStickingNotation?: boolean;
  leftHanded?: boolean;
  showSticking?: boolean;
}) {
  const w = 264;
  const hasHands = showSticking && notes.some((n) => n.hand != null && !isFootPiece(n.piece));
  const h = hasHands ? 78 : 64;
  const topY = 17;
  const gap = 7.2;
  const span = Math.max(1, quarters);
  const staffColor = `var(--dt-staff-line, ${isDark ? "rgba(255,255,255,0.20)" : "rgba(15,23,42,0.22)"})`;
  const barColor = `var(--dt-staff-barline, ${isDark ? "rgba(255,255,255,0.46)" : "rgba(15,23,42,0.46)"})`;
  const handColorR = `var(--dt-sticking-r, ${isDark ? "#7dd3fc" : "#1d4ed8"})`;
  const handColorL = `var(--dt-sticking-l, ${isDark ? "#f9a8d4" : "#be185d"})`;

  // For flams, show sticking under the primary accented stroke to avoid overlapping two letters 60ms apart
  const hasGracePairs = hasHands && notes.some((n) => n.graceHand != null);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="drill-staff-svg" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <line
          key={i}
          x1={6}
          y1={topY + i * gap}
          x2={w - 6}
          y2={topY + i * gap}
          stroke={staffColor}
          strokeWidth={0.95}
        />
      ))}
      <line x1={6} y1={topY} x2={6} y2={topY + 4 * gap} stroke={barColor} strokeWidth={1.6} />
      <line x1={w - 6} y1={topY} x2={w - 6} y2={topY + 4 * gap} stroke={barColor} strokeWidth={1.6} />
      {/* Neutral percussion clef */}
      <rect x={13} y={topY + gap * 1.0} width={2.4} height={gap * 2} fill={barColor} />
      <rect x={17.5} y={topY + gap * 1.0} width={2.4} height={gap * 2} fill={barColor} />

      {notes.map((note, idx) => {
        const piece = PIECES[note.piece];
        const color = colors[note.piece] ?? piece?.color ?? DEFAULT_COLORS[note.piece] ?? "#38bdf8";
        const cx = 30 + (Math.min(span, Math.max(0, note.t)) / span) * (w - 44);
        const cy = staffY(note.piece, topY, gap);
        const vel = note.vel ?? 100;
        const isGhost = vel > 0 && vel <= 55;
        const isAccent = vel >= 118;
        const isKick = note.piece === "kick";
        const isCymbal =
          piece?.kind.includes("cymbal") ||
          note.piece === "crash" ||
          note.piece === "ride" ||
          note.piece.includes("hihat");
        const r = isGhost ? 2.1 : 3.0;
        const renderHand =
          hasHands &&
          note.hand != null &&
          !isFootPiece(note.piece) &&
          (!hasGracePairs || note.graceHand != null);

        return (
          <g key={`${note.piece}-${note.t}-${idx}`}>
            {note.piece === "crash" ? (
              <line x1={cx - 5.5} y1={cy} x2={cx + 5.5} y2={cy} stroke={barColor} strokeWidth={1} />
            ) : null}

            <line
              x1={isKick ? cx - r * 0.8 : cx + r * 0.8}
              y1={cy}
              x2={isKick ? cx - r * 0.8 : cx + r * 0.8}
              y2={isKick ? cy + 10 : topY - 8}
              stroke={color}
              strokeWidth={1.15}
              opacity={0.85}
            />

            {isCymbal ? (
              <g stroke={color} strokeWidth={1.5} strokeLinecap="round">
                <line x1={cx - r} y1={cy - r} x2={cx + r} y2={cy + r} />
                <line x1={cx + r} y1={cy - r} x2={cx - r} y2={cy + r} />
                {note.piece === "hihat_open" ? (
                  <circle cx={cx} cy={cy - 6} r={2} fill="none" strokeWidth={1} />
                ) : null}
              </g>
            ) : (
              <ellipse
                cx={cx}
                cy={cy}
                rx={r * 1.2}
                ry={r * 0.85}
                transform={`rotate(-18 ${cx} ${cy})`}
                fill={color}
                opacity={isGhost ? 0.55 : 1}
              />
            )}

            {isGhost ? (
              <text x={cx} y={cy + 2.5} textAnchor="middle" fontSize="7" fill={color}>
                ( )
              </text>
            ) : null}

            {isAccent ? (
              <text x={cx} y={topY - 9.5} textAnchor="middle" fontSize="8" fontWeight="800" fill={color}>
                &gt;
              </text>
            ) : null}

            {renderHand && note.hand ? (
              <text
                x={cx}
                y={71}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                fill={resolveDisplayHand(note.hand, leftHanded) === "R" ? handColorR : handColorL}
              >
                {formatHandLabel(note.hand, { useUniversalNotation: useUniversalStickingNotation, leftHanded })}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
