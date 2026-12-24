import type { NamedBytes } from "../import/bytes";
import type { Song } from "../song/types";
import {
  emptySongShelf,
  parseSongShelf,
  referencedSongIds,
  serializeSongShelf,
  type SongShelfState,
} from "./shelf";

const SHELF_KEY_PREFIX = "drumtrainner.songShelf.v1:";
const DB_NAME = "drumtrainner-song-shelf";
const STORE = "payloads";
const DB_VERSION = 1;

export type StoredSongPayload =
  | { kind: "package"; files: { name: string; buffer: ArrayBuffer }[] }
  | { kind: "local"; song: Song };

type WireRow = {
  id: string;
  payload: StoredSongPayload;
};

export function shelfStorageKey(profileId: string): string {
  return `${SHELF_KEY_PREFIX}${profileId}`;
}

export function readShelfState(profileId: string | null): SongShelfState {
  if (!profileId) return emptySongShelf();
  try {
    return parseSongShelf(globalThis.localStorage?.getItem(shelfStorageKey(profileId)) ?? null);
  } catch {
    return emptySongShelf();
  }
}

export function writeShelfState(profileId: string | null, state: SongShelfState) {
  if (!profileId) return;
  try {
    globalThis.localStorage?.setItem(shelfStorageKey(profileId), serializeSongShelf(state));
  } catch {
    /* ignore storage quota / private mode */
  }
}

/** Collect song IDs referenced by EVERY profile so IndexedDB GC never evicts another profile's songs. */
export function allProfilesReferencedSongIds(): Set<string> {
  const keep = new Set<string>();
  try {
    const storage = globalThis.localStorage;
    if (!storage) return keep;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(SHELF_KEY_PREFIX)) continue;
      const shelf = parseSongShelf(storage.getItem(key));
      for (const id of referencedSongIds(shelf)) keep.add(id);
    }
  } catch {
    /* ignore storage access issues */
  }
  return keep;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB"));
  });
}

function idbPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB"));
  });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

export async function writePackagePayload(id: string, files: readonly NamedBytes[]): Promise<void> {
  if (typeof indexedDB === "undefined" || files.length === 0) return;
  const db = await openDb();
  try {
    const row: WireRow = {
      id,
      payload: {
        kind: "package",
        files: files.map((file) => ({ name: file.name, buffer: toArrayBuffer(file.data) })),
      },
    };
    await idbPromise(db.transaction(STORE, "readwrite").objectStore(STORE).put(row));
  } finally {
    db.close();
  }
}

export async function writeLocalPayload(id: string, song: Song): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  try {
    const row: WireRow = { id, payload: { kind: "local", song } };
    await idbPromise(db.transaction(STORE, "readwrite").objectStore(STORE).put(row));
  } finally {
    db.close();
  }
}

export async function readSongPayload(id: string): Promise<
  | { kind: "package"; files: NamedBytes[] }
  | { kind: "local"; song: Song }
  | null
> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  try {
    const row = await idbPromise<WireRow | undefined>(
      db.transaction(STORE, "readonly").objectStore(STORE).get(id),
    );
    if (!row) return null;
    if (row.payload.kind === "package") {
      return {
        kind: "package",
        files: row.payload.files.map((item) => ({ name: item.name, data: new Uint8Array(item.buffer) })),
      };
    }
    return { kind: "local", song: row.payload.song };
  } finally {
    db.close();
  }
}

/** Delete cached song blobs that are no longer referenced by history, favorites, or lastSongId. */
export async function pruneSongPayloads(keepIds: ReadonlySet<string>): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const keys = await idbPromise<IDBValidKey[]>(store.getAllKeys());
    for (const key of keys ?? []) {
      if (typeof key === "string" && !keepIds.has(key)) {
        store.delete(key);
      }
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB"));
    });
  } finally {
    db.close();
  }
}
