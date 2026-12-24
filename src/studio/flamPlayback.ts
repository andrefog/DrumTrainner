/** Flam grace-hit timing for the studio lookahead scheduler. */

import { FLAM_GRACE_GAIN_RATIO, FLAM_GRACE_LEAD_SEC } from "../engine/drumSampleEngine";

export { FLAM_GRACE_LEAD_SEC };
export const FLAM_GRACE_VELOCITY_RATIO = FLAM_GRACE_GAIN_RATIO;

export function flamGraceVelocity(mainVelocity: number): number {
  return Math.max(1, Math.round(Math.max(1, mainVelocity) * FLAM_GRACE_VELOCITY_RATIO));
}

export function flamGraceAudioTime(mainWhen: number, leadSec = FLAM_GRACE_LEAD_SEC): number {
  return mainWhen - leadSec;
}

export type PreviewHit = {
  beat: number;
  piece: string;
  vel: number;
  grace?: boolean;
  graceHand?: "R" | "L";
};
