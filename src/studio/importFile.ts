import { parseChartFile, parseChartJson } from "./chartIo";
import { transcribeSheetImage } from "./geminiSheet";
import { parseMidiFile } from "./midiImport";
import { parseMusicXmlFile } from "./musicXmlImport";
import type { ChartParseResult } from "./types";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function isSheetImageFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return IMAGE_TYPES.has(file.type) || /\.(png|jpe?g|webp)$/.test(name);
}

export async function parseStudioImportFile(file: File): Promise<ChartParseResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".json")) return parseChartFile(file);
  if (name.endsWith(".mid") || name.endsWith(".midi")) return parseMidiFile(file);
  if (name.endsWith(".musicxml") || name.endsWith(".xml")) return parseMusicXmlFile(file);
  if (isSheetImageFile(file)) return parseSheetImage(file);
  return { ok: false, errors: ["Formato não suportado. Use JSON, MIDI, MusicXML ou imagem PNG/JPG/WEBP."] };
}

async function parseSheetImage(file: File): Promise<ChartParseResult> {
  if (file.size > 4_000_000) return { ok: false, errors: ["A imagem é grande demais (máx. 4 MB)."] };
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return transcribeSheetImage({
    mimeType: file.type || "image/png",
    imageBase64: btoa(binary),
  });
}

export { parseChartJson };
