import { useState } from "react";
import { START_MODES, type StartMode } from "../audio/leadIn";
import { bindingLabel, type BindingBook } from "../input/bindings";
import type { MidiDevice, MidiMonitorEvent } from "../input/InputHub";
import type { MidiStatus } from "../input/midiMap";
import type { JudgeDifficultyId } from "../judge/difficulty";
import { PIECE_ORDER, PIECES } from "../pieces/mapping";
import type {
  GlobalAudioSettings,
  GlobalMidiSettings,
  GlobalSettings,
  GlobalSystemSettings,
} from "../prefs/globalSettings";
import type { LaneLayoutMode } from "../prefs/uiPrefs";
import type { RegionChoice, RegionId } from "../region/region";
import { REGION_LABEL } from "../region/region";
import type { FestivityChoice, FestivityId } from "../seasonal/registry";
import { FESTIVITIES_ENABLED, SEASONAL_THEMES } from "../seasonal/registry";
import { getAllThemes, type ExperienceMode, type ThemeId } from "../theme/themes";
import { COUNT_IN_LABEL, COUNT_IN_STYLES, type CountInStyle } from "../train/countIn";
import { CharacterPicker } from "./countIn/CharacterPicker";
import type { CountCharacterChoice } from "./countIn/cast";
import { DifficultyPicker } from "./DifficultyPicker";
import { MASCOT_CATALOG } from "./mascot/art";
import type { MascotChoice } from "./mascot/mood";
import { Modal } from "./Modal";
import { GlobalAudioTab } from "./settings/GlobalAudioTab";
import { GlobalMidiTab } from "./settings/GlobalMidiTab";
import { GlobalSystemTab } from "./settings/GlobalSystemTab";
import "./settings/settingsModal.css";

type SettingsLevelTab = "profile" | "global";
type GlobalSubTab = "midi" | "audio" | "system";

const EXPERIENCE_MODE_OPTIONS: readonly { id: ExperienceMode; label: string }[] = [
  { id: "kids", label: "Infantil" },
  { id: "adult", label: "Adulto" },
];

