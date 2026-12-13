import { withFullMix } from "../audio/mixRouting";
import { PRESETS } from "../score/presets";
import { downloadSong } from "../song/download";
import { sameChart } from "../separate/songAudio";
import { EditorIcon } from "./dockIcons";
import { ImportPanel } from "./ImportPanel";
import { SeparatePanel } from "./SeparatePanel";
import type { Trainer } from "./useTrainer";

export function LibraryScreen({
  trainer,
  onBack,
  onOpened,
}: {
  trainer: Trainer;
  onBack: () => void;
  onOpened: () => void;
}) {
  const chart = trainer.chart;
  const title = chart ? (chart.artist ? `${chart.artist} — ${chart.title}` : chart.title) : "Nenhum chart";
  return (
    <div className="library" data-screen="library">
      <header className="library-top">
        <button type="button" className="round-btn" aria-label="Voltar ao jogo" title="Voltar ao jogo" onClick={onBack}>
          ←
        </button>
        <h1>Biblioteca</h1>
      </header>
      <label className="slider-row library-preset">
        Treino
        <select aria-label="Treino" value={trainer.presetId} onChange={(event) => trainer.selectPreset(event.target.value)}>
          <option value="">— personalizado —</option>
          {Object.entries(PRESETS).map(([id, score]) => (
            <option key={id} value={id}>
              {score.title}
            </option>
          ))}
        </select>
      </label>
      <p className="library-status">
        <span className="pill">{title}</span>
        <span className="pill">Áudio: {trainer.desk.audioPill()}</span>
      </p>
      <button type="button" className="library-editor" onClick={trainer.openEditor}>
        <EditorIcon />
        Editor de chart
      </button>
      <section className="library-block" aria-label="Importar chart">
        <h2>Importar chart</h2>
        <ImportPanel
          importer={trainer.importer}
          onChange={trainer.bump}
          onOpen={(song, audio) => {
            onOpened();
            void trainer.openImported(song, audio);
          }}
          onExport={(song) => downloadSong(chart && sameChart(chart, song) ? chart : song)}
        />
      </section>
      <section className="library-block" aria-label="Áudio e separação">
        <h2>Áudio</h2>
        <SeparatePanel
          desk={trainer.desk}
          onChange={trainer.bump}
          context={() => trainer.engine.clock.ensure()}
          offsetMs={chart?.offsetMs ?? trainer.desk.offsetMs}
          onOffset={trainer.noteOffset}
          onFullMix={(on) => trainer.updateRoute((current) => withFullMix(current, on))}
          onAutoSync={() => void trainer.runAutoSync()}
          onReady={(result, keepFour) => {
            onOpened();
            void trainer.onSeparated(result, keepFour);
          }}
        />
      </section>
    </div>
  );
}
