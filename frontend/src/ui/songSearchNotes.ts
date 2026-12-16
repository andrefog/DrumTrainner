import { ENCHOR_EMPTY, LOCAL_LIBRARY_EMPTY } from "../enchor/copy";

export type EnchorSearchStatus = "idle" | "loading" | "ready" | "error";

/**
 * Local and Enchor notes stay independent. A local miss must not hide Enchor hits,
 * and an Enchor miss must not reuse the local-library sentence.
 */
export function songSearchNotes(input: {
  query: string;
  localCount: number;
  enchorStatus: EnchorSearchStatus;
  enchorCount: number;
  enchorError: string;
}): { local: string; enchor: string } {
  const text = input.query.trim();
  if (!text) return { local: "", enchor: "" };
  const local = input.localCount > 0 ? "" : LOCAL_LIBRARY_EMPTY;
  if (input.enchorStatus === "idle" || input.enchorStatus === "loading") return { local, enchor: "" };
  if (input.enchorStatus === "error") return { local, enchor: input.enchorError };
  return { local, enchor: input.enchorCount > 0 ? "" : ENCHOR_EMPTY };
}
