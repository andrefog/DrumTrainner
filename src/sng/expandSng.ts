import { audioRoleForName, fileBase } from "../import/audioFiles";
import { ImportError, type NamedBytes } from "../import/bytes";
import { parseSng, readSngEntry, songIniFromMetadata, type SngEntry, type SngPackage } from "./parseSng";

const MAX_ENTRY = 256 * 1024 * 1024;

/** Chart, MIDI, song.ini, and recognized audio stems. Art and video stay in the container. */
export function expandSng(file: NamedBytes): NamedBytes[] {
  let pkg: SngPackage;
  try {
    pkg = parseSng(file.data);
  } catch (err) {
    throw new ImportError(err instanceof Error ? err.message : "Não foi possível abrir o .sng.");
  }

  const out: NamedBytes[] = [];
  const ini = songIniFromMetadata(pkg.metadata);
  if (ini) {
    out.push({ name: "song.ini", data: new TextEncoder().encode(ini) });
  } else {
    const embedded = pkg.entries.find((entry) => fileBase(entry.name) === "song.ini");
    if (embedded) out.push(materialize(file.data, pkg, embedded));
  }

  let chart = false;
  for (const entry of pkg.entries) {
    if (!wanted(entry.name)) continue;
    if (fileBase(entry.name) === "song.ini") continue;
    const base = fileBase(entry.name);
    if (base.endsWith(".chart") || base.endsWith(".mid") || base.endsWith(".midi")) chart = true;
    out.push(materialize(file.data, pkg, entry));
  }
  if (!chart) throw new ImportError("O .sng não tem notes.chart nem notes.mid.");
  return out;
}

function wanted(name: string): boolean {
  const base = fileBase(name);
  if (base === "notes.chart" || base === "notes.mid" || base === "notes.midi") return true;
  if (base.endsWith(".chart") || base.endsWith(".mid") || base.endsWith(".midi")) return true;
  return audioRoleForName(base) !== null;
}

function materialize(data: Uint8Array, pkg: SngPackage, entry: SngEntry): NamedBytes {
  if (entry.size > MAX_ENTRY) {
    throw new ImportError(`O arquivo ${fileBase(entry.name)} do .sng é grande demais.`);
  }
  try {
    return { name: fileBase(entry.name), path: entry.name, data: readSngEntry(data, pkg.mask, entry) };
  } catch (err) {
    throw new ImportError(err instanceof Error ? err.message : "Não foi possível ler um arquivo do .sng.");
  }
}
