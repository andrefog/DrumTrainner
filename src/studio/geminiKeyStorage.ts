import type { KeyValueStorage } from "../learn/storage";
import { learnLocalStorage } from "../learn/storage";

export const GEMINI_KEY_STORAGE_KEY = "drumtrainner.studio.geminiKey.v1";

export function readGeminiApiKey(storage: KeyValueStorage = learnLocalStorage): string | null {
  const value = storage.get(GEMINI_KEY_STORAGE_KEY)?.trim() ?? "";
  return value ? value : null;
}

export function saveGeminiApiKey(key: string, storage: KeyValueStorage = learnLocalStorage): { ok: true } | { ok: false; error: string } {
  const trimmed = key.trim();
  if (!trimmed) return { ok: false, error: "Cole a chave do Gemini antes de salvar." };
  if (trimmed.length < 20) return { ok: false, error: "Essa chave parece curta demais. Confira se copiou a chave inteira." };
  storage.set(GEMINI_KEY_STORAGE_KEY, trimmed);
  return { ok: true };
}

export function clearGeminiApiKey(storage: KeyValueStorage = learnLocalStorage): void {
  storage.remove(GEMINI_KEY_STORAGE_KEY);
}

export function hasGeminiApiKey(storage: KeyValueStorage = learnLocalStorage): boolean {
  return readGeminiApiKey(storage) != null;
}
