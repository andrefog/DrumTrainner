/** Fixed left gutter width (px) shared by the 2D piece column and the 5-line staff footer. */
export const WAIT_GUTTER_PX = 136;

/** Horizontal padding ratios inside the shared track column so edge notes never clip. */
export const WAIT_TRACK_PAD_LEFT = 0.045;
export const WAIT_TRACK_PAD_RIGHT = 0.035;

export type WaitGridLine = {
  beat: number;
  ratio: number;
  kind: "bar" | "beat" | "sub";
  /** 1-based bar number when `kind === "bar"`, otherwise null. */
  barNumber: number | null;
};

/**
 * Shared horizontal coordinate mapping `pageBeat -> [0, 1]` used identically by
 * the fixed 2D note grid, the vertical playhead, and the 5-line percussion staff footer.
 */
export function beatToTrackRatio(pageBeat: number, totalBeats: number): number {
  const span = Math.max(1, totalBeats);
  const clamped = Math.max(0, Math.min(span, pageBeat));
  const usable = 1 - WAIT_TRACK_PAD_LEFT - WAIT_TRACK_PAD_RIGHT;
  return WAIT_TRACK_PAD_LEFT + (clamped / span) * usable;
}

/** Percentage CSS left value derived from `beatToTrackRatio`. */
export function beatToTrackPercent(pageBeat: number, totalBeats: number): string {
  return `${(beatToTrackRatio(pageBeat, totalBeats) * 100).toFixed(4)}%`;
}

/** Build aligned vertical gridlines (barlines, quarter beats, and eighth subdivisions) for a page. */
export function buildPageGridLines(
  barCount: number,
  beatsPerBar: number,
  firstBarNumber: number,
): WaitGridLine[] {
  const safeBars = Math.max(1, barCount);
  const safeBeats = Math.max(1, beatsPerBar);
  const totalBeats = safeBars * safeBeats;
  const lines: WaitGridLine[] = [];

  for (let bar = 0; bar <= safeBars; bar++) {
    const barBeat = bar * safeBeats;
    lines.push({
      beat: barBeat,
      ratio: beatToTrackRatio(barBeat, totalBeats),
      kind: "bar",
      barNumber: bar < safeBars ? firstBarNumber + bar : null,
    });
    if (bar === safeBars) break;
    for (let beat = 0; beat < safeBeats; beat++) {
      if (beat > 0) {
        const q = barBeat + beat;
        lines.push({
          beat: q,
          ratio: beatToTrackRatio(q, totalBeats),
          kind: "beat",
          barNumber: null,
        });
      }
      const sub = barBeat + beat + 0.5;
      lines.push({
        beat: sub,
        ratio: beatToTrackRatio(sub, totalBeats),
        kind: "sub",
        barNumber: null,
      });
    }
  }

  return lines;
}
