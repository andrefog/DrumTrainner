import { useEffect, useState } from "react";
import { START_MODES, type StartMode } from "../audio/leadIn";
import { formatBuildStamp } from "../buildInfo";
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
import {
  getThemeById,
  themeHasAnimations,
  type ExperienceMode,
  type ThemeId,
} from "../theme/themes";
import { COUNT_IN_LABEL, COUNT_IN_STYLES, type CountInStyle } from "../train/countIn";
import type { PieceId } from "../types/score";
import { DifficultyPicker } from "./DifficultyPicker";
import type { MascotChoice } from "./mascot/mood";
import { MascotPicker } from "./MascotPicker";
import { Modal } from "./Modal";
import {
  PROFILE_NAME_ARIA_LABEL,
  PROFILE_NAME_PLACEHOLDER,
  PROFILE_NAME_TITLE,
} from "./profileFormConstants";
import { ThemePickerButton } from "./ThemePickerButton";
import { GlobalAudioTab } from "./settings/GlobalAudioTab";
import { GlobalMidiTab } from "./settings/GlobalMidiTab";
import { GlobalSystemTab } from "./settings/GlobalSystemTab";
import type { CalibrationHost } from "./settings/LatencyCalibrator";
import "./settings/settingsModal.css";

export type SettingsTabId = "gameplay" | "visual" | "device" | "profile";
type DeviceSubTab = "keyboard" | "midi" | "audio" | "system";

const EXPERIENCE_MODE_OPTIONS: readonly { id: ExperienceMode; label: string }[] = [
  { id: "kids", label: "Infantil" },
  { id: "adult", label: "Adulto" },
];

const SHEET_BG_SWATCHES: readonly { hex: string; label: string }[] = [
  { hex: "#ffffff", label: "Branco" },
  { hex: "#fef9ef", label: "Creme" },
  { hex: "#f1f5f9", label: "Cinza claro" },
  { hex: "#1e293b", label: "Ardósia escuro" },
  { hex: "#0f172a", label: "Noturno" },
];

