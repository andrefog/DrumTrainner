import { parseChartJson } from "./chartIo";
import {
  isSongOrigin,
  isSongVisibility,
  type CustomSongRecord,
  type SongVisibility,
} from "./types";

export type CustomSongListQuery = {
  viewerProfileId: string;
  ownerProfileId?: string;
  visibility?: SongVisibility;
};

export interface CustomSongsRepository {
  list(query?: CustomSongListQuery): Promise<CustomSongRecord[]>;
  get(id: string): Promise<CustomSongRecord | null>;
  put(record: CustomSongRecord): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}

const DB_NAME = "drumtrainner-studio";
const STORE = "custom-songs";
const DB_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type CustomSongRecordValidation =
  | { ok: true; record: CustomSongRecord }
  | { ok: false; errors: string[] };

function formatChartValidationErrors(errors: readonly string[]): string[] {
  return errors.map((entry) =>
    entry === "title é obrigatório" ? "Informe um título para salvar a música." : entry,
  );
}

/** Validate and sanitize a custom song record, returning specific PT-BR errors on failure. */
export function validateCustomSongRecord(input: unknown): CustomSongRecordValidation {
  if (!isRecord(input)) return { ok: false, errors: ["Registro de música inválido."] };
  if (typeof input.id !== "string" || !input.id.trim()) {
    return { ok: false, errors: ["Identificador da música inválido."] };
  }
  if (typeof input.ownerProfileId !== "string" || !input.ownerProfileId.trim()) {
    return { ok: false, errors: ["Perfil do autor inválido."] };
  }
  if (typeof input.ownerNameSnapshot !== "string") {
    return { ok: false, errors: ["Nome do autor inválido."] };
  }
  if (!isSongVisibility(input.visibility) || !isSongOrigin(input.origin)) {
    return { ok: false, errors: ["Visibilidade ou origem da música inválida."] };
  }
  const createdAt = typeof input.createdAt === "number" && Number.isFinite(input.createdAt) ? input.createdAt : null;
  const updatedAt = typeof input.updatedAt === "number" && Number.isFinite(input.updatedAt) ? input.updatedAt : null;
  if (createdAt == null || updatedAt == null) {
    return { ok: false, errors: ["Data do registro de música inválida."] };
  }
  const parsed = parseChartJson(input.chart);
  if (!parsed.ok) {
    return { ok: false, errors: formatChartValidationErrors(parsed.errors) };
  }
  const record: CustomSongRecord = {
    id: input.id.trim(),
    ownerProfileId: input.ownerProfileId.trim(),
    ownerNameSnapshot: input.ownerNameSnapshot.trim() || "Jogador",
    visibility: input.visibility,
    origin: input.origin,
    createdAt,
    updatedAt,
    chart: parsed.chart,
  };
  if (typeof input.sourceSongId === "string" && input.sourceSongId.trim()) {
    record.sourceSongId = input.sourceSongId.trim();
  }
  if (typeof input.sourceOwnerNameSnapshot === "string" && input.sourceOwnerNameSnapshot.trim()) {
    record.sourceOwnerNameSnapshot = input.sourceOwnerNameSnapshot.trim();
  }
  return { ok: true, record };
}

/** Drop unknown keys and reject records that fail chart validation. */
export function sanitizeCustomSongRecord(input: unknown): CustomSongRecord | null {
  const result = validateCustomSongRecord(input);
  return result.ok ? result.record : null;
}

export function filterSongsForViewer(
  records: readonly CustomSongRecord[],
  query: CustomSongListQuery,
): CustomSongRecord[] {
  return records.filter((record) => {
    if (query.ownerProfileId && record.ownerProfileId !== query.ownerProfileId) return false;
    if (query.visibility && record.visibility !== query.visibility) return false;
    if (record.visibility === "public") return true;
    return record.ownerProfileId === query.viewerProfileId;
  });
}

