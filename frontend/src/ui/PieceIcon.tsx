import type { PieceId } from "../types/score";
import { PIECE_ART } from "../pieces/art";

export function PieceIcon({ id, size = 32 }: { id: PieceId; size?: number }) {
  return (
    <svg className="piece-icon" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      {PIECE_ART[id].map((d) => (
        <path key={d} d={d} fill="currentColor" fillRule="evenodd" />
      ))}
    </svg>
  );
}
