import { useEffect, useState } from "react";
import { castById, type CountCharacterId } from "./cast";

/** Fetch one character sheet. Other cast members stay unloaded. */
export function useCastSheet(id: CountCharacterId | null): string | null {
  const [sheet, setSheet] = useState<{ id: string; src: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    const member = castById(id);
    if (!member) return;
    let live = true;
    void member.loadSheet().then((src) => {
      if (live) setSheet({ id, src });
    });
    return () => {
      live = false;
    };
  }, [id]);
  if (!id || sheet?.id !== id) return null;
  return sheet.src;
}
