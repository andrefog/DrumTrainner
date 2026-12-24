import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  NO_AUDIO_TOOLTIP,
  initialMidiDrumMix,
  resolveDynamicMixPanelState,
} from "../audio/midiMix";
import { SEPARATION_WAKE_LOCK_TIP } from "../separate/separationToasts";
import { emptyLoop } from "../train/loop";
import { PlayTopBar } from "./PlayTopBar";
import { MixerPanel } from "./MixerPanel";
import { SeparationProgressBalloon } from "./SeparationProgressBalloon";
import { TrackList } from "./TrackList";

const noop = () => {};

describe("Dynamic Mix UI, Separation Balloon & Fullscreen TopBar", () => {
  it("renders ONLY Música + Separar trilhas when unseparated MP3 is in Áudio mode, and MIDI tracks when toggled to MIDI", () => {
    const chartNotes = [
      { piece: "kick" as const },
      { piece: "snare" as const },
      { piece: "hihat_closed" as const },
    ];
    const audioState = resolveDynamicMixPanelState({
      listenMode: "song",
      separated: false,
      hasSongAudio: true,
      stemIds: ["other"],
      melodicParts: [],
      chartNotes,
      canSeparate: true,
    });

    const audioHtml = renderToStaticMarkup(
      <TrackList
        dynamicMix={audioState}
        mix={{ muted: { song: false }, solo: null }}
        volumes={{ song: 1 }}
        midiDrumMix={initialMidiDrumMix(false)}
        separating={false}
        progress=""
        blocked=""
        iconTheme="dark"
        onSourceChange={noop}
        onMute={noop}
        onSolo={noop}
        onVolume={noop}
        onToggleMidiDrumGroup={noop}
        onMidiDrumGroupVolume={noop}
        onToggleAllMidiDrums={noop}
        onMidiDrumMasterVolume={noop}
        onSeparate={noop}
      />,
    );

    expect(audioHtml).toContain("Música");
    expect(audioHtml).toContain("Separar trilhas");
    expect(audioHtml).toContain("Tocar em MIDI");
    expect(audioHtml).not.toContain("Bumbo");
    expect(audioHtml).not.toContain("Caixa");

    const midiState = resolveDynamicMixPanelState({
      listenMode: "none",
      separated: false,
      hasSongAudio: true,
      stemIds: ["other"],
      melodicParts: [],
      chartNotes,
      canSeparate: true,
    });

    const midiHtml = renderToStaticMarkup(
      <TrackList
        dynamicMix={midiState}
        mix={{ muted: {}, solo: null }}
        volumes={{}}
        midiDrumMix={initialMidiDrumMix(false)}
        separating={false}
        progress=""
        blocked=""
        iconTheme="dark"
        onSourceChange={noop}
        onMute={noop}
        onSolo={noop}
        onVolume={noop}
        onToggleMidiDrumGroup={noop}
        onMidiDrumGroupVolume={noop}
        onToggleAllMidiDrums={noop}
        onMidiDrumMasterVolume={noop}
        onSeparate={noop}
      />,
    );

    expect(midiHtml).toContain("Bumbo");
    expect(midiHtml).toContain("Caixa");
    expect(midiHtml).toContain("Chimbal");
    expect(midiHtml).toContain("Sem bateria");
    expect(midiHtml).not.toContain("Separar trilhas");
    expect(midiHtml).not.toContain('data-track="song"');
  });

  it("renders Continuar separação (17/56) in TrackList and MixerPanel when a partial checkpoint exists", () => {
    const audioState = resolveDynamicMixPanelState({
      listenMode: "song",
      separated: false,
      hasSongAudio: true,
      stemIds: ["other"],
      melodicParts: [],
      chartNotes: [{ piece: "kick" }, { piece: "snare" }],
      canSeparate: true,
    });

    const trackListHtml = renderToStaticMarkup(
      <TrackList
        dynamicMix={audioState}
        mix={{ muted: { song: false }, solo: null }}
        volumes={{ song: 1 }}
        midiDrumMix={initialMidiDrumMix(false)}
        separating={false}
        progress=""
        blocked=""
        resumeCheckpoint={{ completedSegments: 17, totalSegments: 56 }}
        iconTheme="dark"
        onSourceChange={noop}
        onMute={noop}
        onSolo={noop}
        onVolume={noop}
        onToggleMidiDrumGroup={noop}
        onMidiDrumGroupVolume={noop}
        onToggleAllMidiDrums={noop}
        onMidiDrumMasterVolume={noop}
        onSeparate={noop}
      />,
    );

    expect(trackListHtml).toContain("Continuar separação (17/56)");
    expect(trackListHtml).not.toContain("Separar trilhas");

    const panelHtml = renderToStaticMarkup(
      <MixerPanel
        difficulties={[]}
        difficulty="expert"
        tracks={[]}
        track={0}
        listenMode="song"
        listenOptions={[]}
        separatePhase="idle"
        separateDetail=""
        separateHint=""
        separateBlocked=""
        resumeCheckpoint={{ completedSegments: 17, totalSegments: 56 }}
        canSeparate
        backingName=""
        audioOn
        offsetMs={0}
        note=""
        error=""
        onDifficulty={noop}
        onTrack={noop}
        onListen={noop}
        onSeparate={noop}
        onLoad={noop}
        onShift={noop}
        onOffset={noop}
        onTest={noop}
      />,
    );

    expect(panelHtml).toContain("Continuar separação (17/56)");
    expect(panelHtml).not.toContain("Separar trilhas");
  });

  it("renders disabled Áudio button with exact PT-BR tooltip for songs without MP3", () => {
    const noAudioState = resolveDynamicMixPanelState({
      listenMode: "none",
      separated: false,
      hasSongAudio: false,
      stemIds: [],
      melodicParts: [{ id: "midi-1", label: "Teclado" }],
      chartNotes: [{ piece: "kick" }, { piece: "snare" }],
      canSeparate: false,
    });

    const html = renderToStaticMarkup(
      <TrackList
        dynamicMix={noAudioState}
        mix={{ muted: {}, solo: null }}
        volumes={{}}
        midiDrumMix={initialMidiDrumMix(false)}
        separating={false}
        progress=""
        blocked=""
        iconTheme="dark"
        onSourceChange={noop}
        onMute={noop}
        onSolo={noop}
        onVolume={noop}
        onToggleMidiDrumGroup={noop}
        onMidiDrumGroupVolume={noop}
        onToggleAllMidiDrums={noop}
        onMidiDrumMasterVolume={noop}
      />,
    );

    expect(html).toContain(`title="${NO_AUDIO_TOOLTIP}"`);
    expect(html).toContain("disabled");
    expect(html).toContain("Bateria");
    expect(html).toContain("Sem bateria");
    expect(html).toContain("Teclado");
  });

  it("renders SeparationProgressBalloon with wake-lock tip, MIDI action, and Cancel", () => {
    const html = renderToStaticMarkup(
      <SeparationProgressBalloon
        detail="Separando… segmento 4/12"
        progress={0.33}
        inMidiMode={false}
        onPlayMidiNow={noop}
        onCancel={noop}
      />,
    );

    expect(html).toContain("Separando… segmento 4/12");
    expect(html).toContain("33%");
    expect(html).toContain(SEPARATION_WAKE_LOCK_TIP);
    expect(html).toContain("Tocar em MIDI agora");
    expect(html).toContain("Cancelar");
  });

  it("renders fullscreen button in PlayTopBar only when supported and swaps icon label when active", () => {
    const baseProps = {
      title: "Groove Verso",
      canEdit: false,
      judgeDifficulty: "baqueta" as const,
      onJudgeDifficulty: noop,
      playing: false,
      countIn: false,
      loop: emptyLoop(),
      loopError: "",
      songBpm: 100,
      rate: 1,
      freeBpm: 100,
      hasAudio: false,
      metronome: false,
      mode: "rockband" as const,
      scoreOpen: true,
      scoreLabel: "Ocultar partitura",
      onMenu: noop,
      onEdit: noop,
      onPlay: noop,
      onStop: noop,
      onLoop: noop,
      onTempo: noop,
      onMetronome: noop,
      onMode: noop,
      onToggleScore: noop,
      mixer: null,
    };

    const hiddenHtml = renderToStaticMarkup(
      <PlayTopBar
        {...baseProps}
        fullscreen={{ isSupported: false, isFullscreen: false, toggleFullscreen: async () => {} }}
      />,
    );
    expect(hiddenHtml).not.toContain('data-action="fullscreen"');

    const enterHtml = renderToStaticMarkup(
      <PlayTopBar
        {...baseProps}
        fullscreen={{ isSupported: true, isFullscreen: false, toggleFullscreen: async () => {} }}
      />,
    );
    expect(enterHtml).toContain('data-action="fullscreen"');
    expect(enterHtml).toContain('title="Tela cheia"');
    expect(enterHtml).toContain('aria-label="Entrar em tela cheia"');

    const exitHtml = renderToStaticMarkup(
      <PlayTopBar
        {...baseProps}
        fullscreen={{ isSupported: true, isFullscreen: true, toggleFullscreen: async () => {} }}
      />,
    );
    expect(exitHtml).toContain('title="Sair da tela cheia"');
    expect(exitHtml).toContain('aria-label="Sair da tela cheia"');
  });
});
