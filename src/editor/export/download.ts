import type { Song } from "../../song/types";
import { songToChart } from "./chartText";
import { songToMidi } from "./midiFile";
import { songToJson } from "./songJson";

export type ExportFormat = "json" | "chart" | "mid";

export type ExportFile = {
  filename: string;
  mime: string;
  data: BlobPart;
};

export function fileStem(title: string): string {
  const safe = title.replace(/[^\w\u00C0-\u024f\- ]+/g, "").trim();
  return safe || "exercicio";
}

export function buildExport(song: Song, format: ExportFormat): ExportFile {
  const stem = fileStem(song.title);
  if (format === "json") {
    return { filename: `${stem}.json`, mime: "application/json", data: songToJson(song) };
  }
  if (format === "chart") {
    return { filename: `${stem}.chart`, mime: "text/plain;charset=utf-8", data: songToChart(song) };
  }
  const bytes = songToMidi(song);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return { filename: `${stem}.mid`, mime: "audio/midi", data: copy };
}

export function downloadExport(file: ExportFile) {
  const blob = new Blob([file.data], { type: file.mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.filename;
  link.click();
  URL.revokeObjectURL(url);
}
