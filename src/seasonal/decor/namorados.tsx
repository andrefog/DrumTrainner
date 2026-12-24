import type { DecorProps } from "../types";

export default function NamoradosDecor({ subtle, still }: DecorProps) {
  return (
    <div className={`festive festive-namorados${subtle ? " is-subtle" : ""}${still ? " is-still" : ""}`} data-festivity="namorados" aria-hidden="true">
      {subtle ? null : (
        <svg className="festive-hearts" viewBox="0 0 240 64">
          <path d="M30 28 C30 18 48 18 48 28 C48 38 30 46 30 46 C30 46 12 38 12 28 C12 18 30 18 30 28 Z" fill="#e91e63" />
          <path d="M120 22 C120 14 134 14 134 22 C134 30 120 36 120 36 C120 36 106 30 106 22 C106 14 120 14 120 22 Z" fill="#f48fb1" />
          <path d="M200 30 C200 20 216 20 216 30 C216 40 200 48 200 48 C200 48 184 40 184 30 C184 20 200 20 200 30 Z" fill="#c2185b" />
        </svg>
      )}
      <svg className="festive-ornament" viewBox="0 0 72 72">
        <path d="M36 58 C36 58 10 40 10 26 C10 16 20 12 28 18 C32 12 36 12 36 18 C36 12 40 12 44 18 C52 12 62 16 62 26 C62 40 36 58 36 58 Z" fill="#d81b60" />
      </svg>
    </div>
  );
}
