import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LaneId, SongNote } from "../song/types";
import { openImport, type BuiltImport } from "./session";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

export function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join(fixtureDir, name)));
}

export function fixtureText(name: string): string {
  return readFileSync(join(fixtureDir, name), "utf8");
}

export function importNamed(name: string, data: Uint8Array | string): BuiltImport {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return openImport([{ name, data: bytes }]).build(0, "expert");
}

export function noteAt(notes: SongNote[], tick: number, lane: LaneId): SongNote {
  const found = notes.find((note) => note.tick === tick && note.lane === lane);
  if (!found) throw new Error(`missing ${lane} @ ${tick}`);
  return found;
}
