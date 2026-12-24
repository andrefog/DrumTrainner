import type { RegionId } from "../../region/region";
import { isHalloween } from "../calendar";

export const halloween = {
  id: "halloween" as const,
  label: "Halloween",
  activeOn(date: Date, region: RegionId) {
    void region;
    return isHalloween(date);
  },
  load: () => import("../decor/halloween"),
};
