import { useEffect, useRef, useState } from "react";
import { isDrumStemSet } from "../import/audioFiles";
import { DIFFICULTIES, DIFFICULTY_LABELS, STYLE_LABELS, type Difficulty } from "../import/drumMap";
import { AUDIO_ROLE_LABELS, type AudioChoice } from "../import/playback";
import { ChartImport, filesToNamed } from "../import/ChartImport";
import type { NamedBytes } from "../import/bytes";
import { downloadSong } from "../song/download";
import { LANE_LABELS } from "../song/lanes";
import { LANES, type Song } from "../song/types";
import type { ScoreAudio } from "../types/score";
import { EnchorSearch } from "./EnchorSearch";

const KIND_LABEL = {
  song: "song.json",
  "gm-midi": "MIDI (General MIDI)",
  chart: "Clone Hero (.chart)",
  "chart-midi": "Rock Band / Clone Hero (PART DRUMS)",
} as const;

type Props = {
  importer: ChartImport;
  onChange: () => void;
  onOpen: (song: Song, audio: ScoreAudio) => void;
  onExport?: (song: Song) => void;
};

export function ImportPanel({ importer, onChange, onOpen, onExport }: Props) {
  const folderRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"files" | "enchor">("files");
  const result = importer.built();
  const built = result && "built" in result ? result.built : null;
  const buildError = result && "error" in result ? result.error : "";

  useEffect(() => {
    folderRef.current?.setAttribute("webkitdirectory", "");
    folderRef.current?.setAttribute("directory", "");
  }, []);

  async function ingest(list: FileList | File[] | null) {
    if (!list || list.length === 0) return;
    const named = await filesToNamed([...list]);
    importer.load(named);
    onChange();
  }

  function takePackage(file: NamedBytes) {
    importer.load([file]);
    onChange();
    const song = importer.songForDisk();
    if (!song) {
      setTab("files");
      return;
    }
    onOpen(song, importer.playback());
  }

  const stemSet = isDrumStemSet(importer.liveAudio.map((file) => file.role));

  return (
    <div
      className="import-panel"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        setTab("files");
        void ingest(event.dataTransfer.files);
      }}
    >
      <div className="import-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "files"}
          className={tab === "files" ? "btn primary" : "btn"}
          onClick={() => setTab("files")}
        >
          Arquivos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "enchor"}
          className={tab === "enchor" ? "btn primary" : "btn"}
          onClick={() => setTab("enchor")}
        >
          Buscar no Enchor
        </button>
      </div>
      {tab === "enchor" && <EnchorSearch disabled={importer.busy} onPackage={takePackage} />}
      {tab === "files" && (
        <>
      <p className="import-hint">
        MIDI, .chart, .sng, song.json, zip ou uma pasta com song.ini e notes.chart / notes.mid. Arraste os arquivos para cá.
      </p>
      <div className="import-actions">
        <label className="btn">
          Arquivos
          <input
            type="file"
            accept=".mid,.midi,.chart,.json,.zip,.ini,.sng,audio/*"
            multiple
            hidden
            disabled={importer.busy}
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
            disabled={importer.busy}
            onChange={(event) => {
              void ingest(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        <label className="btn">
          Áudio do chart
          <input
            type="file"
            accept="audio/*,.opus,.ogg,.mp3,.wav,.flac,.m4a"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) importer.attachLocalAudio(file.name, URL.createObjectURL(file));
              event.target.value = "";
              onChange();
            }}
          />
        </label>
      </div>

      {importer.error && <p className="import-error">{importer.error}</p>}
      {buildError && <p className="import-error">{buildError}</p>}

      {importer.session && built && (
        <>
          <div className="import-head">
            <strong>{built.song.title}</strong>
            {built.song.artist ? <span> · {built.song.artist}</span> : null}
            {built.song.source?.charter ? <span>Charter: {built.song.source.charter}</span> : null}
            <span className="import-kind">{KIND_LABEL[importer.session.kind]}</span>
            {built.drumStyle ? <span className="import-kind">{STYLE_LABELS[built.drumStyle]}</span> : null}
            <span>{built.song.notes.length} notas</span>
            <span>{Math.round(built.song.tempo[0]?.bpm ?? 0)} BPM</span>
          </div>

          <div className="import-actions">
            {importer.session.tracks.length > 1 && (
              <label>
                Faixa
                <select
                  value={importer.track}
                  onChange={(event) => {
                    importer.setTrack(Number(event.target.value));
                    onChange();
                  }}
                >
                  {importer.session.tracks.map((item) => (
                    <option key={item.index} value={item.index}>
                      {item.name}
                      {item.channel ? ` · canal ${item.channel}` : ""} · {item.noteCount} notas
                      {item.drumCandidate ? " · bateria" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {importer.session.showDifficulty && (
              <label>
                Dificuldade
                <select
                  value={importer.difficulty}
                  onChange={(event) => {
                    importer.setDifficulty(event.target.value as Difficulty);
                    onChange();
                  }}
                >
                  {DIFFICULTIES.map((id) => (
                    <option key={id} value={id}>
                      {DIFFICULTY_LABELS[id]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(importer.liveAudio.length > 0 || importer.override) && (
              <label>
                Áudio
                <select
                  value={importer.choice}
                  onChange={(event) => {
                    importer.setChoice(event.target.value as AudioChoice);
                    onChange();
                  }}
                >
                  <option value="none">Sem áudio</option>
                  {stemSet && <option value="stems">Faixas separadas</option>}
                  {importer.liveAudio.map((file) => (
                    <option key={file.role} value={file.role}>
                      {AUDIO_ROLE_LABELS[file.role]} · {file.name}
                    </option>
                  ))}
                  {importer.override ? <option value="file">Arquivo local · {importer.override.name}</option> : null}
                </select>
              </label>
            )}
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                const song = importer.songForDisk();
                if (song) onOpen(song, importer.playback());
              }}
            >
              Abrir no treino
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                const song = importer.songForDisk();
                if (!song) return;
                if (onExport) onExport(song);
                else downloadSong(song);
              }}
            >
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
        </>
      )}
    </div>
  );
}
