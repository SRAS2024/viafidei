import type { AudioStatus } from "expo-audio";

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
        return { remove: () => undefined };
      },
      replace: (source: unknown) =>
        mockNative.calls.push(
          typeof source === "number" ? "silence" : `replace ${(source as { uri: string }).uri}`,
        ),
      play: () => mockNative.calls.push("play"),
      pause: () => mockNative.calls.push("pause"),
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

function backend() {
  const b = createExpoBackend();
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
    jest.setSystemTime(1_000_000 + 19_999); // the clock moves, no timer fires (Android, locked)
    update({ isLoaded: false, isBuffering: true, playing: false });
    expect(seen.failed).toBe(0);
    jest.setSystemTime(1_000_000 + 20_000);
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
    jest.setSystemTime(1_000_000 + 60_000);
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
    jest.setSystemTime(1_000_000 + 60_000);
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
