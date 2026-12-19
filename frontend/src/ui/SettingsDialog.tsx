import { START_MODES, type StartMode } from "../audio/leadIn";
import type { JudgeDifficultyId } from "../judge/difficulty";
import { COUNT_IN_LABEL, COUNT_IN_STYLES, type CountInStyle } from "../train/countIn";
import { DifficultyPicker } from "./DifficultyPicker";
import type { LaneLayoutMode } from "../prefs/uiPrefs";
import type { ThemeId } from "../theme/themes";
import type { CountCharacterChoice } from "./countIn/cast";
import { CharacterPicker } from "./countIn/CharacterPicker";
import type { FestivityChoice, FestivityId } from "../seasonal/registry";
import { FESTIVITIES_ENABLED, SEASONAL_THEMES } from "../seasonal/registry";
import type { RegionChoice, RegionId } from "../region/region";
import { REGION_LABEL } from "../region/region";
import { Modal } from "./Modal";

export function SettingsDialog({
  hitSound,
  startMode,
  latency,
  zoom,
  laneLayout,
  colored,
  pro,
  countIn,
  countInAnimation,
  countCharacter,
  theme,
  regionChoice,
  regionLabel,
  regionAutomatic,
  festivity,
  visualEffects,
  judgeDifficulty,
  crosstalkFilter,
  useUniversalStickingNotation,
  volume,
  onHitSound,
  onStartMode,
  onLatency,
  onZoom,
  onLaneLayout,
  onColored,
  onPro,
  onCountIn,
  onCountInAnimation,
  onCountCharacter,
  onRegion,
  onFestivity,
  onVisualEffects,
  onJudgeDifficulty,
  onCrosstalkFilter,
  onUniversalStickingNotation,
  onVolume,
  onClose,
}: {
  hitSound: boolean;
  startMode: StartMode;
  latency: number;
  zoom: number;
  laneLayout: LaneLayoutMode;
  colored: boolean;
  pro: boolean;
  countIn: CountInStyle;
  countInAnimation: boolean;
  countCharacter: CountCharacterChoice;
  theme: ThemeId;
  regionChoice: RegionChoice;
  regionLabel: string;
  regionAutomatic: boolean;
  festivity: FestivityChoice;
  visualEffects: boolean;
  judgeDifficulty: JudgeDifficultyId;
  crosstalkFilter: boolean;
  useUniversalStickingNotation: boolean;
  volume: number;
  onHitSound: (on: boolean) => void;
  onStartMode: (mode: StartMode) => void;
  onLatency: (ms: number) => void;
  onZoom: (value: number) => void;
  onLaneLayout: (mode: LaneLayoutMode) => void;
  onColored: (on: boolean) => void;
  onPro: (on: boolean) => void;
  onCountIn: (style: CountInStyle) => void;
  onCountInAnimation: (on: boolean) => void;
  onCountCharacter: (choice: CountCharacterChoice) => void;
  onRegion: (choice: RegionChoice) => void;
  onFestivity: (choice: FestivityChoice) => void;
  onVisualEffects: (on: boolean) => void;
  onJudgeDifficulty: (next: JudgeDifficultyId) => void;
  onCrosstalkFilter: (on: boolean) => void;
  onUniversalStickingNotation: (on: boolean) => void;
  onVolume: (value: number) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Configurações" onClose={onClose}>
      <div className="settings" data-screen="settings">
        <DifficultyPicker value={judgeDifficulty} onChange={onJudgeDifficulty} variant="settings" />
        <label className="touch-check">
          <input type="checkbox" checked={hitSound} onChange={(event) => onHitSound(event.target.checked)} />
          <span>
            Som ao bater
            <small className="settings-hint">Teclado, joystick e toques na tela (bateria MIDI usa o som do próprio módulo)</small>
          </span>
        </label>
        <label className="touch-check">
          <input type="checkbox" checked={crosstalkFilter} onChange={(event) => onCrosstalkFilter(event.target.checked)} />
          <span>
            Filtro de crosstalk
            <small className="settings-hint">Ignora vibrações fracas entre pads e chick acidental do pedal do chimbal</small>
          </span>
        </label>
        <label className="touch-check">
          <input
            type="checkbox"
            checked={useUniversalStickingNotation}
            onChange={(event) => onUniversalStickingNotation(event.target.checked)}
          />
          <span>
            Notação universal de mãos (R / L)
            <small className="settings-hint">Quando desativado, usa o padrão do idioma (D / E).</small>
          </span>
        </label>
        <div className="choice-row" role="group" aria-label="Contagem">
          <span>Contagem</span>
          {COUNT_IN_STYLES.map((style) => (
            <button key={style} type="button" className={`choice${countIn === style ? " is-on" : ""}`} aria-pressed={countIn === style} onClick={() => onCountIn(style)}>
              {COUNT_IN_LABEL[style]}
            </button>
          ))}
        </div>
        <label className="touch-check">
          <input type="checkbox" checked={countInAnimation} onChange={(event) => onCountInAnimation(event.target.checked)} />
          Animação da contagem
        </label>
        {theme === "infantil" ? (
          <label className="touch-check">
            <input type="checkbox" checked={visualEffects} onChange={(event) => onVisualEffects(event.target.checked)} />
            <span>
              Efeitos visuais
              <small className="settings-hint">Rastro de estrelas, notas e nuvens no fundo</small>
            </span>
          </label>
        ) : (
          <CharacterPicker choice={countCharacter} theme={theme} onChange={onCountCharacter} />
        )}
        {FESTIVITIES_ENABLED ? (
          <>
            <div className="choice-row" role="group" aria-label="Região">
              <span>Região</span>
              <button type="button" className={`choice${regionChoice === "auto" ? " is-on" : ""}`} aria-pressed={regionChoice === "auto"} onClick={() => onRegion("auto")}>
                Automático
              </button>
              {(Object.keys(REGION_LABEL) as RegionId[]).map((id) => (
                <button key={id} type="button" className={`choice${regionChoice === id ? " is-on" : ""}`} aria-pressed={regionChoice === id} onClick={() => onRegion(id)}>
                  {REGION_LABEL[id]}
                </button>
              ))}
              <small className="region-hint">
                {regionLabel}
                {regionAutomatic ? " · detectado automaticamente" : ""}
              </small>
            </div>
            <div className="choice-row" role="group" aria-label="Decoração de festas">
              <span>Decoração de festas</span>
              <button type="button" className={`choice${festivity === "auto" ? " is-on" : ""}`} aria-pressed={festivity === "auto"} onClick={() => onFestivity("auto")}>
                Automático
              </button>
              <button type="button" className={`choice${festivity === "off" ? " is-on" : ""}`} aria-pressed={festivity === "off"} onClick={() => onFestivity("off")}>
                Desligado
              </button>
              {SEASONAL_THEMES.map((themeItem) => (
                <button
                  key={themeItem.id}
                  type="button"
                  className={`choice${festivity === themeItem.id ? " is-on" : ""}`}
                  aria-pressed={festivity === themeItem.id}
                  onClick={() => onFestivity(themeItem.id as FestivityId)}
                >
                  {themeItem.label}
                </button>
              ))}
            </div>
          </>
        ) : null}
        <label className="touch-check">
          <input type="checkbox" checked={colored} onChange={(event) => onColored(event.target.checked)} />
          Notas coloridas
        </label>
        <label className="touch-check">
          <input type="checkbox" checked={pro} onChange={(event) => onPro(event.target.checked)} />
          Modo Pro
        </label>
        <label className="slider-row">
          Início
          <select aria-label="Início" value={startMode} onChange={(event) => onStartMode(event.target.value as StartMode)}>
            {START_MODES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label className="slider-row">
          Volume
          <input type="range" min={0} max={100} aria-label="Volume" value={Math.round(volume * 100)} onChange={(event) => onVolume(Number(event.target.value) / 100)} />
        </label>
        <label className="slider-row">
          Latência
          <input type="range" min={-100} max={100} aria-label="Latência" value={latency} onChange={(event) => onLatency(Number(event.target.value))} />
          <span className="val">{latency}</span>
        </label>
        <label className="slider-row">
          Zoom
          <input type="range" min={0.8} max={2} step={0.1} aria-label="Zoom" value={zoom} onChange={(event) => onZoom(Number(event.target.value))} />
        </label>
        <div className="choice-row" role="group" aria-label="Pistas">
          <button type="button" className={`choice${laneLayout === "song" ? " is-on" : ""}`} aria-pressed={laneLayout === "song"} onClick={() => onLaneLayout("song")}>
            Só o que a música usa
          </button>
          <button type="button" className={`choice${laneLayout === "kit" ? " is-on" : ""}`} aria-pressed={laneLayout === "kit"} onClick={() => onLaneLayout("kit")}>
            Meu kit
          </button>
        </div>
      </div>
    </Modal>
  );
}
