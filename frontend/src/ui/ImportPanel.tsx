import { useEffect, useMemo, useRef, useState } from "react";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  STYLE_LABELS,
  type Difficulty,
} from "../import/drumMap";
import {
  AUDIO_ROLE_LABELS,
  defaultAudioChoice,
  scoreAudioFromChoice,
  type AudioChoice,
  type AudioRole,
} from "../import/playback";
import { ImportError, openImport, type BuiltImport, type ImportSession, type PackedAudio } from "../import/session";
import { LANE_LABELS } from "../song/lanes";
import { LANES, type Song } from "../song/types";
import type { ScoreAudio } from "../types/score";

const KIND_LABEL: Record<ImportSession["kind"], string> = {
  song: "song.json",
  "gm-midi": "MIDI (General MIDI)",
  chart: "Clone Hero (.chart)",
  "chart-midi": "Rock Band / Clone Hero (PART DRUMS)",
};

type LiveAudio = PackedAudio & { url: string };

export function ImportPanel({ onOpen }: { onOpen: (song: Song, audio: ScoreAudio) => void }) {
  const folderRef = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [session, setSession] = useState<ImportSession | null>(null);
  const [liveAudio, setLiveAudio] = useState<LiveAudio[]>([]);
  const [track, setTrack] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("expert");
  const [choice, setChoice] = useState<AudioChoice>("none");
  const [override, setOverride] = useState<{ name: string; url: string } | null>(null);

  useEffect(() => {
    folderRef.current?.setAttribute("webkitdirectory", "");
    folderRef.current?.setAttribute("directory", "");
  }, []);

  const builtResult = useMemo((): { built: BuiltImport } | { error: string } | null => {
    if (!session) return null;
    try {
      return { built: session.build(track, difficulty) };
    } catch (caught) {
      return { error: caught instanceof Error ? caught.message : "Falha ao montar o chart" };
    }
  }, [session, track, difficulty]);

  const built = builtResult && "built" in builtResult ? builtResult.built : null;

  async function ingest(list: FileList | File[] | null) {
    if (!list || list.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const named = await Promise.all(
        [...list].map(async (file) => ({
          name: file.name,
          path: file.webkitRelativePath || file.name,
          data: new Uint8Array(await file.arrayBuffer()),
        })),
      );
      const next = openImport(named);
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current = [];
      const live = next.audio.map((file) => {
        const url = URL.createObjectURL(toBlob(file.data, file.name));
        urls.current.push(url);
        return { ...file, url };
      });
      setSession(next);
      setLiveAudio(live);
      setTrack(next.defaultTrack);
      setDifficulty(next.defaultDifficulty);
      setChoice(defaultAudioChoice(live.map((file) => file.role)));
      setOverride(null);
    } catch (caught) {
      setSession(null);
      setError(caught instanceof ImportError || caught instanceof Error ? caught.message : "Falha ao importar");
    } finally {
      setBusy(false);
    }
  }

  function attachAudio(file: File | null) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setOverride({ name: file.name, url });
    setChoice("file");
  }

  function playback(): ScoreAudio {
    const map: Partial<Record<AudioRole, string>> = {};
    for (const file of liveAudio) map[file.role] = file.url;
    return scoreAudioFromChoice(map, choice, override?.url);
  }

  function songForDisk(): Song | null {
    if (!built) return null;
    if (!override) return built.song;
    return { ...built.song, audio: { ...built.song.audio, mix: override.name } };
  }

  return (
    <div
      className="import-panel"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void ingest(event.dataTransfer.files);
      }}
    >
      <div className="import-actions">
        <label className="btn">
          Arquivos
          <input
            type="file"
            accept=".mid,.midi,.chart,.json,.zip,.ini,audio/*"
            multiple
            hidden
            disabled={busy}
            onChange={(event) => {
              void ingest(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        <label className="btn">
          Pasta
          <input
            ref={folderRef}
            type="file"
            multiple
            hidden
            disabled={busy}
            onChange={(event) => {
              void ingest(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        <label className="btn">
          Áudio local
          <input
            type="file"
            accept="audio/*"
            hidden
            onChange={(event) => {
              attachAudio(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        <span className="import-hint">
          .mid, .chart, song.json, zip ou pasta com song.ini + notes.chart / notes.mid
        </span>
      </div>

      {error && <p className="import-error">{error}</p>}
      {builtResult && "error" in builtResult && <p className="import-error">{builtResult.error}</p>}

      {session && built && (
        <>
          <div className="import-head">
            <strong>{built.song.title}</strong>
            {built.song.artist ? <span> · {built.song.artist}</span> : null}
            <span className="import-kind">{KIND_LABEL[session.kind]}</span>
            {built.drumStyle ? <span className="import-kind">{STYLE_LABELS[built.drumStyle]}</span> : null}
            <span>{built.song.notes.length} notas</span>
            <span>{Math.round(built.song.tempo[0]?.bpm ?? 0)} BPM</span>
            {built.song.offsetMs !== 0 ? <span>offset {built.song.offsetMs} ms</span> : null}
            {built.song.tempo.length > 1 ? <span>{built.song.tempo.length} tempos</span> : null}
          </div>

          <div className="import-actions">
            {session.tracks.length > 1 && (
              <label>
                Faixa
                <select value={track} onChange={(event) => setTrack(Number(event.target.value))}>
                  {session.tracks.map((item) => (
                    <option key={item.index} value={item.index}>
                      {item.name}
                      {item.channel ? ` · canal ${item.channel}` : ""} · {item.noteCount} notas
                      {item.drumCandidate ? " · bateria" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {session.showDifficulty && (
              <label>
                Dificuldade
                <select
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value as Difficulty)}
                >
                  {DIFFICULTIES.map((id) => (
                    <option key={id} value={id}>
                      {DIFFICULTY_LABELS[id]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(liveAudio.length > 0 || override) && (
              <label>
                Áudio
                <select value={choice} onChange={(event) => setChoice(event.target.value as AudioChoice)}>
                  <option value="none">Sem áudio</option>
                  {liveAudio.map((file) => (
                    <option key={file.role} value={file.role}>
                      {AUDIO_ROLE_LABELS[file.role]} · {file.name}
                    </option>
                  ))}
                  {override ? <option value="file">Arquivo local · {override.name}</option> : null}
                </select>
              </label>
            )}
            <button type="button" className="btn primary" onClick={() => {
              const song = songForDisk();
              if (song) onOpen(song, playback());
            }}>
              Abrir no treino
            </button>
            <button type="button" className="btn" onClick={() => {
              const song = songForDisk();
              if (song) downloadSong(song);
            }}>
              Exportar song.json
            </button>
          </div>

          <ul className="lane-counts">
            {LANES.map((lane) => (
              <li key={lane}>
                <span>{LANE_LABELS[lane]}</span>
                <strong>{built.laneCounts[lane]}</strong>
              </li>
            ))}
          </ul>

          {built.song.tempo.length > 1 && (
            <p className="import-hint">
              O mapa de tempo vale no relógio. Mexer no BPM do topo passa a usar um tempo fixo.
            </p>
          )}

          {built.warnings.length > 0 && (
            <div>
              <div className="import-label">Mapeamento e avisos</div>
              <ul className="import-warnings">
                {built.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          )}

          {built.unmapped.length > 0 && (
            <div>
              <div className="import-label">Notas sem lane</div>
              <ul className="import-warnings">
                {built.unmapped.map((item) => (
                  <li key={item.note}>
                    {item.label ?? "Nota"} ({item.note}) × {item.count}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function downloadSong(song: Song) {
  const blob = new Blob([JSON.stringify(song, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safe = song.title.replace(/[^\w\u00C0-\u024f\- ]+/g, "").trim() || "song";
  link.href = url;
  link.download = `${safe}.song.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function toBlob(data: Uint8Array, name: string): Blob {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return new Blob([copy], { type: mimeFor(name) });
}

function mimeFor(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "mp3":
      return "audio/mpeg";
    case "wav":
      return "audio/wav";
    case "ogg":
    case "opus":
      return "audio/ogg";
    case "flac":
      return "audio/flac";
    case "m4a":
      return "audio/mp4";
    default:
      return "application/octet-stream";
  }
}