export function createMemoryCustomSongsRepository(
  seed: readonly CustomSongRecord[] = [],
): CustomSongsRepository {
  const rows = new Map<string, CustomSongRecord>();
  for (const item of seed) {
    const clean = sanitizeCustomSongRecord(item);
    if (clean) rows.set(clean.id, clean);
  }
  return {
    async list(query) {
      const all = [...rows.values()].map((record) => sanitizeCustomSongRecord(record)).filter((row): row is CustomSongRecord => row != null);
      if (!query) return all;
      return filterSongsForViewer(all, query);
    },
    async get(id) {
      const row = rows.get(id);
      return row ? sanitizeCustomSongRecord(row) : null;
    },
    async put(record) {
      const checked = validateCustomSongRecord(record);
      if (!checked.ok) throw new Error(checked.errors.join(" "));
      rows.set(checked.record.id, checked.record);
    },
    async delete(id) {
      rows.delete(id);
    },
    async clear() {
      rows.clear();
    },
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("ownerProfileId", "ownerProfileId", { unique: false });
        store.createIndex("visibility", "visibility", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB"));
  });
}

function formatIndexedDbError(err: unknown): Error {
  if (err instanceof DOMException && err.name === "QuotaExceededError") {
    return new Error("Espaço de armazenamento cheio no navegador. Exclua músicas antigas para salvar.");
  }
  if (err instanceof Error && err.message) return err;
  return new Error("Não foi possível gravar a música no armazenamento local.");
}

function runWriteTransaction(
  db: IDBDatabase,
  work: (store: IDBObjectStore) => IDBRequest,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    let settled = false;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(formatIndexedDbError(err));
    };
    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    tx.onerror = () => fail(tx.error);
    tx.onabort = () => fail(tx.error);
    const req = work(tx.objectStore(STORE));
    req.onerror = () => fail(req.error);
  });
}

export function createIndexedDbCustomSongsRepository(): CustomSongsRepository {
  return {
    async list(query) {
      if (typeof indexedDB === "undefined") return [];
      const db = await openDb();
      try {
        const raw = await request<unknown[]>(db.transaction(STORE, "readonly").objectStore(STORE).getAll());
        const all = raw.map(sanitizeCustomSongRecord).filter((row): row is CustomSongRecord => row != null);
        if (!query) return all;
        return filterSongsForViewer(all, query);
      } finally {
        db.close();
      }
    },
    async get(id) {
      if (typeof indexedDB === "undefined") return null;
      const db = await openDb();
      try {
        const raw = await request<unknown>(db.transaction(STORE, "readonly").objectStore(STORE).get(id));
        return sanitizeCustomSongRecord(raw);
      } finally {
        db.close();
      }
    },
    async put(record) {
      const checked = validateCustomSongRecord(record);
      if (!checked.ok) throw new Error(checked.errors.join(" "));
      if (typeof indexedDB === "undefined") {
        throw new Error("Armazenamento local indisponível neste navegador.");
      }
      const db = await openDb();
      try {
        await runWriteTransaction(db, (store) => store.put(checked.record));
      } finally {
        db.close();
      }
    },
    async delete(id) {
      if (typeof indexedDB === "undefined") return;
      const db = await openDb();
      try {
        await runWriteTransaction(db, (store) => store.delete(id));
      } finally {
        db.close();
      }
    },
    async clear() {
      if (typeof indexedDB === "undefined") return;
      const db = await openDb();
      try {
        await runWriteTransaction(db, (store) => store.clear());
      } finally {
        db.close();
      }
    },
  };
}

let defaultRepository: CustomSongsRepository | null = null;

export function getDefaultCustomSongsRepository(): CustomSongsRepository {
  if (!defaultRepository) defaultRepository = createIndexedDbCustomSongsRepository();
  return defaultRepository;
}

export function setDefaultCustomSongsRepository(repository: CustomSongsRepository | null): void {
  defaultRepository = repository;
}
