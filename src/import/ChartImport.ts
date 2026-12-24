import {
  defaultAudioChoice,
  scoreAudioFromChoice,
  type AudioChoice,
  type AudioRole,
} from "./playback";
import { openImport, type BuiltImport, type ImportSession, type NamedBytes, type PackedAudio } from "./session";
import type { Difficulty } from "./drumMap";
import type { Song } from "../song/types";
import type { ScoreAudio } from "../types/score";

export type LiveAudio = PackedAudio & { url: string };

type UrlFactory = (data: Uint8Array, name: string) => string;

/**
 * Chart import session: file ingest, track and difficulty choice, validation
 * messages, and the song plus local audio refs handed to the player.
 * Object URLs are created by an injected factory so tests stay off the DOM.
 */
export class ChartImport {
  session: ImportSession | null = null;
  error = "";
  busy = false;
  track = 0;
  difficulty: Difficulty = "expert";
  choice: AudioChoice = "none";
  liveAudio: LiveAudio[] = [];
  override: { name: string; url: string } | null = null;
  private urls: string[] = [];

  constructor(
    private createUrl: UrlFactory = () => "",
    private revokeUrl: (url: string) => void = () => {},
  ) {}

  load(files: NamedBytes[]): void {
    this.busy = true;
    this.error = "";
    try {
      this.replaceSession(openImport(files));
    } catch (caught) {
      this.session = null;
      this.liveAudio = [];
      this.override = null;
      this.error = caught instanceof Error ? caught.message : "Falha ao importar.";
    } finally {
      this.busy = false;
    }
  }

  setTrack(index: number): void {
    this.track = index;
  }

  setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
  }

  setChoice(choice: AudioChoice): void {
    this.choice = choice;
  }

  attachLocalAudio(name: string, url: string): void {
    if (url) this.urls.push(url);
    this.override = { name, url };
    this.choice = "file";
  }

  built(): { built: BuiltImport } | { error: string } | null {
    if (!this.session) return null;
    try {
      return { built: this.session.build(this.track, this.difficulty) };
    } catch (caught) {
      return { error: caught instanceof Error ? caught.message : "Falha ao montar o chart." };
    }
  }

  playback(): ScoreAudio {
    const map: Partial<Record<AudioRole, string>> = {};
    for (const file of this.liveAudio) {
      if (file.url) map[file.role] = file.url;
    }
    return scoreAudioFromChoice(map, this.choice, this.override?.url);
  }

  songForDisk(): Song | null {
    const result = this.built();
    if (!result || "error" in result) return null;
    const song = result.built.song;
    if (!this.override) return song;
    return { ...song, audio: { ...song.audio, mix: this.override.name } };
  }

  /** Compact pill for the main screen. */
  pill(): string {
    const result = this.built();
    if (this.error) return "Chart com erro";
    if (!result || "error" in result) return "Sem chart";
    const song = result.built.song;
    return song.artist ? `${song.artist} — ${song.title}` : song.title;
  }

  private replaceSession(next: ImportSession): void {
    for (const url of this.urls) this.revokeUrl(url);
    this.urls = [];
    this.liveAudio = next.audio.map((file) => {
      const url = this.createUrl(file.data, file.name);
      if (url) this.urls.push(url);
      // The Blob already owns the bytes. Drop the package copy so a long song can be collected.
      file.data = new Uint8Array(0);
      return { role: file.role, name: file.name, data: file.data, url };
    });
    this.session = next;
    this.track = next.defaultTrack;
    this.difficulty = next.defaultDifficulty;
    this.choice = defaultAudioChoice(this.liveAudio.map((file) => file.role));
    this.override = null;
  }
}

export function browserChartImport(): ChartImport {
  return new ChartImport(
    (data, name) => URL.createObjectURL(new Blob([blobPart(data)], { type: mimeFor(name) })),
    (url) => URL.revokeObjectURL(url),
  );
}

/** A standalone buffer can go straight into the Blob. A view of a larger buffer is copied once. */
function blobPart(data: Uint8Array): ArrayBuffer {
  if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength && data.buffer instanceof ArrayBuffer) {
    return data.buffer;
  }
  const copy = new ArrayBuffer(data.byteLength);
  new Uint8Array(copy).set(data);
  return copy;
}

function mimeFor(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "mp3":
      return "audio/mpeg";
    case "wav":
      return "audio/wav";
    case "ogg":
    case "opus":
      return "audio/ogg";
    case "flac":
      return "audio/flac";
    case "m4a":
      return "audio/mp4";
    default:
      return "application/octet-stream";
  }
}

export function filesToNamed(files: File[]): Promise<NamedBytes[]> {
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      path: file.webkitRelativePath || file.name,
      data: new Uint8Array(await file.arrayBuffer()),
    })),
  );
}
