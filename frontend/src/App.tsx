import { useCallback, useState } from "react";
import type { KitProfileId } from "./input/kitProfile";
import { ChartEditor } from "./ui/ChartEditor";
import { GameScreen } from "./ui/GameScreen";
import { LibraryScreen } from "./ui/LibraryScreen";
import { Modal } from "./ui/Modal";
import { SummaryModal } from "./ui/SummaryModal";
import { usePieceColors } from "./ui/usePieceColors";
import { useTrainer } from "./ui/useTrainer";
import { useUiPrefs } from "./ui/useUiPrefs";
import "./styles/app.css";

export default function App() {
  const trainer = useTrainer();
  const prefs = useUiPrefs();
  const [screen, setScreen] = useState<"play" | "library">("play");
  const [colorProfile, setColorProfile] = useState<KitProfileId>("generic");
  const { colors, setColor, reset } = usePieceColors(colorProfile);
  const onProfile = useCallback((profile: KitProfileId) => setColorProfile(profile), []);
  const { hud, engine, editorOpen, setEditorOpen, openSummary, setDismissedSummary, chart, playback, stemsReady } = trainer;

  return (
    <div id="app" data-pro={prefs.pro ? "on" : "off"} data-note-style={prefs.noteStyle} data-dock-edge={prefs.dock}>
      <GameScreen
        trainer={trainer}
        prefs={prefs}
        colors={colors}
        covered={screen === "library"}
        onLibrary={() => setScreen("library")}
        onProfile={onProfile}
        onColor={setColor}
        onResetColors={reset}
      />
      {screen === "library" ? (
        <LibraryScreen trainer={trainer} onBack={() => setScreen("play")} onOpened={() => setScreen("play")} />
      ) : null}
      {openSummary ? (
        <Modal title="Resumo da música" onClose={() => setDismissedSummary(hud.summarySeq)}>
          <SummaryModal
            summary={openSummary}
            onClose={() => setDismissedSummary(hud.summarySeq)}
            onReplay={() => {
              setDismissedSummary(hud.summarySeq);
              void engine.replay();
            }}
          />
        </Modal>
      ) : null}
      {editorOpen ? (
        <ChartEditor
          source={chart}
          backingUrl={playback?.backing ?? null}
          canKeepAudio={stemsReady}
          colors={colors}
          onClose={() => setEditorOpen(false)}
          onTest={(song, keepAudio) => {
            setScreen("play");
            void trainer.testEdited(song, keepAudio);
          }}
        />
      ) : null}
    </div>
  );
}