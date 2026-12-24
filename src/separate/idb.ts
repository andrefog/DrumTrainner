import type { Stereo } from "./audio";
import { stereoBytes } from "./audio";
import { stemCacheKey } from "./hash";

const DB_NAME = "drumtrainner-stems";
const STORE = "songs";
const DB_VERSION = 1;

export type StoredSeparation = {
  key: string;
  hash: string;
  fileName: string;
  createdAt: number;
  sampleRate: number;
  samples: number;
  drums: Stereo;
  noDrums: Stereo;
  bass?: Stereo;
  other?: Stereo;
  vocals?: Stereo;
  source?: ArrayBuffer;
  sourceType?: string;
  bytes: number;
};

type RecordWire = Omit<StoredSeparation, "drums" | "noDrums" | "bass" | "other" | "vocals"> & {
  drums: WireStereo;
  noDrums: WireStereo;
  bass?: WireStereo;
  other?: WireStereo;
  vocals?: WireStereo;
};

type WireStereo = { left: ArrayBuffer; right: ArrayBuffer };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

export async function readSeparation(hash: string): Promise<StoredSeparation | null> {
  const db = await openDb();
  try {
    const wire = await requestToPromise<RecordWire | undefined>(
      db.transaction(STORE, "readonly").objectStore(STORE).get(stemCacheKey(hash)),
    );
    return wire ? fromWire(wire) : null;
  } finally {
    db.close();
  }
}

export async function writeSeparation(record: StoredSeparation): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(toWire(record));
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function listSeparationUsage(): Promise<{ songs: number; bytes: number }> {
  const db = await openDb();
  try {
    const rows = await requestToPromise<RecordWire[]>(
      db.transaction(STORE, "readonly").objectStore(STORE).getAll(),
    );
    const list = rows ?? [];
    return {
      songs: list.length,
      bytes: list.reduce((sum, row) => sum + (row.bytes || 0), 0),
    };
  } finally {
    db.close();
  }
}

export async function clearSeparations(): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export function separationBytes(parts: {
  drums: Stereo;
  noDrums: Stereo;
  bass?: Stereo;
  other?: Stereo;
  vocals?: Stereo;
  source?: ArrayBuffer;
}): number {
  let bytes = stereoBytes(parts.drums) + stereoBytes(parts.noDrums);
  if (parts.bass) bytes += stereoBytes(parts.bass);
  if (parts.other) bytes += stereoBytes(parts.other);
  if (parts.vocals) bytes += stereoBytes(parts.vocals);
  if (parts.source) bytes += parts.source.byteLength;
  return bytes;
}

function toWire(record: StoredSeparation): RecordWire {
  return {
    ...record,
    drums: wireStereo(record.drums),
    noDrums: wireStereo(record.noDrums),
    bass: record.bass ? wireStereo(record.bass) : undefined,
    other: record.other ? wireStereo(record.other) : undefined,
    vocals: record.vocals ? wireStereo(record.vocals) : undefined,
  };
}

function fromWire(wire: RecordWire): StoredSeparation {
  return {
    ...wire,
    drums: unwire(wire.drums),
    noDrums: unwire(wire.noDrums),
    bass: wire.bass ? unwire(wire.bass) : undefined,
    other: wire.other ? unwire(wire.other) : undefined,
    vocals: wire.vocals ? unwire(wire.vocals) : undefined,
  };
}

function wireStereo(stereo: Stereo): WireStereo {
  return { left: toArrayBuffer(stereo.left), right: toArrayBuffer(stereo.right) };
}

function unwire(stereo: WireStereo): Stereo {
  return { left: new Float32Array(stereo.left), right: new Float32Array(stereo.right) };
}

/** Reuse the backing ArrayBuffer directly when exact-sized to avoid cloning +573 MB during IDB save. */
function toArrayBuffer(samples: Float32Array): ArrayBuffer {
  if (
    samples.buffer instanceof ArrayBuffer &&
    samples.byteOffset === 0 &&
    samples.byteLength === samples.buffer.byteLength
  ) {
    return samples.buffer;
  }
  const copy = new ArrayBuffer(samples.byteLength);
  new Float32Array(copy).set(samples);
  return copy;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}
