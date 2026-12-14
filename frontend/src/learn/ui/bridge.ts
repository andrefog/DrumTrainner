import { useCallback, useLayoutEffect, useRef } from "react";
import type { PieceId } from "../../types/score";
import type { Trainer } from "../../ui/useTrainer";

/** Hands the existing highway to a lesson, then gives it back. */
export function useLearnBridge(trainer: Trainer) {
  const ref = useRef(trainer);
  const savedRate = useRef(1);
  useLayoutEffect(() => {
    ref.current = trainer;
  }, [trainer]);

  const releaseCanvas = useCallback(() => {
    const current = ref.current;
    const { engine } = current;
    engine.clock.stop();
    engine.clock.setGuide(current.guide);
    engine.clock.setMetronome(current.metronome);
    engine.clock.setPlaybackRate(savedRate.current);
    engine.setColoredNotes(current.coloredNotes);
    engine.setMode(current.mode);
    engine.setActivePieces(current.activePieces);
    const game = current.gameRef.current;
    const upper = current.upperRef.current;
    if (game && upper) engine.start(game, upper);
  }, []);

  const prepare = useCallback((pieces: readonly PieceId[]) => {
    const { engine } = ref.current;
    savedRate.current = engine.clock.playbackRate;
    engine.clock.setTransport(null);
    engine.clock.setPlaybackRate(1);
    engine.clock.setMetronome(true);
    engine.setCountIn(false, false);
    engine.setColoredNotes(true);
    engine.setMode("rockband");
    engine.setActivePieces(pieces);
  }, []);

  const restoreSong = useCallback(() => {
    const current = ref.current;
    releaseCanvas();
    if (current.chart) void current.engine.loadImportedSong(current.chart, current.playback);
    else if (current.presetId) void current.engine.loadPreset(current.presetId);
  }, [releaseCanvas]);

  return { engine: trainer.engine, prepare, releaseCanvas, restoreSong };
}
