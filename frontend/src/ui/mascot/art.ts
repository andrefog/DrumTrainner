import hedgehogAnimated from "../../assets/mascots/hedgehog-animated.webp";
import hedgehogFrustrated from "../../assets/mascots/hedgehog-frustrated.webp";
import hedgehogNervous from "../../assets/mascots/hedgehog-nervous.webp";
import hedgehogNormal from "../../assets/mascots/hedgehog-normal.webp";
import hedgehogRock from "../../assets/mascots/hedgehog-rock.webp";
import lizAnimated from "../../assets/mascots/liz-animated.webp";
import lizFrustrated from "../../assets/mascots/liz-frustrated.webp";
import lizNervous from "../../assets/mascots/liz-nervous.webp";
import lizNormal from "../../assets/mascots/liz-normal.webp";
import lizRock from "../../assets/mascots/liz-rock.webp";
import metalheadAnimated from "../../assets/mascots/metalhead-animated.webp";
import metalheadFrustrated from "../../assets/mascots/metalhead-frustrated.webp";
import metalheadNervous from "../../assets/mascots/metalhead-nervous.webp";
import metalheadNormal from "../../assets/mascots/metalhead-normal.webp";
import metalheadRock from "../../assets/mascots/metalhead-rock.webp";
import type { MascotExpression, PlayMascotId } from "./mood";

const ART: Record<PlayMascotId, Record<MascotExpression, string>> = {
  liz: {
    normal: lizNormal,
    animated: lizAnimated,
    nervous: lizNervous,
    frustrated: lizFrustrated,
    rock: lizRock,
  },
  hedgehog: {
    normal: hedgehogNormal,
    animated: hedgehogAnimated,
    nervous: hedgehogNervous,
    frustrated: hedgehogFrustrated,
    rock: hedgehogRock,
  },
  metalhead: {
    normal: metalheadNormal,
    animated: metalheadAnimated,
    nervous: metalheadNervous,
    frustrated: metalheadFrustrated,
    rock: metalheadRock,
  },
};

export function playMascotArt(id: PlayMascotId, expression: MascotExpression): string {
  return ART[id][expression];
}

const FACE: Record<PlayMascotId, Record<MascotExpression, string>> = {
  liz: {
    normal: "Liz tocando",
    animated: "Liz animada",
    nervous: "Liz nervosa",
    frustrated: "Liz frustrada",
    rock: "Liz no auge",
  },
  hedgehog: {
    normal: "Ouriço tocando",
    animated: "Ouriço animado",
    nervous: "Ouriço nervoso",
    frustrated: "Ouriço frustrado",
    rock: "Ouriço no auge",
  },
  metalhead: {
    normal: "Metaleiro tocando",
    animated: "Metaleiro animado",
    nervous: "Metaleiro nervoso",
    frustrated: "Metaleiro frustrado",
    rock: "Metaleiro no auge",
  },
};

export function playMascotLabel(id: PlayMascotId, expression: MascotExpression): string {
  return FACE[id][expression];
}
