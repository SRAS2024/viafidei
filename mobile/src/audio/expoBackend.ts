/**
 * The expo-audio side of the player: one native player for the app, background playback,
 * lock-screen controls (title and album, play/pause; no seeking inside a prayer).
 */
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from "expo-audio";

import type { AudioBackend } from "./engine";

const SILENCE = require("../../assets/audio/silence.m4a") as number;
const LOAD_TIMEOUT_MS = 20_000;

export function createExpoBackend(): AudioBackend {
  let player: AudioPlayer | null = null;
  let ended: () => void = () => undefined;
  let failed: () => void = () => undefined;
  let remote: (playing: boolean) => void = () => undefined;
  let expectPlaying = false;
  let silent = false;
  let loadTimer: ReturnType<typeof setTimeout> | null = null;
  let modeSet = false;
  /** Seconds into the current clip (for a retry from where it stopped). */
  let lastTime = 0;
  /** A start point to seek to once the clip has loaded (a retry). */
  let pendingSeek = 0;

  const clearLoad = () => {
    if (loadTimer) clearTimeout(loadTimer);
    loadTimer = null;
  };

  const ensure = (): AudioPlayer => {
    if (!modeSet) {
      modeSet = true;
      void setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: "doNotMix",
      }).catch(() => undefined);
    }
    if (player) return player;
    const p = createAudioPlayer(null, { updateInterval: 250 });
    p.addListener("playbackStatusUpdate", (s: AudioStatus) => {
      if (s.isLoaded) clearLoad();
      if (s.isLoaded && !silent) {
        if (pendingSeek > 0) {
          const at = pendingSeek;
          pendingSeek = 0;
          void p.seekTo(at).catch(() => undefined);
        } else if (s.currentTime > 0) lastTime = s.currentTime;
      }
      if (s.error) {
        clearLoad();
        if (!silent) failed();
        return;
      }
      if (s.didJustFinish && !silent) {
        expectPlaying = false;
        ended();
        return;
      }
      // A pause or play that did not come from the app: lock screen, headphones, a call.
      if (s.isLoaded && !s.isBuffering && !s.didJustFinish && s.playing !== expectPlaying) {
        expectPlaying = s.playing;
        remote(s.playing);
      }
    });
    player = p;
    return p;
  };

  return {
    playClip(uri, rate, fromSec = 0) {
      const p = ensure();
      silent = false;
      p.loop = false;
      lastTime = fromSec;
      pendingSeek = fromSec > 0 ? fromSec : 0;
      p.replace({ uri });
      p.setPlaybackRate(rate, "high");
      expectPlaying = true;
      p.play();
      clearLoad();
      loadTimer = setTimeout(() => {
        if (!p.isLoaded) failed();
      }, LOAD_TIMEOUT_MS);
    },
    position() {
      return silent ? 0 : lastTime;
    },
    playSilence() {
      const p = ensure();
      silent = true;
      pendingSeek = 0;
      lastTime = 0;
      clearLoad();
      p.replace(SILENCE);
      p.loop = true;
      p.setPlaybackRate(1);
      expectPlaying = true;
      p.play();
    },
    pause() {
      expectPlaying = false;
      player?.pause();
    },
    resume() {
      expectPlaying = true;
      player?.play();
    },
    setRate(rate) {
      if (player && !silent) player.setPlaybackRate(rate, "high");
    },
    stop() {
      clearLoad();
      pendingSeek = 0;
      lastTime = 0;
      expectPlaying = false;
      silent = false;
      if (player) {
        player.pause();
        player.loop = false;
      }
    },
    lockScreen(meta) {
      const p = ensure();
      try {
        if (meta) {
          p.setActiveForLockScreen(
            true,
            { title: meta.title, artist: "Via Fidei", albumTitle: meta.album ?? undefined },
            { showSeekBackward: false, showSeekForward: false },
          );
        } else p.setActiveForLockScreen(false);
      } catch {
        // Lock-screen controls are a convenience; praying continues without them.
      }
    },
    onEnded(cb) {
      ended = cb;
    },
    onError(cb) {
      failed = cb;
    },
    onRemote(cb) {
      remote = cb;
    },
  };
}
