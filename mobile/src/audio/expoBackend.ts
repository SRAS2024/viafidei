/**
 * The expo-audio side of the player: one native player for the app, background playback,
 * lock-screen controls (title and album, play/pause; no seeking inside a prayer).
 *
 * Its status updates are also the prayer's clock behind the lock screen (onTick). expo-audio
 * sends one every UPDATE_MS while the player plays, and one at each change (loaded, playing,
 * paused, finished, failed), from the native side, which keeps running there while JS timers
 * on Android do not. An update is delivered to JS later than it was sent, so it may describe
 * what played before the app's last change: what matters then (has this clip loaded? did
 * someone else pause it?) is asked of the player as it is now.
 */
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from "expo-audio";
import { Platform } from "react-native";

import { monotonicNow, type AudioBackend } from "./engine";

const SILENCE = require("../../assets/audio/silence.m4a") as number;
const LOAD_TIMEOUT_MS = 20_000;
/**
 * How often the player reports while it plays. Behind the lock screen Android ends a pause
 * (or a wait) at the first report after its moment, so it reports every tenth of a second
 * there; iOS keeps its JS timers in the background and redraws the lock screen at each
 * report, so it keeps a quarter of a second.
 */
export const UPDATE_MS = Platform.OS === "android" ? 100 : 250;

/** `now`: milliseconds on a clock that only moves forward (the tests pass their own). */
export function createExpoBackend(now: () => number = monotonicNow): AudioBackend {
  let player: AudioPlayer | null = null;
  /** The player's reports, listened to until it is given up. */
  let updates: { remove: () => void } | null = null;
  let ended: () => void = () => undefined;
  let failed: () => void = () => undefined;
  let remote: (playing: boolean) => void = () => undefined;
  let tick: () => void = () => undefined;
  let expectPlaying = false;
  let silent = false;
  /** When the clip being loaded counts as failed (0: none is loading), and its timer. */
  let loadBy = 0;
  let loadTimer: ReturnType<typeof setTimeout> | null = null;
  let modeSet = false;
  /** Seconds into the current clip (for a retry from where it stopped). */
  let lastTime = 0;
  /** A start point to seek to once the clip has loaded (a retry). */
  let pendingSeek = 0;

  const clearLoad = () => {
    if (loadTimer) clearTimeout(loadTimer);
    loadTimer = null;
    loadBy = 0;
  };

  /** A clip not loaded in time failed: once, on the timer or on the first update after. */
  const loadTimedOut = (p: AudioPlayer) => {
    if (!loadBy) return;
    clearLoad();
    if (!silent && !p.isLoaded) failed();
  };

  const onStatus = (p: AudioPlayer, s: AudioStatus) => {
    if (s.isLoaded && !silent) {
      if (loadBy || pendingSeek > 0) {
        // The update may be the silence's from before this clip was asked for: the player
        // says whether the clip itself has loaded.
        if (p.isLoaded) {
          clearLoad();
          if (pendingSeek > 0) {
            const at = pendingSeek;
            pendingSeek = 0;
            void p.seekTo(at).catch(() => undefined);
          }
        }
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
    // A pause or play that did not come from the app: lock screen, headphones, a call. The
    // update may have been sent before the app's own last pause or play, so it counts only
    // when the player, asked now, still differs.
    if (s.isLoaded && !s.isBuffering && !s.didJustFinish && s.playing !== expectPlaying) {
      const current = p.currentStatus;
      if (current.isLoaded && !current.isBuffering && current.playing !== expectPlaying) {
        expectPlaying = current.playing;
        remote(current.playing);
      }
    }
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
    const p = createAudioPlayer(null, { updateInterval: UPDATE_MS });
    updates = p.addListener("playbackStatusUpdate", (s: AudioStatus) => {
      onStatus(p, s);
      // Every update is also time passing, the only sign of it behind the lock screen.
      if (loadBy && now() >= loadBy) loadTimedOut(p);
      tick();
    });
    player = p;
    return p;
  };

  const backend: AudioBackend = {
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
      loadBy = now() + LOAD_TIMEOUT_MS;
      loadTimer = setTimeout(() => loadTimedOut(p), LOAD_TIMEOUT_MS);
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
    cueSilence() {
      // In place of a clip that failed while paused, and paused itself: a failed clip does
      // not play, so the lock screen's play would do nothing. This one plays, and the update
      // that says so resumes the prayer (onRemote), which loads the clip again.
      const p = ensure();
      silent = true;
      pendingSeek = 0;
      lastTime = 0;
      clearLoad();
      expectPlaying = false;
      p.replace(SILENCE);
      p.loop = true;
      p.setPlaybackRate(1);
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
    quit() {
      backend.stop();
      const p = player;
      if (Platform.OS !== "android" || !p) return;
      // The next prayer makes a new one (ensure).
      updates?.remove();
      updates = null;
      player = null;
      p.remove();
      p.release();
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
    onTick(cb) {
      tick = cb;
    },
  };
  return backend;
}
