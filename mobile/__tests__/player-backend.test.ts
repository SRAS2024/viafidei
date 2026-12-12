import type { AudioStatus } from "expo-audio";

import { Platform } from "react-native";

import { createExpoBackend, UPDATE_MS } from "@/audio/expoBackend";

/** The native player as the app sees it now (its updates reach JS a little later). */
const mockNative = {
  listener: null as ((s: AudioStatus) => void) | null,
  updateInterval: 0,
  loaded: false,
  playing: false,
  calls: [] as string[],
};

jest.mock("expo-audio", () => ({
  createAudioPlayer: (_source: unknown, options: { updateInterval: number }) => {
    mockNative.updateInterval = options.updateInterval;
    return {
      addListener: (_event: string, fn: (s: AudioStatus) => void) => {
        mockNative.listener = fn;
        return { remove: () => mockNative.calls.push("unheard") };
      },
      replace: (source: unknown) =>
        mockNative.calls.push(
          typeof source === "number" ? "silence" : `replace ${(source as { uri: string }).uri}`,
        ),
      play: () => mockNative.calls.push("play"),
      pause: () => mockNative.calls.push("pause"),
      remove: () => mockNative.calls.push("remove"),
      release: () => mockNative.calls.push("release"),
      seekTo: async (at: number) => void mockNative.calls.push(`seek ${at}`),
      setPlaybackRate: () => undefined,
      setActiveForLockScreen: () => undefined,
      loop: false,
      get isLoaded() {
        return mockNative.loaded;
      },
      get currentStatus() {
        return { isLoaded: mockNative.loaded, isBuffering: false, playing: mockNative.playing };
      },
    };
  },
  setAudioModeAsync: async () => undefined,
}));

/** One update as expo-audio sends it (a loaded, playing clip unless told otherwise). */
const update = (s: Partial<AudioStatus> = {}) =>
  mockNative.listener!({
    id: "player",
    currentTime: 0,
    playbackState: "ready",
    timeControlStatus: "playing",
    reasonForWaitingToPlay: "",
    mute: false,
    duration: 5,
    playing: true,
    loop: false,
    didJustFinish: false,
    isLoaded: true,
    playbackRate: 1,
    shouldCorrectPitch: true,
    isBuffering: false,
    ...s,
  } as AudioStatus);

/** The backend's clock (one that only moves forward): moved by hand, no timer fires. */
const clock = { t: 0 };

function backend() {
  const b = createExpoBackend(() => clock.t);
  const seen = { ended: 0, failed: 0, ticks: 0, remote: [] as boolean[] };
  b.onEnded(() => seen.ended++);
  b.onError(() => seen.failed++);
  b.onTick(() => seen.ticks++);
  b.onRemote((playing) => seen.remote.push(playing));
  return { b, seen };
}

const CLIP = "https://etviafidei.com/api/pray-along/clip/1?v=1";

