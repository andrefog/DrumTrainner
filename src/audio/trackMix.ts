export type TrackMix = {
  muted: Record<string, boolean>;
  /** One solo at a time. Null means every unmuted track plays. */
  solo: string | null;
};

export function emptyTrackMix(): TrackMix {
  return { muted: {}, solo: null };
}

/** Solo is exclusive. Pressing the active solo clears it. Solo also unmutes that track. */
export function toggleSolo(mix: TrackMix, id: string): TrackMix {
  if (mix.solo === id) return { ...mix, solo: null };
  return { muted: { ...mix.muted, [id]: false }, solo: id };
}

/** Muting the solo track clears the solo, so a silent row is not shown as the one she is hearing. */
export function toggleMute(mix: TrackMix, id: string): TrackMix {
  const muted = !mix.muted[id];
  return {
    solo: muted && mix.solo === id ? null : mix.solo,
    muted: { ...mix.muted, [id]: muted },
  };
}

export function withMuted(mix: TrackMix, id: string, muted: boolean): TrackMix {
  if (Boolean(mix.muted[id]) === muted) return mix;
  return {
    solo: muted && mix.solo === id ? null : mix.solo,
    muted: { ...mix.muted, [id]: muted },
  };
}

export function isAudible(mix: TrackMix, id: string): boolean {
  if (mix.muted[id]) return false;
  if (mix.solo) return mix.solo === id;
  return true;
}
