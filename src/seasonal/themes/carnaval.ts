import type { RegionId } from "../../region/region";
import { isCarnaval } from "../calendar";

export const carnaval = {
  id: "carnaval" as const,
  label: "Carnaval",
  activeOn(date: Date, region: RegionId) {
    void region;
    return isCarnaval(date);
  },
  load: () => import("../decor/carnaval"),
};
