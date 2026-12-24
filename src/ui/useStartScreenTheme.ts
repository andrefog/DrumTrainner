import { useCallback, useEffect, useRef, useState } from "react";
import {
  START_THEME_AUDIO_URL,
  START_THEME_FADE_OUT_MS,
  StartScreenAudioPlayer,
  type StartThemeState,
} from "../audio/startScreenTheme";

/**
 * Hosts the Start Screen background music player above ProfilePicker so:
 * - React StrictMode double-mount cleanly creates a fresh live player instance per mount cycle;
 * - Persisted `enabled` (`globalSettings.audio.startMusicEnabled`) is respected across reloads and returns;
 * - Entering a profile triggers a smooth 380ms Web Audio fade-out without being cut off by unmount.
 */
export function useStartScreenTheme(params: {
  active: boolean;
  enabled: boolean;
  masterVolume: number;
  backingVolume: number;
  onEnabledChange: (next: boolean) => void;
}) {
  const { active, enabled, masterVolume, backingVolume, onEnabledChange } = params;
  const playerRef = useRef<StartScreenAudioPlayer | null>(null);
  const latestRef = useRef({ active, enabled, masterVolume, backingVolume, onEnabledChange });
  useEffect(() => {
    latestRef.current = { active, enabled, masterVolume, backingVolume, onEnabledChange };
  });

  const [state, setState] = useState<StartThemeState>({
    isPlaying: false,
    autoplayBlocked: false,
    mutedByVolume: masterVolume * backingVolume <= 0.001,
  });

  // Create and dispose cleanly per effect lifecycle (100% React StrictMode safe!)
  useEffect(() => {
    const player = new StartScreenAudioPlayer(START_THEME_AUDIO_URL);
    playerRef.current = player;
    const unsub = player.subscribe(setState);
    const cur = latestRef.current;
    player.setVolume(cur.masterVolume, cur.backingVolume);
    if (cur.active && cur.enabled) {
      void player.tryAutoplay();
    }
    return () => {
      unsub();
      player.dispose();
      if (playerRef.current === player) {
        playerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    playerRef.current?.setVolume(masterVolume, backingVolume);
  }, [masterVolume, backingVolume]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    if (active && enabled) {
      if (!player.snapshot().isPlaying) {
        void player.tryAutoplay();
      }
    } else if (!active) {
      player.fadeOutAndStop(START_THEME_FADE_OUT_MS);
    } else {
      player.pause();
    }
  }, [active, enabled]);

  const toggle = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    const currentlyPlaying = player.snapshot().isPlaying;
    if (currentlyPlaying) {
      latestRef.current.onEnabledChange(false);
      player.pause();
    } else {
      latestRef.current.onEnabledChange(true);
      void player.play();
    }
  }, []);

  const fadeOut = useCallback(() => {
    playerRef.current?.fadeOutAndStop(START_THEME_FADE_OUT_MS);
  }, []);

  const readFrequencyData = useCallback(() => playerRef.current?.readFrequencyData() ?? null, []);

  return {
    isPlaying: state.isPlaying,
    autoplayBlocked: state.autoplayBlocked,
    mutedByVolume: state.mutedByVolume,
    toggle,
    fadeOut,
    readFrequencyData,
  };
}
