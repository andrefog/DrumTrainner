import type { CountCharacterId } from "./cast";
import { castById } from "./cast";

const FRAME_COUNT = 6;

/**
 * Sprite-sheet count-in. Six frames, stepped by `--stick` (0 to 1).
 * The frame math and the box size stay as authored: one horizontal strip,
 * nearest frame, one sixth of the strip per step.
 */
export function CountCharacter({ id, sheet }: { id: CountCharacterId; sheet: string }) {
  const label = castById(id)?.aria ?? "Personagem da contagem";
  return (
    <div
      className={`count-cast count-${id}`}
      role="img"
      aria-label={label}
      style={{
        width: "220px",
        height: "220px",
        margin: "0 auto",
        overflow: "hidden",
        position: "relative",
        pointerEvents: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
      }}
    >
      <img
        src={sheet}
        alt=""
        draggable={false}
        style={{
          width: `${FRAME_COUNT * 100}%`,
          height: "100%",
          maxWidth: "none",
          display: "block",
          userSelect: "none",
          transform: `translateX(calc(round(nearest, clamp(0, var(--stick, 0), 1) * 5, 1) * -16.666667%))`,
          willChange: "transform",
        }}
      />
    </div>
  );
}
