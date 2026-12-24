import { parseSong } from "../song/validate";
import type { Song, SongAudio } from "../song/types";

const LOCAL_STEMS = { no_drums: "no_drums", drums: "drums" } as const;

function isEmbeddedUrl(value: string): boolean {
  return value.startsWith("blob:") || value.startsWith("data:");
}

/** Drop object URLs. song.json only keeps file-name references. */
export function chartAudioRefs(audio: SongAudio | undefined, fileName?: string): SongAudio {
  const next: SongAudio = {};
  for (const key of ["backing", "no_drums", "drums", "mix"] as const) {
    const value = audio?.[key];
    if (typeof value === "string" && value.length > 0 && !isEmbeddedUrl(value)) next[key] = value;
  }
  if (fileName && !isEmbeddedUrl(fileName)) next.mix = fileName;
  next.no_drums = LOCAL_STEMS.no_drums;
  next.drums = LOCAL_STEMS.drums;
  return next;
}

export function withStemRefs(song: Song, fileName?: string): Song {
  return { ...song, audio: chartAudioRefs(song.audio, fileName) };
}

/** Recompute note times from ticks so the exported chart matches the new offset. */
export function applyOffset(song: Song, offsetMs: number): Song {
  const parsed = parseSong({ ...song, offsetMs: Math.round(offsetMs) });
  if (!parsed.ok) return { ...song, offsetMs: Math.round(offsetMs) };
  return parsed.song;
}

export function sameChart(a: Song, b: Song): boolean {
  return a.title === b.title && a.resolution === b.resolution && a.source?.fileName === b.source?.fileName;
}

export function shellSong(fileName: string): Song {
  const title = fileName.replace(/\.[^.]+$/, "") || "Áudio local";
  return {
    version: 1,
    title,
    artist: "",
    resolution: 480,
    offsetMs: 0,
    tempo: [{ tick: 0, bpm: 120 }],
    timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
    notes: [],
    audio: chartAudioRefs(undefined, fileName),
    source: { format: "song", fileName, warnings: ["Áudio separado no navegador. O arquivo não foi enviado."] },
  };
}
