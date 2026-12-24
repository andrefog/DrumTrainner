import type { RegionId } from "../../region/region";
import { isNamorados } from "../calendar";

export const namorados = {
  id: "namorados" as const,
  label: "Dia dos Namorados",
  activeOn: (date: Date, region: RegionId) => isNamorados(date, region),
  load: () => import("../decor/namorados"),
};
