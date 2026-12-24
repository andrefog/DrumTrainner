import { sanitizeProgressSave, type ProgressSave } from "../learn/progress";
import { clearSeparations } from "../separate/idb";
import { clearModelCache } from "../separate/modelCache";
import { parseGlobalSettings, type GlobalSettings } from "./globalSettings";

export const BACKUP_APP_ID = "drumtrainner";
export const BACKUP_VERSION = 1;
/** Guard against accidentally loading oversized / non-backup files into JSON.parse. */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export type AppBackupPayload = {
  app: typeof BACKUP_APP_ID;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  globalSettings: GlobalSettings;
  profiles: ProgressSave;
};

export type BackupImportResult =
  | {
      ok: true;
      data: AppBackupPayload;
      summary: { profileCount: number; exportedAt: string };
    }
  | {
      ok: false;
      error: string;
    };

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (FORBIDDEN_KEYS.has(key)) return undefined;
    return value;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Serializes all profiles, progress, and global settings into a versioned JSON backup string.
 */
export function exportAppBackup(input: {
  profilesState: ProgressSave;
  globalSettings: GlobalSettings;
  exportedAt?: string;
}): string {
  const payload: AppBackupPayload = {
    app: BACKUP_APP_ID,
    version: BACKUP_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    globalSettings: parseGlobalSettings(input.globalSettings),
    profiles: sanitizeProgressSave(input.profilesState),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and strictly validates an imported JSON backup file without mutating live stores.
 */
export function parseAppBackup(rawJson: string): BackupImportResult {
  if (typeof rawJson !== "string" || rawJson.trim().length === 0) {
    return { ok: false, error: "Arquivo de backup vazio." };
  }
  if (rawJson.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: "O arquivo é grande demais para um backup do DrumTrainer." };
  }

  let parsed: unknown;
  try {
    parsed = safeJsonParse(rawJson);
  } catch {
    return { ok: false, error: "Arquivo JSON inválido ou corrompido." };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: "Estrutura de backup inválida." };
  }
  if (parsed.app !== BACKUP_APP_ID) {
    return { ok: false, error: "Este arquivo não pertence ao DrumTrainer." };
  }
  if (parsed.version !== BACKUP_VERSION) {
    return { ok: false, error: "Versão de backup não suportada." };
  }
  if (!isRecord(parsed.profiles) || !Array.isArray(parsed.profiles.players)) {
    return { ok: false, error: "Backup sem lista válida de perfis." };
  }
  if (!isRecord(parsed.globalSettings)) {
    return { ok: false, error: "Backup sem configurações globais válidas." };
  }

  const profiles = sanitizeProgressSave(parsed.profiles);
  const globalSettings = parseGlobalSettings(parsed.globalSettings);
  const exportedAt = typeof parsed.exportedAt === "string" ? parsed.exportedAt : "";

  return {
    ok: true,
    data: {
      app: BACKUP_APP_ID,
      version: BACKUP_VERSION,
      exportedAt,
      globalSettings,
      profiles,
    },
    summary: {
      profileCount: profiles.players.length,
      exportedAt,
    },
  };
}

/**
 * Triggers a browser file download for a backup JSON string.
 */
export function downloadBackupFile(jsonContent: string, now = new Date()): void {
  const stamp = now.toISOString().slice(0, 10);
  const blob = new Blob([jsonContent], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `drumtrainer-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Clears local stem separation caches (IndexedDB + HTDemucs Cache API) without deleting user profiles.
 */
export async function clearAppCache(): Promise<{ clearedStems: boolean; clearedModel: boolean }> {
  let clearedStems = false;
  let clearedModel = false;
  try {
    await clearSeparations();
    clearedStems = true;
  } catch {
    clearedStems = false;
  }
  try {
    await clearModelCache();
    clearedModel = true;
  } catch {
    clearedModel = false;
  }
  return { clearedStems, clearedModel };
}
