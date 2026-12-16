/** Perspective of the 3D highway. One frame feeds the lanes, the curbs, and the hit pads. */

export type Point = { x: number; y: number };

export type HighwayFrame = {
  topY: number;
  hitY: number;
  bedBottom: number;
  xAt: (y: number, laneFrac: number) => number;
};

export function highwayFrame(width: number, height: number, count: number): HighwayFrame {
  const hitY = height * 0.82;
  const topY = height * 0.08;
  const cap = width * 0.92;
  const byCount = Math.max(160, 128 * Math.max(count, 0));
  const bottomW = Math.min(cap, Math.max(width * 0.8, Math.min(cap, byCount)));
  const topW = bottomW * (count === 1 ? 0.42 : 0.34);
  const center = width / 2;
  const bedBottom = hitY + 20;
  const xAt = (y: number, laneFrac: number) => {
    const along = (y - topY) / (hitY - topY);
    const half = topW / 2 + along * ((bottomW - topW) / 2);
    return center - half + laneFrac * half * 2;
  };
  return { topY, hitY, bedBottom, xAt };
}

/** Fraction kept clear on each side so the key fills the lane without crossing it. */
const PAD_INSET = 0.08;

export type TrackPad = {
  farY: number;
  nearY: number;
  lipY: number;
  farLeft: Point;
  farRight: Point;
  nearLeft: Point;
  nearRight: Point;
  lipLeft: Point;
  lipRight: Point;
};

/**
 * A key lying on one lane. The top face crosses the hit line.
 * The darker lip stays on the lane, above the front edge.
 * A hit shifts the face down the lane and stays inside the track.
 */
export function trackPad(frame: HighwayFrame, lane: number, count: number, pulse: number): TrackPad {
  const laneW = frame.xAt(frame.hitY, (lane + 1) / count) - frame.xAt(frame.hitY, lane / count);
  const depth = Math.min(42, Math.max(28, laneW * 0.18));
  const sink = Math.min(1, Math.max(0, pulse)) * 8;
  let farY = frame.hitY - depth + sink * 0.7;
  let nearY = frame.hitY + 4 + sink * 0.25;
  const floorY = frame.bedBottom - 2;
  let lip = 12;
  if (nearY + lip > floorY) {
    const overflow = nearY + lip - floorY;
    nearY -= overflow;
    farY -= overflow * 0.35;
    lip = Math.max(6, floorY - nearY);
  }
  const lipY = nearY + lip;
  const corner = (y: number, side: number): Point => ({
    x: frame.xAt(y, (lane + (side < 0 ? PAD_INSET : 1 - PAD_INSET)) / count),
    y,
  });
  return {
    farY,
    nearY,
    lipY,
    farLeft: corner(farY, -1),
    farRight: corner(farY, 1),
    nearLeft: corner(nearY, -1),
    nearRight: corner(nearY, 1),
    lipLeft: corner(lipY, -1),
    lipRight: corner(lipY, 1),
  };
}
