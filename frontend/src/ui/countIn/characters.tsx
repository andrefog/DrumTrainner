import type { CountCharacterId } from "./cast";

import hedgehogSheet from "../../assets/hedgehog_sheet.png";
import metalheadSheet from "../../assets/metalhead_sheet.png";
import ghostSpiderSheet from "../../assets/ghost_spider_sheet.png";

const FRAME_COUNT = 6;

/**
 * Animação real em Sprite Sheet (6 frames) conduzida diretamente por `--stick` (0 a 1).
 * Agora com suporte à Aranha Fantasma (Ghost-Spider / Gwen Stacy) para a Liz!
 */
export function CountCharacter({ id }: { id: CountCharacterId }) {
  let sheetSrc = hedgehogSheet;
  let label = "Ouriço tocando baquetas";

  if (id === "metalhead") {
    sheetSrc = metalheadSheet;
    label = "Metalhead tocando baquetas";
  } else if (id === "ghostSpider" || id === ("gwen" as any)) {
    sheetSrc = ghostSpiderSheet;
    label = "Aranha Fantasma tocando baquetas";
  }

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
        src={sheetSrc}
        alt=""
        draggable={false}
        style={{
          width: `${FRAME_COUNT * 100}%`, // 6 frames = 600% da largura
          height: "100%",
          maxWidth: "none",
          display: "block",
          userSelect: "none",
          /*
            Multiplica `--stick` (0 a 1) por 5 (frames 0 a 5).
            Arredonda para o frame inteiro mais próximo e desloca -16.6666% por frame.
          */
          transform: `translateX(calc(round(nearest, clamp(0, var(--stick, 0), 1) * 5, 1) * -16.666667%))`,
          willChange: "transform",
        }}
      />
    </div>
  );
}