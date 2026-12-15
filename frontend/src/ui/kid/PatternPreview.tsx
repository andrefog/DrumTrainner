import { PIECES } from "../../pieces/mapping";
import type { Note } from "../../types/score";
import { PieceIcon } from "../PieceIcon";

/** First bar of an exercise, drawn with the piece icons. */
export function PatternPreview({ notes }: { notes: readonly Note[] }) {
  const shown = [...notes].sort((a, b) => a.t - b.t || a.piece.localeCompare(b.piece)).slice(0, 12);
  return (
    <span className="pattern-preview" aria-hidden="true">
      {shown.map((note, index) => (
        <span key={`${note.piece}-${note.t}-${index}`} style={{ color: PIECES[note.piece].color }}>
          <PieceIcon id={note.piece} size={18} />
        </span>
      ))}
    </span>
  );
}