beforeEach(() => {
  Object.assign(mockNative, { listener: null, loaded: false, playing: false, calls: [] });
  clock.t = 0;
  jest.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => jest.useRealTimers());

describe("the expo-audio player behind the lock screen", () => {
  it("every update from the player is a tick: the prayer's clock where no JS timer runs", () => {
    const { b, seen } = backend();
    b.playSilence();
    expect(mockNative.calls).toEqual(["silence", "play"]);
    update({ loop: true });
    update({ loop: true });
    update({ loop: true, playing: false, isLoaded: false });
    expect(seen.ticks).toBe(3);
  });

  it("reports every tenth of a second on Android, every quarter on iOS", () => {
    const { b } = backend();
    b.playSilence();
    expect(UPDATE_MS).toBe(250); // the tests run as iOS
    expect(mockNative.updateInterval).toBe(250);
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ Platform: { OS: "android" } }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const android = require("@/audio/expoBackend") as typeof import("@/audio/expoBackend");
      expect(android.UPDATE_MS).toBe(100);
    });
  });

  it("a clip not loaded after 20 s fails at the first update after, with no timer firing", () => {
    const { b, seen } = backend();
    b.playClip(CLIP, 1);
    update({ isLoaded: false, isBuffering: true, playing: false });
    clock.t = 19_999; // the clock moves, no timer fires (Android, locked)
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(0);
    clock.t = 20_000;
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(1);
    // Back in front, the timer that was due meanwhile fires: it does nothing more.
    jest.runOnlyPendingTimers();
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(1);
  });

  it("in front the timer fails it, once; a clip that loaded never fails", () => {
    const { b, seen } = backend();
    b.playClip(CLIP, 1);
    jest.advanceTimersByTime(20_000);
    expect(seen.failed).toBe(1);
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(1);

    const loaded = backend();
    loaded.b.playClip(CLIP, 1);
    mockNative.loaded = true;
    update();
    clock.t = 60_000;
    update();
    jest.runOnlyPendingTimers();
    expect(loaded.seen.failed).toBe(0);
  });

  it("an update the silence sent before the clip was asked for is not the clip loading", () => {
    const { b, seen } = backend();
    b.playSilence();
    b.playClip(CLIP, 1, 6.5); // tried again, from 6.5 s
    // On its way since before: the silence, loaded and playing; the clip is still loading.
    update({ loop: true, currentTime: 0.4 });
    expect(mockNative.calls.filter((c) => c.startsWith("seek"))).toEqual([]);
    expect(b.position()).toBe(6.5);
    expect(seen.remote).toEqual([]);
    // The clip itself loads: it goes to where it stopped, once.
    mockNative.loaded = true;
    mockNative.playing = true;
    update({ currentTime: 0 });
    update({ currentTime: 6.75 });
    expect(mockNative.calls.filter((c) => c.startsWith("seek"))).toEqual(["seek 6.5"]);
    expect(b.position()).toBe(6.75);
    // And its load guard is gone with it.
    clock.t = 60_000;
    update({ currentTime: 7 });
    expect(seen.failed).toBe(0);
  });

  it("the app's own pause is not undone by an update sent before it", () => {
    const { b, seen } = backend();
    b.playClip(CLIP, 1);
    mockNative.loaded = true;
    mockNative.playing = true;
    update();
    b.pause();
    mockNative.playing = false;
    update({ playing: true }); // sent just before the pause
    update({ playing: false });
    expect(seen.remote).toEqual([]);
    // The lock screen's play and pause are still followed.
    mockNative.playing = true;
    update({ playing: true });
    mockNative.playing = false;
    update({ playing: false });
    expect(seen.remote).toEqual([true, false]);
  });

  it("the load guard ignores the phone's time being set (its clock only moves forward)", () => {
    const { b, seen } = backend();
    b.playClip(CLIP, 1);
    jest.setSystemTime(1_000_000 + 3_600_000); // the phone's time set an hour on
    update({ isLoaded: false, isBuffering: true, playing: false });
    jest.setSystemTime(0); // and back
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(0);
    clock.t = 20_000;
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(1);
  });

  it("a clip that failed while paused gives way to silence, cued: the lock screen's play plays it", () => {
    const { b, seen } = backend();
    b.playClip(CLIP, 1, 4);
    mockNative.loaded = true;
    mockNative.playing = true;
    update({ currentTime: 6 });
    b.pause();
    mockNative.playing = false;
    mockNative.loaded = false;
    update({ error: "network", playing: false, isLoaded: false } as Partial<AudioStatus>);
    expect(seen.failed).toBe(1);
    mockNative.calls.length = 0;
    b.cueSilence();
    // In the player, not playing: nothing is heard, and no other app's sound is taken over.
    expect(mockNative.calls).toEqual(["silence"]);
    expect(b.position()).toBe(0);
    // The failed clip's late update, and the silence loading paused, change nothing.
    update({ error: "network", playing: false, isLoaded: false } as Partial<AudioStatus>);
    mockNative.loaded = true;
    update({ loop: true, playing: false });
    expect(seen.failed).toBe(1);
    expect(seen.remote).toEqual([]);
    // The lock screen's play plays the silence: the update says so, and the prayer resumes.
    mockNative.playing = true;
    update({ loop: true, playing: true });
    expect(seen.remote).toEqual([true]);
    // Played again from where it stopped, the clip loads and goes to its place.
    b.playClip(CLIP, 1, 5);
    update({ currentTime: 0 });
    expect(mockNative.calls.filter((c) => c.startsWith("seek"))).toEqual(["seek 5"]);
    expect(seen.failed).toBe(1);
  });

  it("a clip that plays to its end or fails says so once; the silence never does", () => {
    const { b, seen } = backend();
    b.playSilence();
    update({ loop: true, error: "gone" } as Partial<AudioStatus>);
    expect(seen.failed).toBe(0);
    b.playClip(CLIP, 1);
    mockNative.loaded = true;
    update({ didJustFinish: true, playing: false });
    expect(seen.ended).toBe(1);
    b.playClip(CLIP, 1);
    update({ error: "network" } as Partial<AudioStatus>);
    expect(seen.failed).toBe(1);
    jest.runOnlyPendingTimers();
    expect(seen.failed).toBe(1);
  });
});

describe("headphones' play with nothing to pray", () => {
  const os0 = Platform.OS;
  const setOS = (os: typeof Platform.OS) =>
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  afterEach(() => setOS(os0));

  it("Android: the player is given up with its media session, and the next prayer has a new one", () => {
    setOS("android");
    const { b } = backend();
    b.playClip("a", 1);
    mockNative.calls.length = 0;
    b.quit();
    expect(mockNative.calls).toEqual(["pause", "unheard", "remove", "release"]);
    b.playClip("b", 1);
    expect(mockNative.calls.slice(-2)).toEqual(["replace b", "play"]);
  });

  it("iPhone: it is only stopped", () => {
    setOS("ios");
    const { b } = backend();
    b.playClip("a", 1);
    mockNative.calls.length = 0;
    b.quit();
    expect(mockNative.calls).toEqual(["pause"]);
  });
});
