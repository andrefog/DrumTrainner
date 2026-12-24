import type { RegionId } from "../../region/region";
import { isNatal } from "../calendar";

export const natal = {
  id: "natal" as const,
  label: "Natal",
  activeOn(date: Date, region: RegionId) {
    void region;
    return isNatal(date);
  },
  load: () => import("../decor/natal"),
};
