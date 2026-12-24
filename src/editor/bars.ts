import type { Song, SongNote } from "../song/types";
import type { EditorDoc } from "./types";
import { barStartTick, barWidthTicks } from "./meter";
import { cloneNote, retime, sortNotes } from "./notes";

/** Notes stored with ticks relative to the start of the copied bar. */
export type BarClip = {
  notes: SongNote[];
};

export function copyBar(doc: EditorDoc, index: number): BarClip {
  const start = barStartTick(doc.song, index);
  const end = start + barWidthTicks(doc.song);
  const notes = doc.song.notes
    .filter((note) => note.tick != null && note.tick >= start && note.tick < end)
    .map((note) => {
      const copy = cloneNote(note);
      copy.tick = (note.tick ?? 0) - start;
      delete copy.time;
      return copy;
    });
  return { notes };
}

export function pasteBar(doc: EditorDoc, index: number, clip: BarClip): EditorDoc {
  const width = barWidthTicks(doc.song);
  const start = barStartTick(doc.song, index);
  const end = start + width;
  const kept = doc.song.notes.filter((note) => {
    const tick = note.tick ?? 0;
    return tick < start || tick >= end;
  });
  const pasted = clip.notes
    .filter((note) => {
      const tick = note.tick ?? 0;
      return tick >= 0 && tick < width;
    })
    .map((note) => {
      const copy = cloneNote(note);
      copy.tick = start + (note.tick ?? 0);
      delete copy.time;
      return copy;
    });
  return { ...doc, song: retime({ ...doc.song, notes: sortNotes([...kept, ...pasted]) }) };
}

export function clearBar(doc: EditorDoc, index: number): EditorDoc {
  return pasteBar(doc, index, { notes: [] });
}

export function duplicateBar(doc: EditorDoc, index: number): EditorDoc {
  const clip = copyBar(doc, index);
  return pasteBar(addBar(doc, index + 1), index + 1, clip);
}

/** Insert an empty bar before `index`. `index === barCount` appends. */
export function addBar(doc: EditorDoc, index: number): EditorDoc {
  const at = clampIndex(index, doc.barCount);
  const width = barWidthTicks(doc.song);
  return {
    song: shiftTicks(doc.song, at * width, width),
    barCount: doc.barCount + 1,
  };
}

export function removeBar(doc: EditorDoc, index: number): EditorDoc {
  if (doc.barCount <= 1) return doc;
  const at = clampIndex(index, doc.barCount - 1);
  const width = barWidthTicks(doc.song);
  const start = at * width;
  const end = start + width;
  const kept = doc.song.notes.filter((note) => {
    const tick = note.tick ?? 0;
    return tick < start || tick >= end;
  });
  const sections = doc.song.sections?.filter((section) => section.tick < start || section.tick >= end);
  const stripped = shiftTicks({ ...doc.song, notes: kept, sections }, end, -width);
  if (stripped.sections && stripped.sections.length === 0) delete stripped.sections;
  return { song: stripped, barCount: doc.barCount - 1 };
}

function clampIndex(index: number, max: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(max, Math.floor(index)));
}

function shiftTicks(song: Song, fromTick: number, delta: number): Song {
  if (delta === 0) return song;
  const tempo = shiftEvents(song.tempo, fromTick, delta, true);
  const timeSignatures = shiftEvents(song.timeSignatures, fromTick, delta, true);
  const next: Song = { ...song, tempo, timeSignatures };
  if (song.sections) next.sections = shiftEvents(song.sections, fromTick, delta, false);
  next.notes = song.notes.map((note) => {
    const tick = note.tick ?? 0;
    if (tick < fromTick) return note;
    const copy = cloneNote(note);
    copy.tick = tick + delta;
    delete copy.time;
    return copy;
  });
  return retime(next);
}

function shiftEvents<T extends { tick: number }>(events: T[], fromTick: number, delta: number, keepOrigin: boolean): T[] {
  return events.map((event) => {
    if (event.tick < fromTick) return event;
    if (keepOrigin && event.tick === 0) return event;
    return { ...event, tick: Math.max(0, event.tick + delta) };
  });
}
