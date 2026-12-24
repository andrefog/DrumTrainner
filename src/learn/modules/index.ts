import { loadCurriculum } from "../curriculum";
import { MODULE_0 } from "./m0";
import { MODULE_1 } from "./m1";
import { MODULE_2 } from "./m2";
import { MODULE_3 } from "./m3";
import { MODULE_4 } from "./m4";
import { MODULE_5 } from "./m5";
import { MODULE_6 } from "./m6";
import { MODULE_7 } from "./m7";
import { MODULE_8 } from "./m8";

const MODULES = [MODULE_0, MODULE_1, MODULE_2, MODULE_3, MODULE_4, MODULE_5, MODULE_6, MODULE_7, MODULE_8];

export const STARTER_CURRICULUM = loadCurriculum(
  MODULES.map((module) => module.unit),
  MODULES.flatMap((module) => module.lessons),
);

export const PEGADA_COUNT = STARTER_CURRICULUM.lessons.filter((lesson) => lesson.pegada).length;
export const MODULE_COUNT = STARTER_CURRICULUM.units.length;
export const LESSON_COUNT = STARTER_CURRICULUM.lessons.length;
