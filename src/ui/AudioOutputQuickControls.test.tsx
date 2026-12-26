import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { formatBuildStamp } from "../buildInfo";
import { hitTrace } from "../debug/hitTrace";
import { emptyLoop } from "../train/loop";
import { AudioOutputQuickControls } from "./AudioOutputQuickControls";
import { AudioSessionProvider } from "./AudioSessionContext";
import { PlayTopBar } from "./PlayTopBar";
import { WaitModeHeader } from "./wait/WaitModeHeader";

describe("Audio output quick controls & build stamp visibility", () => {
  it("renders P2/BT badge and Re-sincronizar button inside compact PlayTopBar", () => {
    const html = renderToStaticMarkup(
      <PlayTopBar
        title="Smells Like Teen Spirit"
        canEdit={false}
        judgeDifficulty="baqueta"
        onJudgeDifficulty={() => {}}
        outputProfile="bluetooth"
        outputLatencyMs={446}
        onToggleOutputProfile={() => {}}
        onResyncSession={() => {}}
        playing={false}
        countIn={false}
        loop={{ aSec: null, bSec: null, enabled: false }}
        loopError=""
        songBpm={117}
        rate={1}
        freeBpm={117}
        hasAudio
        metronome={false}
        mode="rockband"
        scoreOpen
        scoreLabel="Ocultar partitura"
        compact
        onMenu={() => {}}
        onPlay={() => {}}
        onStop={() => {}}
        onLoop={() => {}}
        onTempo={() => {}}
        onMetronome={() => {}}
        onMode={() => {}}
        onToggleScore={() => {}}
        mixer={null}
      />,
    );

    expect(html).toContain('data-compact="1"');
    expect(html).toContain('data-output-profile="bluetooth"');
    expect(html).toContain("BT ~446 ms");
    expect(html).toContain('data-action="resync-session"');
  });

  it("renders P2/BT badge and Re-sincronizar inside Learn/WaitModeHeader via AudioSessionProvider", () => {
    const html = renderToStaticMarkup(
      <AudioSessionProvider
        value={{
          outputProfile: "bluetooth",
          outputLatencyMs: 446,
          toggleOutputProfile: () => {},
          openResync: () => {},
          runWithSessionSync: (_bpm, proceed) => proceed(),
        }}
      >
        <WaitModeHeader
          title="Sequência de caixa"
          barRangeLabel="Comp. 1–2"
          status="ready"
          bpm={80}
          metronome
          difficulty="full"
          chordMode="together"
          startMode="count-in"
          noteStyle="instruments"
          theme="studio-dark"
          onBack={() => {}}
          onTogglePlay={() => {}}
          onRestart={() => {}}
          onBpmDelta={() => {}}
          onBpmReset={() => {}}
          onToggleMetronome={() => {}}
          onDifficulty={() => {}}
          onChordMode={() => {}}
          onStartMode={() => {}}
          onNoteStyle={() => {}}
        />
      </AudioSessionProvider>,
    );

    expect(html).toContain('data-component="audio-quick-controls"');
    expect(html).toContain("BT ~446 ms");
    expect(html).toContain('data-action="resync-session"');
  });

  it("renders standalone AudioOutputQuickControls and formats build stamp", () => {
    const html = renderToStaticMarkup(
      <AudioOutputQuickControls
        outputProfile="wired"
        outputLatencyMs={0}
        onToggleOutputProfile={() => {}}
        onResyncSession={() => {}}
      />,
    );
    expect(html).toContain("P2 0 ms");
    expect(html).toContain("Re-sincronizar");
    expect(formatBuildStamp()).toMatch(/^v\d+\.\d+\.\d+ · /);
  });

  it("renders the Trace control block between top-center (Play/Stop/Loop) and top-right (Metronome/3D/Hands) when Trace Mode is enabled", () => {
    try {
      hitTrace.setEnabled(true);
      const html = renderToStaticMarkup(
        <PlayTopBar
          title="Seven Nation Army"
          canEdit={false}
          judgeDifficulty="baqueta"
          onJudgeDifficulty={() => {}}
          playing={false}
          countIn={false}
          loop={emptyLoop()}
          loopError=""
          songBpm={124}
          rate={1}
          freeBpm={124}
          hasAudio
          metronome={false}
          mode="rockband"
          scoreOpen
          scoreLabel="Ocultar partitura"
          onMenu={() => {}}
          onPlay={() => {}}
          onStop={() => {}}
          onLoop={() => {}}
          onTempo={() => {}}
          onMetronome={() => {}}
          onMode={() => {}}
          onToggleScore={() => {}}
          mixer={null}
        />,
      );
      const centerIdx = html.indexOf('class="top-center"');
      const traceIdx = html.indexOf('data-screen="top-trace"');
      const rightIdx = html.indexOf('class="top-right"');
      expect(html).toContain('data-trace-mode="1"');
      expect(centerIdx).toBeGreaterThan(-1);
      expect(traceIdx).toBeGreaterThan(centerIdx);
      expect(rightIdx).toBeGreaterThan(traceIdx);
      expect(html).toContain('aria-label="Começar a gravar trace"');
      expect(html).toContain('aria-label="Limpar trace"');
    } finally {
      hitTrace.setEnabled(false);
    }
  });
});