export function SettingsDialog({
  profileName,
  mascotId,
  experienceMode,
  theme,
  startMode,
  zoom,
  laneLayout,
  colored,
  pro,
  countIn,
  countInAnimation,
  countCharacter,
  regionChoice,
  regionLabel,
  regionAutomatic,
  festivity,
  visualEffects,
  judgeDifficulty,
  useUniversalStickingNotation,
  leftHanded,
  autoStickingDefault,
  showGrooveCard,
  bindingBook,
  globalSettings,
  midiDevices,
  midiSelectedId,
  midiStatus,
  midiMonitor,
  lastMidiEvent,
  profileCount,
  onProfileName,
  onMascot,
  onExperienceMode,
  onTheme,
  onStartMode,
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
  onUniversalStickingNotation,
  onLeftHanded,
  onAutoStickingDefault,
  onShowGrooveCard,
  onSelectMidiDevice,
  onRefreshMidiDevices,
  onPatchGlobalMidi,
  onPatchGlobalAudio,
  onPatchGlobalSystem,
  onTestMetronome,
  onTestSound,
  onExportBackup,
  onImportBackup,
  onClearCache,
  onClose,
}: {
  profileName: string;
  mascotId: MascotChoice;
  experienceMode: ExperienceMode;
  theme: ThemeId;
  startMode: StartMode;
  zoom: number;
  laneLayout: LaneLayoutMode;
  colored: boolean;
  pro: boolean;
  countIn: CountInStyle;
  countInAnimation: boolean;
  countCharacter: CountCharacterChoice;
  regionChoice: RegionChoice;
  regionLabel: string;
  regionAutomatic: boolean;
  festivity: FestivityChoice;
  visualEffects: boolean;
  judgeDifficulty: JudgeDifficultyId;
  useUniversalStickingNotation: boolean;
  leftHanded: boolean;
  autoStickingDefault: boolean;
  showGrooveCard: boolean;
  bindingBook: BindingBook;
  globalSettings: GlobalSettings;
  midiDevices: readonly MidiDevice[];
  midiSelectedId: string;
  midiStatus: MidiStatus;
  midiMonitor: string;
  lastMidiEvent: MidiMonitorEvent | null;
  profileCount: number;
  onProfileName: (name: string) => void;
  onMascot: (mascot: MascotChoice) => void;
  onExperienceMode: (next: ExperienceMode) => void;
  onTheme: (next: ThemeId) => void;
  onStartMode: (mode: StartMode) => void;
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
  onUniversalStickingNotation: (on: boolean) => void;
  onLeftHanded: (on: boolean) => void;
  onAutoStickingDefault: (on: boolean) => void;
  onShowGrooveCard: (on: boolean) => void;
  onSelectMidiDevice: (id: string) => void;
  onRefreshMidiDevices: () => void;
  onPatchGlobalMidi: (patch: Partial<GlobalMidiSettings>) => void;
  onPatchGlobalAudio: (patch: Partial<GlobalAudioSettings>) => void;
  onPatchGlobalSystem: (patch: Partial<GlobalSystemSettings>) => void;
  onTestMetronome: () => void;
  onTestSound: () => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClearCache: () => Promise<{ clearedStems: boolean; clearedModel: boolean }>;
  onClose: () => void;
}) {
  const [levelTab, setLevelTab] = useState<SettingsLevelTab>("profile");
  const [globalSubTab, setGlobalSubTab] = useState<GlobalSubTab>("audio");
  const [nameDraft, setNameDraft] = useState(profileName);
  const allThemes = getAllThemes();

  const keyboardShortcuts = PIECE_ORDER.map((id) => {
    const keyBinding = bindingBook[id].find((b) => b.kind === "keyboard");
    return { id, label: PIECES[id].label, key: keyBinding ? bindingLabel(keyBinding) : "—" };
  });

  function commitName() {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== profileName) onProfileName(trimmed);
    else setNameDraft(profileName);
  }

  return (
    <Modal title="Configurações" onClose={onClose}>
      <div className="settings-modal-root" data-screen="settings">
        <div className="settings-level-tabs" role="tablist" aria-label="Nível de configurações">
          <button
            type="button"
            role="tab"
            aria-selected={levelTab === "profile"}
            className={`settings-level-tab${levelTab === "profile" ? " is-active" : ""}`}
            onClick={() => setLevelTab("profile")}
          >
            Perfil ({profileName})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={levelTab === "global"}
            className={`settings-level-tab${levelTab === "global" ? " is-active" : ""}`}
            onClick={() => setLevelTab("global")}
          >
            Hardware &amp; Sistema
          </button>
        </div>

        {levelTab === "profile" ? (
          <div className="settings">
            <h3 className="settings-section-title">Leitura e Notação</h3>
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
            <label className="touch-check">
              <input
                type="checkbox"
                checked={leftHanded}
                onChange={(event) => onLeftHanded(event.target.checked)}
              />
              <span>
                Modo canhoto
                <small className="settings-hint">Espelha R ↔ L na visualização sem alterar as partituras.</small>
              </span>
            </label>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={autoStickingDefault}
                onChange={(event) => onAutoStickingDefault(event.target.checked)}
              />
              <span>
                Mãos (Auto) ativado por padrão em músicas
                <small className="settings-hint">Sugere manulação automática ao abrir músicas importadas.</small>
              </span>
            </label>

            <h3 className="settings-section-title">Jogabilidade e Dificuldade</h3>
            <DifficultyPicker value={judgeDifficulty} onChange={onJudgeDifficulty} variant="settings" />
            <label className="slider-row">
              Velocidade / Zoom da pista
              <input
                type="range"
                min={0.8}
                max={2}
                step={0.1}
                aria-label="Velocidade e Zoom da pista"
                value={zoom}
                onChange={(event) => onZoom(Number(event.target.value))}
              />
              <span className="val">{zoom.toFixed(1)}×</span>
            </label>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={showGrooveCard}
                onChange={(event) => onShowGrooveCard(event.target.checked)}
              />
              <span>
                Cartão de groove
                <small className="settings-hint">Exibe o resumo visual do ritmo quando disponível.</small>
              </span>
            </label>
            <div className="choice-row" role="group" aria-label="Contagem">
              <span>Contagem</span>
              {COUNT_IN_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  className={`choice${countIn === style ? " is-on" : ""}`}
                  aria-pressed={countIn === style}
                  onClick={() => onCountIn(style)}
                >
                  {COUNT_IN_LABEL[style]}
                </button>
              ))}
            </div>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={countInAnimation}
                onChange={(event) => onCountInAnimation(event.target.checked)}
              />
              Animação da contagem
            </label>
            {experienceMode === "kids" ? (
              <label className="touch-check">
                <input
                  type="checkbox"
                  checked={visualEffects}
                  onChange={(event) => onVisualEffects(event.target.checked)}
                />
                <span>
                  Efeitos visuais
                  <small className="settings-hint">Rastro de estrelas, notas e nuvens no fundo</small>
                </span>
              </label>
            ) : (
              <CharacterPicker choice={countCharacter} theme={theme} onChange={onCountCharacter} />
            )}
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
              <select
                aria-label="Início"
                value={startMode}
                onChange={(event) => onStartMode(event.target.value as StartMode)}
              >
                {START_MODES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="choice-row" role="group" aria-label="Pistas">
              <button
                type="button"
                className={`choice${laneLayout === "song" ? " is-on" : ""}`}
                aria-pressed={laneLayout === "song"}
                onClick={() => onLaneLayout("song")}
              >
                Só o que a música usa
              </button>
              <button
                type="button"
                className={`choice${laneLayout === "kit" ? " is-on" : ""}`}
                aria-pressed={laneLayout === "kit"}
                onClick={() => onLaneLayout("kit")}
              >
                Meu kit
              </button>
            </div>

            <h3 className="settings-section-title">Atalhos de Teclado (PC Fallback)</h3>
            <div className="settings-kbd-grid" aria-label="Atalhos de teclado ativos">
              {keyboardShortcuts.map((item) => (
                <div key={item.id} className="settings-kbd-item">
                  <span>{item.label}</span>
                  <kbd>{item.key}</kbd>
                </div>
              ))}
            </div>
            <small className="settings-hint">Para alterar atalhos ou pads MIDI, abra o atalho Dispositivo no menu principal.</small>

            <h3 className="settings-section-title">Identidade e Visual do Perfil</h3>
            <div className="gset-url-row">
              <input
                type="text"
                className="gset-input"
                maxLength={24}
                aria-label="Nome do perfil"
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                onBlur={commitName}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitName();
                  }
                }}
              />
              <button type="button" className="gset-btn" onClick={commitName}>
                Salvar nome
              </button>
            </div>

            <div className="choice-row" role="group" aria-label="Modo de jogo do perfil">
              <span>Modo de jogo</span>
              {EXPERIENCE_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`choice${experienceMode === opt.id ? " is-on" : ""}`}
                  aria-pressed={experienceMode === opt.id}
                  onClick={() => onExperienceMode(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="settings-theme-grid" role="group" aria-label="Tema do perfil">
              {allThemes.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`settings-theme-card${theme === opt.id ? " is-active" : ""}`}
                  aria-pressed={theme === opt.id}
                  onClick={() => onTheme(opt.id)}
                >
                  <span className="settings-theme-swatches" aria-hidden="true">
                    {opt.previewSwatches.map((color, idx) => (
                      <span key={idx} className="settings-theme-dot" style={{ background: color }} />
                    ))}
                  </span>
                  <strong>{opt.label}</strong>
                  <small>{opt.shortHint}</small>
                </button>
              ))}
            </div>

            <div className="settings-mascot-strip" role="group" aria-label="Mascote do perfil">
              {MASCOT_CATALOG.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`settings-mascot-chip${mascotId === item.id ? " is-active" : ""}`}
                  aria-pressed={mascotId === item.id}
                  onClick={() => onMascot(item.id)}
                >
                  <img src={item.previewArt} alt="" draggable={false} />
                  <span>{item.name}</span>
                </button>
              ))}
              <button
                type="button"
                className={`settings-mascot-chip${mascotId === "random" ? " is-active" : ""}`}
                aria-pressed={mascotId === "random"}
                onClick={() => onMascot("random")}
              >
                <span style={{ fontSize: "1.6rem", lineHeight: 1 }} aria-hidden="true">
                  🎲
                </span>
                <span>Aleatório</span>
              </button>
            </div>

            {FESTIVITIES_ENABLED ? (
              <>
                <div className="choice-row" role="group" aria-label="Região">
                  <span>Região</span>
                  <button
                    type="button"
                    className={`choice${regionChoice === "auto" ? " is-on" : ""}`}
                    aria-pressed={regionChoice === "auto"}
                    onClick={() => onRegion("auto")}
                  >
                    Automático
                  </button>
                  {(Object.keys(REGION_LABEL) as RegionId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`choice${regionChoice === id ? " is-on" : ""}`}
                      aria-pressed={regionChoice === id}
                      onClick={() => onRegion(id)}
                    >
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
                  <button
                    type="button"
                    className={`choice${festivity === "auto" ? " is-on" : ""}`}
                    aria-pressed={festivity === "auto"}
                    onClick={() => onFestivity("auto")}
                  >
                    Automático
                  </button>
                  <button
                    type="button"
                    className={`choice${festivity === "off" ? " is-on" : ""}`}
                    aria-pressed={festivity === "off"}
                    onClick={() => onFestivity("off")}
                  >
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
          </div>
        ) : (
          <div className="gset-panel">
            <div className="settings-subtabs" role="tablist" aria-label="Seções globais">
              <button
                type="button"
                role="tab"
                aria-selected={globalSubTab === "midi"}
                className={`settings-subtab${globalSubTab === "midi" ? " is-active" : ""}`}
                onClick={() => setGlobalSubTab("midi")}
              >
                MIDI
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={globalSubTab === "audio"}
                className={`settings-subtab${globalSubTab === "audio" ? " is-active" : ""}`}
                onClick={() => setGlobalSubTab("audio")}
              >
                Áudio
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={globalSubTab === "system"}
                className={`settings-subtab${globalSubTab === "system" ? " is-active" : ""}`}
                onClick={() => setGlobalSubTab("system")}
              >
                Sistema
              </button>
            </div>

            {globalSubTab === "midi" ? (
              <GlobalMidiTab
                settings={globalSettings.midi}
                devices={midiDevices}
                selectedDeviceId={midiSelectedId}
                midiStatus={midiStatus}
                midiMonitor={midiMonitor}
                lastMidiEvent={lastMidiEvent}
                showPadMappingAction={false}
                onSelectDevice={onSelectMidiDevice}
                onRefreshDevices={onRefreshMidiDevices}
                onChange={onPatchGlobalMidi}
              />
            ) : globalSubTab === "audio" ? (
              <GlobalAudioTab
                settings={globalSettings.audio}
                onChange={onPatchGlobalAudio}
                onTestMetronome={onTestMetronome}
                onTestSound={onTestSound}
              />
            ) : (
              <GlobalSystemTab
                settings={globalSettings.system}
                profileCount={profileCount}
                onChange={onPatchGlobalSystem}
                onExportBackup={onExportBackup}
                onImportBackup={onImportBackup}
                onClearCache={onClearCache}
              />
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
