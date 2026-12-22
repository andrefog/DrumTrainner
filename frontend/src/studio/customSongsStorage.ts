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

/** Drop unknown keys and reject records that fail chart validation. */
export function sanitizeCustomSongRecord(input: unknown): CustomSongRecord | null {
  if (!isRecord(input)) return null;
  if (typeof input.id !== "string" || !input.id.trim()) return null;
  if (typeof input.ownerProfileId !== "string" || !input.ownerProfileId.trim()) return null;
  if (typeof input.ownerNameSnapshot !== "string") return null;
  if (!isSongVisibility(input.visibility) || !isSongOrigin(input.origin)) return null;
  const createdAt = typeof input.createdAt === "number" && Number.isFinite(input.createdAt) ? input.createdAt : null;
  const updatedAt = typeof input.updatedAt === "number" && Number.isFinite(input.updatedAt) ? input.updatedAt : null;
  if (createdAt == null || updatedAt == null) return null;
  const parsed = parseChartJson(input.chart);
  if (!parsed.ok) return null;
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
  return record;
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
      const clean = sanitizeCustomSongRecord(record);
      if (!clean) throw new Error("Registro de música inválido.");
      rows.set(clean.id, clean);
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
      const clean = sanitizeCustomSongRecord(record);
      if (!clean) throw new Error("Registro de música inválido.");
      if (typeof indexedDB === "undefined") throw new Error("IndexedDB indisponível.");
      const db = await openDb();
      try {
        await request(db.transaction(STORE, "readwrite").objectStore(STORE).put(clean));
      } finally {
        db.close();
      }
    },
    async delete(id) {
      if (typeof indexedDB === "undefined") return;
      const db = await openDb();
      try {
        await request(db.transaction(STORE, "readwrite").objectStore(STORE).delete(id));
      } finally {
        db.close();
      }
    },
    async clear() {
      if (typeof indexedDB === "undefined") return;
      const db = await openDb();
      try {
        await request(db.transaction(STORE, "readwrite").objectStore(STORE).clear());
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
