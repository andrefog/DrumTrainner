import type { Song } from "./types";

export function downloadSong(song: Song) {
  const blob = new Blob([JSON.stringify(song, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safe = song.title.replace(/[^\w\u00C0-\u024f\- ]+/g, "").trim() || "song";
  link.href = url;
  link.download = `${safe}.song.json`;
  link.click();
  URL.revokeObjectURL(url);
}
