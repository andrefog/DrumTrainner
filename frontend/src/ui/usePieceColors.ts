import { useCallback, useMemo, useState } from "react";
import type { KitProfileId } from "../input/kitProfile";
import {
  readOverrides,
  resetColors,
  resolveColors,
  writeColor,
  type ColorStorage,
  type PieceColors,
} from "../pieces/colors";
import type { PieceId } from "../types/score";
import { browserPrefs } from "../prefs/uiPrefs";

const storage: ColorStorage = browserPrefs;

/** Resolved sticker colors for one kit. Reads storage only when the kit or a swatch changes. */
export function usePieceColors(profile: KitProfileId) {
  const [tick, setTick] = useState(0);
  const colors = useMemo<PieceColors>(() => {
    void tick;
    return resolveColors(readOverrides(storage, profile));
  }, [profile, tick]);
  const setColor = useCallback(
    (piece: PieceId, hex: string) => {
      writeColor(storage, profile, piece, hex);
      setTick((n) => n + 1);
    },
    [profile],
  );
  const reset = useCallback(() => {
    resetColors(storage, profile);
    setTick((n) => n + 1);
  }, [profile]);
  return { colors, setColor, reset };
}
