import { laneIndex } from "../song/lanes";
import { roundSec, secondsAtTick } from "../song/time";
import type { LaneId, NoteFlags, Song, SongNote } from "../song/types";
import { isCymbalLane, partnerOf } from "./lanes";
import { quantizeTick } from "./types";

export { roundSec };

export type PaintMode = "add" | "remove";

const FLAG_KEYS: (keyof NoteFlags)[] = ["accent", "ghost", "open", "pedal", "cymbal"];

export function cloneNote(note: SongNote): SongNote {
  const copy: SongNote = { ...note };
  if (note.flags) copy.flags = { ...note.flags };
  return copy;
}

export function sortNotes(notes: SongNote[]): SongNote[] {
  return [...notes].sort((a, b) => {
    const tick = (a.tick ?? 0) - (b.tick ?? 0);
    if (tick !== 0) return tick;
    return laneIndex(a.lane) - laneIndex(b.lane);
  });
}

/** Fill `time` from ticks. Copies a note only when its time actually changes. */
export function retime(song: Song): Song {
  const offset = song.offsetMs / 1000;
  let changed = false;
  const notes = song.notes.map((note) => {
    if (note.tick == null) return note;
    const time = roundSec(secondsAtTick(note.tick, song.resolution, song.tempo, offset));
    if (note.time === time) return note;
    changed = true;
    return { ...note, time };
  });
  if (!changed) return song;
  return { ...song, notes: sortNotes(notes) };
}

export function findExact(notes: SongNote[], lane: LaneId, tick: number): SongNote | undefined {
  return notes.find((note) => note.lane === lane && note.tick === tick);
}

/** Note drawn in this grid cell. Off-grid notes snap visually to the nearest line. */
export function noteInCell(notes: SongNote[], lane: LaneId, tick: number, step: number): SongNote | undefined {
  let best: SongNote | undefined;
  let bestDist = Infinity;
  for (const note of notes) {
    if (note.lane !== lane || note.tick == null) continue;
    if (quantizeTick(note.tick, step) !== tick) continue;
    const dist = Math.abs(note.tick - tick);
    if (dist < bestDist) {
      best = note;
      bestDist = dist;
    }
  }
  return best;
}

/** One pass for the grid. Key is `lane:snappedTick`. */
export function occupancy(notes: SongNote[], step: number): Map<string, SongNote> {
  const map = new Map<string, SongNote>();
  for (const note of notes) {
    if (note.tick == null) continue;
    const tick = quantizeTick(note.tick, step);
    const key = `${note.lane}:${tick}`;
    const prev = map.get(key);
    if (!prev || Math.abs((prev.tick ?? 0) - tick) > Math.abs(note.tick - tick)) map.set(key, note);
  }
  return map;
}

export function paintCell(song: Song, lane: LaneId, tick: number, step: number, mode: PaintMode): Song {
  const hit = noteInCell(song.notes, lane, tick, step);
  if (mode === "remove") return hit ? without(song, hit) : song;
  if (hit) return song;
  return insert(song, makeHit(song, lane, tick));
}

export function setVelocity(song: Song, lane: LaneId, tick: number, velocity: number): Song {
  const vel = clampVelocity(velocity);
  return update(song, lane, tick, (note) => {
    if (note.velocity === vel && !note.flags?.accent && !note.flags?.ghost) return note;
    return patchFlags({ ...note, velocity: vel }, { accent: false, ghost: false });
  });
}

export function setAccent(song: Song, lane: LaneId, tick: number, accent: boolean): Song {
  return update(song, lane, tick, (note) => {
    if (accent) return patchFlags({ ...note, velocity: 127 }, { accent: true, ghost: false });
    if (!note.flags?.accent) return note;
    const velocity = note.velocity === 127 ? 100 : note.velocity;
    return patchFlags({ ...note, velocity }, { accent: false });
  });
}

export function setGhost(song: Song, lane: LaneId, tick: number, ghost: boolean): Song {
  return update(song, lane, tick, (note) => {
    if (ghost) return patchFlags({ ...note, velocity: 40 }, { ghost: true, accent: false });
    if (!note.flags?.ghost) return note;
    const velocity = note.velocity === 40 ? 100 : note.velocity;
    return patchFlags({ ...note, velocity }, { ghost: false });
  });
}

export function setOpenHat(song: Song, tick: number, open: boolean): Song {
  return update(song, "hihat", tick, (note) => {
    if (Boolean(note.flags?.open) === open) return note;
    return patchFlags(note, { open, pedal: false, cymbal: true });
  });
}

/** Move a note between its tom and cymbal lane. Swaps when the partner cell is taken. */
export function swapTomCymbal(song: Song, lane: LaneId, tick: number): Song {
  const partner = partnerOf(lane);
  if (!partner) return song;
  const note = findExact(song.notes, lane, tick);
  if (!note) return song;
  const other = findExact(song.notes, partner, tick);
  const moved = retarget(note, partner);
  if (!other) return replace(song, note, moved);
  const swapped = retarget(other, lane);
  return retime({
    ...song,
    notes: song.notes.map((item) => {
      if (item === note) return moved;
      if (item === other) return swapped;
      return item;
    }),
  });
}

export function clampVelocity(velocity: number): number {
  if (!Number.isFinite(velocity)) return 100;
  return Math.max(1, Math.min(127, Math.round(velocity)));
}

function makeHit(song: Song, lane: LaneId, tick: number): SongNote {
  const note: SongNote = {
    tick,
    lane,
    velocity: 100,
    time: roundSec(secondsAtTick(tick, song.resolution, song.tempo, song.offsetMs / 1000)),
  };
  if (isCymbalLane(lane)) note.flags = { cymbal: true };
  return note;
}

function insert(song: Song, note: SongNote): Song {
  return { ...song, notes: sortNotes([...song.notes, note]) };
}

function without(song: Song, target: SongNote): Song {
  return { ...song, notes: song.notes.filter((note) => note !== target) };
}

function replace(song: Song, target: SongNote, next: SongNote): Song {
  return retime({
    ...song,
    notes: song.notes.map((note) => (note === target ? next : note)),
  });
}

function update(song: Song, lane: LaneId, tick: number, change: (note: SongNote) => SongNote): Song {
  const note = findExact(song.notes, lane, tick);
  if (!note) return song;
  const next = change(note);
  if (next === note) return song;
  return replace(song, note, next);
}

function patchFlags(note: SongNote, patch: NoteFlags): SongNote {
  const flags: NoteFlags = { ...note.flags };
  for (const key of FLAG_KEYS) {
    if (patch[key] == null) continue;
    if (patch[key]) flags[key] = true;
    else delete flags[key];
  }
  if (flags.open) delete flags.pedal;
  if (flags.accent) delete flags.ghost;
  if (flags.ghost) delete flags.accent;
  const next: SongNote = { ...note };
  if (Object.keys(flags).length) next.flags = flags;
  else delete next.flags;
  return next;
}

function retarget(note: SongNote, lane: LaneId): SongNote {
  const flags: NoteFlags = {};
  if (isCymbalLane(lane)) flags.cymbal = true;
  if (lane === "hihat" && note.flags?.open) flags.open = true;
  else if (lane === "hihat" && note.flags?.pedal) flags.pedal = true;
  if (note.flags?.accent) flags.accent = true;
  else if (note.flags?.ghost) flags.ghost = true;
  const next: SongNote = { ...note, lane };
  if (Object.keys(flags).length) next.flags = flags;
  else delete next.flags;
  return next;
}