export function SettingsDialog({
  initialTab = "gameplay",
  initialDeviceSubTab = "audio",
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
  showSideMascot = true,
  noteParticles = true,
  themeAnimations = true,
  streakGlow = true,
  sheetBgColor = null,
  regionChoice,
  regionLabel,
  regionAutomatic,
  festivity,
  visualEffects: _visualEffects,
  judgeDifficulty,
  useUniversalStickingNotation,
  leftHanded,
  autoStickingDefault,
  showGrooveCard,
  bandFollowDrummer = false,
  bindingBook,
  globalSettings,
  midiDevices,
  midiSelectedId,
  midiStatus,
  midiError = null,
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
  onShowSideMascot,
  onNoteParticles,
  onThemeAnimations,
  onStreakGlow,
  onSheetBgColor,
  onRegion,
  onFestivity,
  onVisualEffects: _onVisualEffects,
  onJudgeDifficulty,
  onUniversalStickingNotation,
  onLeftHanded,
  onAutoStickingDefault,
  onShowGrooveCard,
  onBandFollowDrummer,
  onBindKeyboardKey,
  onResetBindings,
  onOpenPadMapping,
  onSelectMidiDevice,
  onRefreshMidiDevices,
  onReconnectMidi,
  onPatchGlobalMidi,
  onPatchGlobalAudio,
  onPatchGlobalSystem,
  onTestMetronome,
  onTestSound,
  calibrationHost,
  onExportBackup,
  onImportBackup,
  onClearCache,
  onClose,
}: {
  initialTab?: SettingsTabId;
  initialDeviceSubTab?: DeviceSubTab;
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
  showSideMascot?: boolean;
  noteParticles?: boolean;
  themeAnimations?: boolean;
  streakGlow?: boolean;
  sheetBgColor?: string | null;
  regionChoice: RegionChoice;
  regionLabel: string;
  regionAutomatic: boolean;
  festivity: FestivityChoice;
  visualEffects?: boolean;
  judgeDifficulty: JudgeDifficultyId;
  useUniversalStickingNotation: boolean;
  leftHanded: boolean;
  autoStickingDefault: boolean;
  showGrooveCard: boolean;
  bandFollowDrummer?: boolean;
  bindingBook: BindingBook;
  globalSettings: GlobalSettings;
  midiDevices: readonly MidiDevice[];
  midiSelectedId: string;
  midiStatus: MidiStatus;
  midiError?: string | null;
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
  onShowSideMascot?: (on: boolean) => void;
  onNoteParticles?: (on: boolean) => void;
  onThemeAnimations?: (on: boolean) => void;
  onStreakGlow?: (on: boolean) => void;
  onSheetBgColor?: (hex: string | null) => void;
  onRegion: (choice: RegionChoice) => void;
  onFestivity: (choice: FestivityChoice) => void;
  onVisualEffects?: (on: boolean) => void;
  onJudgeDifficulty: (next: JudgeDifficultyId) => void;
  onUniversalStickingNotation: (on: boolean) => void;
  onLeftHanded: (on: boolean) => void;
  onAutoStickingDefault: (on: boolean) => void;
  onShowGrooveCard: (on: boolean) => void;
  onBandFollowDrummer?: (on: boolean) => void;
  onBindKeyboardKey?: (piece: PieceId, code: string) => void;
  onResetBindings?: () => void;
  onOpenPadMapping?: () => void;
  onSelectMidiDevice: (id: string) => void;
  onRefreshMidiDevices: () => void;
  onReconnectMidi?: () => void;
  onPatchGlobalMidi: (patch: Partial<GlobalMidiSettings>) => void;
  onPatchGlobalAudio: (patch: Partial<GlobalAudioSettings>) => void;
  onPatchGlobalSystem: (patch: Partial<GlobalSystemSettings>) => void;
  onTestMetronome: () => void;
  onTestSound: () => void;
  calibrationHost?: CalibrationHost;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onClearCache: () => Promise<{ clearedStems: boolean; clearedModel: boolean }>;
  onClose: () => void;
}) {
  void _visualEffects;
  void _onVisualEffects;
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [deviceSubTab, setDeviceSubTab] = useState<DeviceSubTab>(initialDeviceSubTab);
  const [nameDraft, setNameDraft] = useState(profileName);
  const [capturingPiece, setCapturingPiece] = useState<PieceId | null>(null);

  const activeThemeDef = getThemeById(theme);
  const hasThemeAnims = themeHasAnimations(theme);
  const effectiveSheetColor = sheetBgColor ?? activeThemeDef.staff.paperBg;

  const keyboardShortcuts = PIECE_ORDER.map((id) => {
    const keyBinding = bindingBook[id].find((b) => b.kind === "keyboard");
    return { id, label: PIECES[id].label, key: keyBinding ? bindingLabel(keyBinding) : "—" };
  });

  // Inline keyboard shortcut capture inside Dispositivo -> Teclado
  useEffect(() => {
    if (!capturingPiece || !onBindKeyboardKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === "Escape") {
        setCapturingPiece(null);
        return;
      }
      if (event.code) {
        onBindKeyboardKey(capturingPiece, event.code);
        setCapturingPiece(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturingPiece, onBindKeyboardKey]);

  function commitName() {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== profileName) onProfileName(trimmed);
    else setNameDraft(profileName);
  }

  return (
    <Modal title="Configurações" className="is-settings-modal" onClose={onClose}>
      <div className="settings-modal-root" data-screen="settings" data-settings-tab={activeTab}>
        <div className="settings-tabs-bar">
          <div className="settings-level-tabs is-four" role="tablist" aria-label="Abas de configurações">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "gameplay"}
              className={`settings-level-tab${activeTab === "gameplay" ? " is-active" : ""}`}
              onClick={() => setActiveTab("gameplay")}
            >
              Jogabilidade
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "visual"}
              className={`settings-level-tab${activeTab === "visual" ? " is-active" : ""}`}
              onClick={() => setActiveTab("visual")}
            >
              Visual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "device"}
              className={`settings-level-tab${activeTab === "device" ? " is-active" : ""}`}
              onClick={() => setActiveTab("device")}
            >
              Dispositivo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "profile"}
              className={`settings-level-tab${activeTab === "profile" ? " is-active" : ""}`}
              onClick={() => setActiveTab("profile")}
            >
              Perfil
            </button>
          </div>
        </div>

        <div className="settings-tab-scroll">
        {/* ABA 4: PERFIL — apenas dados básicos definidos na criação do perfil (sem Tema) */}
        {activeTab === "profile" ? (
          <div className="settings" data-settings-panel="profile">
            <h3 className="settings-section-title">Dados do Perfil</h3>
            <div className="gset-url-row">
              <input
                type="text"
                className="gset-input"
                maxLength={24}
                aria-label={PROFILE_NAME_ARIA_LABEL}
                title={PROFILE_NAME_TITLE}
                placeholder={PROFILE_NAME_PLACEHOLDER}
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

            <div className="choice-row" role="group" aria-label="Tipo de perfil">
              <span>Tipo de perfil</span>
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

            <div className="choice-row" role="group" aria-label="Mão dominante">
              <span>Mão dominante</span>
              <button
                type="button"
                className={`choice${!leftHanded ? " is-on" : ""}`}
                aria-pressed={!leftHanded}
                onClick={() => onLeftHanded(false)}
              >
                Destro (R / L)
              </button>
              <button
                type="button"
                className={`choice${leftHanded ? " is-on" : ""}`}
                aria-pressed={leftHanded}
                onClick={() => onLeftHanded(true)}
              >
                Canhoto (L / R)
              </button>
            </div>

            <div className="gset-field">
              <span className="gset-field-label">Mascote do perfil</span>
              <MascotPicker
                value={mascotId}
                compact
                ariaLabel="Mascote do perfil"
                onChange={onMascot}
              />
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
        ) : null}

        {/* ABA 2: JOGABILIDADE (sem atalhos de teclado) */}
        {activeTab === "gameplay" ? (
          <div className="settings" data-settings-panel="gameplay">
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
                checked={autoStickingDefault}
                onChange={(event) => onAutoStickingDefault(event.target.checked)}
              />
              <span>
                Mãos auto (R / L) por padrão em músicas
                <small className="settings-hint">Sugere manulação automática ao abrir músicas importadas.</small>
              </span>
            </label>

            <h3 className="settings-section-title">Dificuldade e Pista</h3>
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
                Cartão do groove
                <small className="settings-hint">Exibe o resumo visual do ritmo quando disponível.</small>
              </span>
            </label>
            <label className="touch-check">
              <input type="checkbox" checked={pro} onChange={(event) => onPro(event.target.checked)} />
              <span>
                Modo Pro
                <small className="settings-hint">Exibe indicador de precisão (ms) e contadores P / B / E no HUD.</small>
              </span>
            </label>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={bandFollowDrummer}
                onChange={(event) => onBandFollowDrummer?.(event.target.checked)}
              />
              <span>
                Baterista Noob — a banda precisa se adaptar ao tempo dele
                <small className="settings-hint">
                  Se você tocar em um ritmo constante, mas um pouco adiantado, atrasado ou em outro andamento,
                  os outros instrumentos ajustam suavemente a velocidade para correr atrás de você.
                </small>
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
            <label className="touch-check">
              <input type="checkbox" checked={colored} onChange={(event) => onColored(event.target.checked)} />
              Notas coloridas
            </label>
          </div>
        ) : null}

        {/* ABA 2: VISUAL */}
        {activeTab === "visual" ? (
          <div className="settings" data-settings-panel="visual">
            <h3 className="settings-section-title">Tema</h3>
            <div className="gset-field">
              <span className="gset-field-label">Tema visual</span>
              <ThemePickerButton
                value={theme}
                previewScope="root"
                placement="down"
                fullWidth
                ariaLabel="Tema do perfil"
                onChange={onTheme}
              />
            </div>

            <h3 className="settings-section-title">Exibição de trilhas</h3>
            <div className="choice-row" role="group" aria-label="Exibição de trilhas">
              <button
                type="button"
                className={`choice${laneLayout === "song" ? " is-on" : ""}`}
                aria-pressed={laneLayout === "song"}
                onClick={() => onLaneLayout("song")}
              >
                Exibir apenas as trilhas da música
              </button>
              <button
                type="button"
                className={`choice${laneLayout === "kit" ? " is-on" : ""}`}
                aria-pressed={laneLayout === "kit"}
                onClick={() => onLaneLayout("kit")}
              >
                Seguir configuração do meu dispositivo
              </button>
            </div>

            <h3 className="settings-section-title">Mascote e Efeitos</h3>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={showSideMascot}
                onChange={(event) => onShowSideMascot?.(event.target.checked)}
              />
              <span>
                Mascote ao lado
                <small className="settings-hint">Exibe o mascote ativo no palco e na tela de resumo.</small>
              </span>
            </label>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={countInAnimation}
                onChange={(event) => onCountInAnimation(event.target.checked)}
              />
              <span>
                Mascote no count-in
                <small className="settings-hint">Anima o mascote tocando baquetas durante a contagem inicial.</small>
              </span>
            </label>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={noteParticles}
                onChange={(event) => onNoteParticles?.(event.target.checked)}
              />
              <span>
                Estrelinhas/partículas junto das notas
                <small className="settings-hint">Rastro cintilante e faíscas de impacto nas notas.</small>
              </span>
            </label>
            <label className={`touch-check${!hasThemeAnims ? " is-disabled" : ""}`}>
              <input
                type="checkbox"
                checked={hasThemeAnims && themeAnimations}
                disabled={!hasThemeAnims}
                onChange={(event) => onThemeAnimations?.(event.target.checked)}
              />
              <span>
                Animações do tema
                <small className="settings-hint">
                  {hasThemeAnims
                    ? "Nuvens e notas musicais flutuantes do tema Céu Divertido."
                    : `Indisponível para "${activeThemeDef.label}" — hoje apenas o tema Céu Divertido possui animações.`}
                </small>
              </span>
            </label>
            <label className="touch-check">
              <input
                type="checkbox"
                checked={streakGlow}
                onChange={(event) => onStreakGlow?.(event.target.checked)}
              />
              <span>
                Brilho nas trilhas (Modo Rock / Streak Glow)
                <small className="settings-hint">
                  Aura energética pulsante nas trilhas 3D e 2D ao alcançar estado Rock.
                </small>
              </span>
            </label>

            <h3 className="settings-section-title">Partitura</h3>
            <div className="settings-sheet-bg-row">
              <label className="settings-color-pick">
                <span>Cor de fundo da partitura</span>
                <input
                  type="color"
                  aria-label="Cor de fundo da partitura"
                  value={effectiveSheetColor}
                  onChange={(event) => onSheetBgColor?.(event.target.value)}
                />
              </label>
              <div className="settings-color-swatches" role="group" aria-label="Cores rápidas da partitura">
                {SHEET_BG_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    className={`settings-color-swatch${sheetBgColor === swatch.hex ? " is-active" : ""}`}
                    style={{ background: swatch.hex }}
                    aria-label={`Fundo ${swatch.label}`}
                    title={swatch.label}
                    onClick={() => onSheetBgColor?.(swatch.hex)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="gset-btn"
                disabled={sheetBgColor == null}
                onClick={() => onSheetBgColor?.(null)}
              >
                Usar padrão do tema
              </button>
            </div>
          </div>
        ) : null}

        {/* ABA 3: DISPOSITIVO (Áudio + MIDI + Teclado configurável + Sistema) */}
        {activeTab === "device" ? (
          <div className="gset-panel" data-settings-panel="device">
            <div className="settings-subtabs is-four" role="tablist" aria-label="Seções de dispositivo">
              <button
                type="button"
                role="tab"
                aria-selected={deviceSubTab === "audio"}
                className={`settings-subtab${deviceSubTab === "audio" ? " is-active" : ""}`}
                onClick={() => setDeviceSubTab("audio")}
              >
                Áudio
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={deviceSubTab === "midi"}
                className={`settings-subtab${deviceSubTab === "midi" ? " is-active" : ""}`}
                onClick={() => setDeviceSubTab("midi")}
              >
                MIDI
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={deviceSubTab === "keyboard"}
                className={`settings-subtab${deviceSubTab === "keyboard" ? " is-active" : ""}`}
                onClick={() => setDeviceSubTab("keyboard")}
              >
                Teclado
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={deviceSubTab === "system"}
                className={`settings-subtab${deviceSubTab === "system" ? " is-active" : ""}`}
                onClick={() => setDeviceSubTab("system")}
              >
                Sistema
              </button>
            </div>

            {deviceSubTab === "keyboard" ? (
              <div className="settings-device-kbd">
                <section className="gset-card">
                  <div className="gset-card-head">
                    <div>
                      <h3 className="gset-card-title">Atalhos de teclado</h3>
                      <p className="gset-card-sub">
                        {capturingPiece
                          ? `Pressione a nova tecla para "${PIECES[capturingPiece].label}" (Esc cancela)...`
                          : "Toque em qualquer peça para redefinir a tecla de entrada."}
                      </p>
                    </div>
                    {onResetBindings ? (
                      <button type="button" className="gset-btn" onClick={onResetBindings}>
                        Restaurar padrão
                      </button>
                    ) : null}
                  </div>
                  <div className="settings-kbd-grid" aria-label="Atalhos de teclado configuráveis">
                    {keyboardShortcuts.map((item) => {
                      const listening = capturingPiece === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`settings-kbd-item is-btn${listening ? " is-listening" : ""}`}
                          aria-pressed={listening}
                          onClick={() =>
                            onBindKeyboardKey
                              ? setCapturingPiece((prev) => (prev === item.id ? null : item.id))
                              : onOpenPadMapping?.()
                          }
                        >
                          <span>{item.label}</span>
                          <kbd>{listening ? "…" : item.key}</kbd>
                        </button>
                      );
                    })}
                  </div>
                  {onOpenPadMapping ? (
                    <div className="settings-kbd-footer">
                      <button type="button" className="gset-btn is-accent" onClick={onOpenPadMapping}>
                        Abrir mapeamento avançado (MIDI / Cores / Teclado) →
                      </button>
                    </div>
                  ) : null}
                </section>
              </div>
            ) : deviceSubTab === "midi" ? (
              <GlobalMidiTab
                settings={globalSettings.midi}
                devices={midiDevices}
                selectedDeviceId={midiSelectedId}
                midiStatus={midiStatus}
                midiError={midiError}
                midiMonitor={midiMonitor}
                lastMidiEvent={lastMidiEvent}
                showPadMappingAction={Boolean(onOpenPadMapping)}
                onSelectDevice={onSelectMidiDevice}
                onRefreshDevices={onRefreshMidiDevices}
                onReconnectMidi={onReconnectMidi}
                onOpenPadMapping={onOpenPadMapping}
                onChange={onPatchGlobalMidi}
              />
            ) : deviceSubTab === "audio" ? (
              <GlobalAudioTab
                settings={globalSettings.audio}
                onChange={onPatchGlobalAudio}
                onTestMetronome={onTestMetronome}
                onTestSound={onTestSound}
                calibrationHost={calibrationHost}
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
        ) : null}
        </div>
        <footer className="settings-build-footer">
          <span className="gset-build-stamp" data-build-stamp title="Versão e commit em execução neste aparelho">
            {formatBuildStamp()}
          </span>
        </footer>
      </div>
    </Modal>
  );
}
