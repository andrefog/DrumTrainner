import { describe, expect, it } from "vitest";
import { ENCHOR_EMPTY, LOCAL_LIBRARY_EMPTY } from "../enchor/copy";
import { songSearchNotes } from "./songSearchNotes";

describe("song search notes", () => {
  it("keeps Enchor hits visible when the local library has nothing with that start", () => {
    const notes = songSearchNotes({
      query: "limp bizkit",
      localCount: 0,
      enchorStatus: "ready",
      enchorCount: 15,
      enchorError: "",
    });
    expect(notes.local).toBe(LOCAL_LIBRARY_EMPTY);
    expect(notes.enchor).toBe("");
  });

  it("gives Enchor its own empty sentence instead of the local-library one", () => {
    const notes = songSearchNotes({
      query: "zzz",
      localCount: 0,
      enchorStatus: "ready",
      enchorCount: 0,
      enchorError: "",
    });
    expect(notes.local).toBe("Nenhuma música com esse começo.");
    expect(notes.enchor).toBe(ENCHOR_EMPTY);
    expect(notes.enchor).not.toBe(notes.local);
  });

  it("stays quiet while Enchor is still searching", () => {
    const notes = songSearchNotes({
      query: "break",
      localCount: 0,
      enchorStatus: "loading",
      enchorCount: 0,
      enchorError: "",
    });
    expect(notes.local).toBe(LOCAL_LIBRARY_EMPTY);
    expect(notes.enchor).toBe("");
  });
});
