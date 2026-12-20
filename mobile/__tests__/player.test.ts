import {
  ANSWER_MAX_MS,
  monotonicNow,
  PrayAlongEngine,
  playlistProblem,
  POLL_MAX_MS,
  POLL_MS,
  RETRY_MS,
  type AudioBackend,
  type Playlist,
  type PlaylistSource,
  type PlayerState,
} from "@/audio/engine";
import { getPlayer, prayAlongQuery } from "@/audio";
import { useAccount } from "@/store/account";
import { clipFileName } from "@/offline/clips";

const clip = (n: number, ready = true) => ({
  type: "clip" as const,
  url: `https://etviafidei.com/api/pray-along/clip/${n}${ready ? "?v=1" : ""}`,
  ready,
});
const list = (items: Playlist["items"], over: Partial<Playlist> = {}): Playlist => ({
  title: "Hail Mary",
  album: null,
  lang: "en",
  voice: "female",
  rate: 1,
  total: items.length,
  ready: items.length,
  missing: 0,
  items,
  ...over,
});

function rig(
  playlists: Playlist[],
  opts: {
    offline?: boolean;
    local?: Set<string>;
    otherVoice?: Playlist | null;
    loadError?: { code: string; status: number };
    /** A cleared timer still fires, as if its callback were already on its way. */
    leaky?: boolean;
  } = {},
) {
  let t = 0;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let seq = 0;
  const clock = {
    now: () => t,
    setTimeout: (fn: () => void, ms: number) => {
      const id = ++seq;
      timers.push({ at: t + ms, fn, id });
      return id;
    },
    clearTimeout: (id: unknown) => {
      if (opts.leaky) return;
      const i = timers.findIndex((x) => x.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  };
  /** Fires the JS timers due by `until`, in order. */
  const runTimers = async (until: number) => {
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > until) break;
      timers.shift();
      t = Math.max(t, next.at);
      next.fn();
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  /** The app in front: time passes and the JS timers fire. */
  const advance = async (ms: number) => {
    const end = t + ms;
    await runTimers(end);
    t = end;
  };
  const log: string[] = [];
  const cb: {
    ended?: () => void;
    error?: () => void;
    remote?: (p: boolean) => void;
    tick?: () => void;
  } = {};
  const pos = { sec: 0 };
  /**
   * The native player: it sends updates only while it plays (a clip or the silence), and
   * plays only what it can (a clip that failed cannot be played).
   */
  const native = { playing: false, playable: false, ticks: 0 };
  const backend: AudioBackend = {
    playClip: (uri, rate, from = 0) => {
      native.playing = true;
      native.playable = true;
      log.push(`clip ${uri.split("/").pop()} @${rate}${from ? ` from ${from}` : ""}`);
    },
    position: () => pos.sec,
    playSilence: () => {
      native.playing = true;
      native.playable = true;
      log.push("silence");
    },
    cueSilence: () => {
      native.playing = false;
      native.playable = true;
      log.push("cue silence");
    },
    pause: () => {
      native.playing = false;
      log.push("pause");
    },
    resume: () => {
      native.playing = true;
      log.push("resume");
    },
    setRate: (r) => log.push(`rate ${r}`),
    stop: () => {
      native.playing = false;
      log.push("stop");
    },
    quit: () => {
      native.playing = false;
      log.push("quit");
    },
    lockScreen: (m) => log.push(m ? `lock ${m.title}` : "lock off"),
    onEnded: (f) => (cb.ended = f),
    onError: (f) => (cb.error = f),
    onRemote: (f) => (cb.remote = f),
    onTick: (f) => (cb.tick = f),
  };
  /**
   * Behind the lock screen on Android for `ms`: no JS timer fires, while the native player
   * sends an update every `every` ms as long as it plays.
   */
  const locked = async (ms: number, every = 250) => {
    const end = t + ms;
    while (t < end) {
      t = Math.min(end, t + every);
      if (native.playing) {
        native.ticks++;
        cb.tick!();
      }
      await flush();
    }
  };
  /** Back in front: the JS timers that came due meanwhile fire now. */
  const unlock = async () => {
    await runTimers(t);
    await flush();
  };
  /** The clip plays to its end. */
  const clipEnds = () => {
    native.playing = false;
    cb.ended!();
  };
  /** The clip stops loading (the network is lost): the player holds a clip it cannot play. */
  const clipFails = () => {
    native.playing = false;
    native.playable = false;
    cb.error!();
  };
  /**
   * A pause the app did not make: the lock screen's or headphones' pause, or a call or
   * another app's sound taking over (Android pauses the player itself, and plays it again
   * when the call ends: `lockPlay`).
   */
  const lockPause = () => {
    native.playing = false;
    cb.remote!(false);
  };
  /** The lock screen's play (or the end of a call): the player plays, if it can, and says so. */
  const lockPlay = () => {
    if (!native.playable) return;
    native.playing = true;
    cb.remote!(true);
  };
  let n = 0;
  /**
   * The network: `hang` makes a question go unanswered (a request that failed waits for its
   * next try on a JS timer, frozen behind the lock screen on Android); `release` answers
   * those late, as when the phone is unlocked. `refusal` is the website's, because too many ask
   * at once: there is no playlist then but the phone's copy, if it has one (`copy`).
   */
  const net = {
    hang: false,
    refusal: null as { code: "rate_limited"; status: 429; retryAfter?: number } | null,
    copy: false,
    signals: [] as (AbortSignal | undefined)[],
  };
  const hung: (() => void)[] = [];
  const answer = () => ({
    playlist: playlists[Math.min(n - 1, playlists.length - 1)]!,
    ...(net.refusal ? { why: net.refusal } : null),
  });
  const source: PlaylistSource = {
    load: async (_target, signal) => {
      n++;
      net.signals.push(signal);
      if (net.hang) {
        const late = answer();
        return new Promise<typeof late>((resolve) => hung.push(() => resolve(late)));
      }
      if (opts.loadError) throw opts.loadError;
      if (net.refusal && !net.copy) throw net.refusal;
      return answer();
    },
    localClip: (u) => (opts.local?.has(u) ? `file:///clips/${u.split("/").pop()}` : null),
    isOffline: () => Boolean(opts.offline),
    ...(opts.otherVoice !== undefined ? { otherVoice: async () => opts.otherVoice ?? null } : {}),
  };
  const engine = new PrayAlongEngine(backend, source, clock);
  /** Every state the prayer has been in, in order. */
  const states: PlayerState[] = [];
  engine.subscribe((s) => {
    if (states.at(-1) !== s.state) states.push(s.state);
  });
  return {
    engine,
    log,
    cb,
    advance,
    loads: () => n,
    pos,
    native,
    net,
    release: async () => {
      for (const go of hung.splice(0)) go();
      await flush();
    },
    states,
    now: () => t,
    locked,
    unlock,
    clipEnds,
    clipFails,
    lockPause,
    lockPlay,
  };
}

const flush = () => new Promise((r) => setImmediate(r));

describe("never a partial prayer", () => {
  it("a playlist with a missing line does not play", async () => {
    const r = rig([
      list([clip(1), { type: "clip", url: "x", ready: false, missing: true }], { missing: 1 }),
    ]);
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    expect(r.engine.state).toMatchObject({ state: "error", error: "missing" });
    expect(r.log.some((l) => l.startsWith("clip"))).toBe(false);
  });

  it("waits (polling every 2.5 s) until every clip is ready, then plays from the start", async () => {
    const r = rig([list([clip(1), clip(2, false)], { ready: 1 }), list([clip(1), clip(2)])]);
    const started = r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    await r.advance(POLL_MS);
    await started;
    expect(r.loads()).toBe(2);
    expect(r.log).toContain("clip 1?v=1 @1");
  });

  it("offline, plays only when every clip is on the phone", async () => {
    const pl = list([clip(1), clip(2)]);
    const none = rig([pl], { offline: true });
    await none.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(none.engine.state).toMatchObject({ state: "error", error: "offline" });
    const all = rig([pl], {
      offline: true,
      local: new Set(pl.items.map((i) => (i as { url: string }).url)),
    });
    await all.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(all.log).toContain("clip 1?v=1 @1");
    expect(all.log.find((l) => l.startsWith("clip"))).toBe("clip 1?v=1 @1");
  });
});

describe("playing", () => {
  it("honours pauses exactly, speed, pause/resume mid-pause, and finishes", async () => {
    const r = rig([list([clip(1), { type: "pause", ms: 3000, reason: "intention" }, clip(2)])]);
    await r.engine.start({ kind: "novena", slug: "n", day: 1 }, "Day 1", 1.5);
    expect(r.log).toContain("lock Hail Mary");
    expect(r.log).toContain("clip 1?v=1 @1.5");
    r.cb.ended!();
    expect(r.log.at(-1)).toBe("silence");
    await r.advance(1000);
    r.engine.pause();
    expect(r.engine.state.state).toBe("paused");
    await r.advance(60_000); // paused: nothing moves
    r.engine.resume();
    await r.advance(1999);
    expect(r.log.at(-1)).toBe("silence");
    await r.advance(1);
    expect(r.log.at(-1)).toBe("clip 2?v=1 @1.5");
    r.cb.ended!();
    expect(r.engine.state.state).toBe("finished");
    expect(r.log.at(-1)).toBe("lock off");
  });

  it("starting another prayer stops the first", async () => {
    const r = rig([list([clip(1)]), list([clip(9)], { title: "Our Father" })]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    await r.engine.start({ kind: "prayer", slug: "b" }, "B", 1);
    expect(r.engine.state.key).toBe("prayer|b||");
    expect(r.log.filter((l) => l === "stop").length).toBeGreaterThanOrEqual(2);
  });

  it("network lost: the same clip is tried again every 3 s, then it continues", async () => {
    const r = rig([list([clip(1), clip(2)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.cb.error!();
    expect(r.engine.state.state).toBe("waiting");
    await r.advance(RETRY_MS);
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.filter((l) => l === "clip 1?v=1 @1")).toHaveLength(2);
  });

  it("a clip tried again starts a second before where it stopped, not from the start", async () => {
    const r = rig([list([clip(1), clip(2)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.pos.sec = 7.5;
    r.cb.error!();
    await r.advance(RETRY_MS);
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 6.5");
    // The retry never loaded (still at its start point): the same place is kept.
    r.pos.sec = 6.5;
    r.cb.error!();
    await r.advance(RETRY_MS);
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 6.5");
    // The next line starts from its beginning.
    r.cb.ended!();
    expect(r.log.at(-1)).toBe("clip 2?v=1 @1");
  });

  it("while preparing, a pause holds it (Resume asks again), and only Stop ends it", async () => {
    const r = rig([list([clip(1, false)], { ready: 0 })]);
    void r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    r.engine.pause();
    expect(r.engine.state.state).toBe("paused");
    expect(r.log.at(-1)).toBe("pause");
    await r.advance(POLL_MS * 3); // paused: nothing is asked
    expect(r.loads()).toBe(1);
    r.engine.resume();
    expect(r.engine.state.state).toBe("preparing");
    expect(r.log.at(-1)).toBe("silence");
    await flush();
    expect(r.loads()).toBe(2);
    r.engine.stop();
    expect(r.engine.state.state).toBe("stopped");
    await r.advance(POLL_MS * 3);
    expect(r.loads()).toBe(2);
    expect(r.log.some((l) => l.startsWith("clip"))).toBe(false);
    expect(r.log.slice(-2)).toEqual(["stop", "lock off"]);
  });

  it("gives up after two minutes without the network and says so", async () => {
    const r = rig([list([clip(1)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    for (let i = 0; i < 50 && r.engine.state.state !== "error"; i++) {
      r.cb.error!();
      await r.advance(RETRY_MS);
    }
    expect(r.engine.state).toMatchObject({ state: "error", error: "failed" });
  });

  it("the lock screen's pause and play are followed", async () => {
    const r = rig([list([clip(1)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.cb.remote!(false);
    expect(r.engine.state.state).toBe("paused");
    // Paused already: the player is left as it is (pausing it again would stop Android from
    // playing it again by itself after a call).
    expect(r.log).not.toContain("pause");
    r.cb.remote!(true);
    expect(r.engine.state.state).toBe("playing");
  });
});

describe("offline after the voice was changed", () => {
  const female = list([clip(1), clip(2)]);
  const male = list([clip(11), clip(12)], { voice: "male" });
  const local = new Set(female.items.map((i) => (i as { url: string }).url));

  it("plays the copy downloaded in the other voice, and says so", async () => {
    const r = rig([male], { offline: true, local, otherVoice: female });
    await r.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", otherVoice: true });
    expect(r.log).toContain("clip 1?v=1 @1");
  });

  it("also when the chosen voice was never saved (the load itself is offline)", async () => {
    const r = rig([male], {
      offline: true,
      local,
      otherVoice: female,
      loadError: { code: "offline", status: 0 },
    });
    await r.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", otherVoice: true });
  });

  it("not downloaded in either voice: the honest offline message", async () => {
    const r = rig([male], { offline: true, local: new Set(), otherVoice: female });
    await r.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(r.engine.state).toMatchObject({ state: "error", error: "offline", otherVoice: false });
  });

  it("online in the chosen voice, the other voice is never used", async () => {
    const r = rig([male], { otherVoice: female });
    await r.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", otherVoice: false });
    expect(r.log).toContain("clip 11?v=1 @1");
  });
});

/**
 * Round 4 (lane offline): the client's "offline" is only that no answer came. While the phone is
 * online that is the website not answering: the prayer never says the phone is offline then, nor
 * prays a copy that it would say is prayed offline. Offline, as before.
 */
describe("no answer while the phone is online (round 4)", () => {
  const pl = list([clip(1), clip(2)]);
  const noAnswer = { code: "offline", status: 0 };

  it("no answer at all, online: it says no answer came; offline, that the phone is offline", async () => {
    const online = rig([pl], { loadError: noAnswer });
    await online.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(online.engine.state).toMatchObject({ state: "error", error: "noAnswer" });
    const offline = rig([pl], { loadError: noAnswer, offline: true });
    await offline.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(offline.engine.state).toMatchObject({ state: "error", error: "offline" });
  });

  it("the phone's copy without every clip, online: no answer came, never offline", async () => {
    const r = rig([pl]);
    r.net.refusal = noAnswer as never;
    r.net.copy = true;
    await r.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(r.engine.state).toMatchObject({ state: "error", error: "noAnswer" });
    expect(r.log.filter((l) => l.startsWith("clip"))).toEqual([]);
  });

  it("online, a copy downloaded in the other voice is not prayed: it would be said to be offline", async () => {
    const male = list([clip(11), clip(12)], { voice: "male" });
    const female = list([clip(21), clip(22)]);
    const local = new Set(female.items.map((i) => (i as { url: string }).url));
    const online = rig([male], { local, otherVoice: female, loadError: noAnswer });
    await online.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(online.engine.state).toMatchObject({
      state: "error",
      error: "noAnswer",
      otherVoice: false,
    });
    expect(online.log.filter((l) => l.startsWith("clip"))).toEqual([]);
    // Offline, that copy is prayed, and the player says why.
    const offline = rig([male], { local, otherVoice: female, loadError: noAnswer, offline: true });
    await offline.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    expect(offline.engine.state).toMatchObject({ state: "playing", otherVoice: true });
  });
});

// A parish hall that prays together: all ask the website from one internet address.
describe("refused because too many ask at once", () => {
  const whole = list([clip(1), clip(2)]);
  const notYet = list([clip(1), clip(2, false)], { ready: 1 });
  const refusal = (retryAfter?: number) => ({
    code: "rate_limited" as const,
    status: 429 as const,
    retryAfter,
  });
  beforeEach(() => void jest.spyOn(Math, "random").mockReturnValue(0));
  afterEach(() => jest.restoreAllMocks());

  it("its turn comes by itself: it says so, asks again when it may, and begins", async () => {
    const r = rig([whole]);
    r.net.refusal = refusal(40);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true, error: null });
    await r.advance(39_999);
    expect(r.loads()).toBe(1);
    r.net.refusal = null;
    await r.advance(1);
    await flush();
    expect(r.loads()).toBe(2);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1");
  });

  it("behind the lock screen too, with silence playing and the prayer shown there", async () => {
    const r = rig([whole]);
    r.net.refusal = refusal(40);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    expect(r.log).toEqual(["stop", "lock Hail Mary", "silence"]);
    r.net.refusal = null;
    await r.locked(39_750);
    expect(r.loads()).toBe(1);
    await r.locked(250);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
  });

  it("while its clips are being made, it waits as long as it is told, then goes on asking", async () => {
    const r = rig([notYet, notYet, notYet, whole]);
    r.net.copy = true;
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    r.net.refusal = refusal(30);
    await r.advance(POLL_MS);
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true });
    r.net.refusal = null;
    await r.advance(29_000);
    expect(r.loads()).toBe(2);
    await r.advance(1000);
    await flush();
    expect(r.loads()).toBe(3);
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: false });
    await r.advance(POLL_MS);
    await flush();
    expect(r.engine.state.state).toBe("playing");
  });

  it("the phone's copy, when all of it is made, is prayed at once", async () => {
    const r = rig([whole]);
    r.net.refusal = refusal(40);
    r.net.copy = true;
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false, error: null });
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1");
  });

  it.each([
    ["for longer than it waits by itself", 600],
    ["without a word of how long", undefined],
  ])("refused %s, it says to wait a moment", async (_how, retryAfter) => {
    const r = rig([whole]);
    r.net.refusal = refusal(retryAfter);
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    expect(r.engine.state).toMatchObject({ state: "error", error: "busy", busy: false });
    expect(r.loads()).toBe(1);
    expect(r.native.playing).toBe(false);
  });

  it("refused again and again, it gives up within the two minutes, and says to wait", async () => {
    const r = rig([whole]);
    r.net.refusal = refusal(50);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    for (let i = 0; i < 3; i++) {
      await r.advance(50_000);
      await flush();
    }
    expect(r.loads()).toBe(3);
    expect(r.engine.state).toMatchObject({ state: "error", error: "busy", busy: false });
    expect(r.log.slice(-2)).toEqual(["stop", "lock off"]);
    expect(r.native.playing).toBe(false);
  });

  it("paused meanwhile it holds, and stopped it asks no more", async () => {
    const r = rig([whole]);
    r.net.refusal = refusal(40);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    r.engine.pause();
    await r.advance(60_000);
    expect(r.loads()).toBe(1);
    expect(r.engine.state.state).toBe("paused");
    r.engine.resume();
    await flush();
    expect(r.loads()).toBe(2);
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true });
    r.engine.stop();
    await r.advance(60_000);
    expect(r.loads()).toBe(2);
    expect(r.engine.state.state).toBe("stopped");
  });
});

// Android runs no JS timers while the app is not in front (React Native fires them on screen
// frames); only the native player's updates keep coming, and only while it plays. `locked`
// is that: time passes, no timer fires, an update arrives every 250 ms while it plays.
describe("behind the lock screen (no JS timers)", () => {
  const hailMary = () =>
    list([clip(1), { type: "pause", ms: 1100 }, clip(2), { type: "pause", ms: 1100 }, clip(3)]);

  it("a pause ends on the player's updates alone, within one update of its length", async () => {
    const r = rig([hailMary()]);
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    r.clipEnds();
    expect(r.log.at(-1)).toBe("silence");
    await r.locked(1000);
    expect(r.log.at(-1)).toBe("silence");
    await r.locked(250); // the first update after 1,100 ms
    expect(r.log.at(-1)).toBe("clip 2?v=1 @1");
    r.clipEnds();
    // Updates every tenth of a second (Android's): it ends on the 1,100 ms mark itself.
    await r.locked(1000, 100);
    expect(r.log.at(-1)).toBe("silence");
    await r.locked(100, 100);
    expect(r.log.at(-1)).toBe("clip 3?v=1 @1");
    r.clipEnds();
    expect(r.engine.state.state).toBe("finished");
    expect(r.log.at(-1)).toBe("lock off");
  });

  it("the JS timer and an update both at the moment: it moves on once", async () => {
    // Update first, then the timer that was frozen behind the lock screen (still on its way).
    const r = rig([hailMary()], { leaky: true });
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    r.clipEnds();
    await r.locked(1250);
    expect(r.engine.state.index).toBe(2);
    await r.unlock();
    expect(r.engine.state.index).toBe(2);
    expect(r.log.filter((l) => l.startsWith("clip 2"))).toHaveLength(1);
    expect(r.log.filter((l) => l === "silence")).toHaveLength(1);

    // The timer first (in front), then an update at the same moment.
    const f = rig([list([clip(1), { type: "pause", ms: 1000 }, clip(2), clip(3)])], {
      leaky: true,
    });
    await f.engine.start({ kind: "prayer", slug: "x" }, "X", 1);
    f.clipEnds();
    await f.advance(1000);
    expect(f.engine.state.index).toBe(2);
    f.cb.tick!();
    await f.advance(5000);
    f.cb.tick!();
    expect(f.engine.state.index).toBe(2);
    expect(f.log.filter((l) => l.startsWith("clip 2"))).toHaveLength(1);
    expect(f.log.some((l) => l.startsWith("clip 3"))).toBe(false);
  });

  it("paused and played from the lock screen inside a pause: the time left is kept", async () => {
    const r = rig([list([clip(1), { type: "pause", ms: 3000, reason: "intention" }, clip(2)])]);
    await r.engine.start({ kind: "novena", slug: "n", day: 1 }, "Day 1", 1);
    r.clipEnds();
    await r.locked(1000);
    r.lockPause();
    expect(r.engine.state.state).toBe("paused");
    expect(r.log).not.toContain("pause"); // the player, paused already, is left as it is
    await r.locked(60_000); // paused: no updates, nothing moves
    expect(r.native.playing).toBe(false);
    expect(r.engine.state.index).toBe(1);
    r.lockPlay();
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("silence");
    await r.locked(1750);
    expect(r.log.at(-1)).toBe("silence");
    await r.locked(250); // 2,000 ms after playing again: the 1,000 waited before counts
    expect(r.log.at(-1)).toBe("clip 2?v=1 @1");
    await r.unlock();
    expect(r.log.filter((l) => l.startsWith("clip 2"))).toHaveLength(1);
  });

  it("stopped during a pause, a late update or timer does nothing", async () => {
    const r = rig([hailMary()], { leaky: true });
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    r.clipEnds();
    await r.locked(500);
    r.engine.stop();
    expect(r.engine.state.state).toBe("stopped");
    const after = [...r.log];
    expect(after.slice(-2)).toEqual(["stop", "lock off"]);
    await r.locked(5000);
    r.cb.tick!(); // an update that was on its way
    await r.unlock(); // and the timer of the pause, frozen meanwhile
    expect(r.log).toEqual(after);
    expect(r.engine.state).toMatchObject({ state: "stopped", index: 1 });
  });

  it("a clip that stops loading is tried again there, with silence playing meanwhile", async () => {
    const r = rig([list([clip(1), clip(2)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.pos.sec = 7.5;
    r.clipFails();
    expect(r.engine.state.state).toBe("waiting");
    expect(r.log.at(-1)).toBe("silence");
    expect(r.native.playing).toBe(true);
    await r.locked(2750);
    expect(r.engine.state.state).toBe("waiting");
    await r.locked(250);
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 6.5");
    await r.unlock();
    expect(r.log.filter((l) => l.startsWith("clip 1"))).toHaveLength(2);
    r.clipEnds();
    expect(r.log.at(-1)).toBe("clip 2?v=1 @1");
  });

  it("there too it gives up after two minutes without the network, and says so", async () => {
    const r = rig([list([clip(1)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    for (let i = 0; i < 50 && r.engine.state.state !== "error"; i++) {
      r.clipFails();
      await r.locked(RETRY_MS);
    }
    expect(r.engine.state).toMatchObject({ state: "error", error: "failed" });
    // Tried every 3 s for the two minutes (40 times after the first), then stopped.
    expect(r.log.filter((l) => l.startsWith("clip 1"))).toHaveLength(41);
    expect(r.log.slice(-2)).toEqual(["stop", "lock off"]);
    expect(r.native.playing).toBe(false);
  });

  it("paused while waiting for the network, playing again retries from where it stopped", async () => {
    const r = rig([list([clip(1), clip(2)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.pos.sec = 7.5;
    r.clipFails();
    r.lockPause(); // the silence of the wait, paused from the lock screen
    expect(r.engine.state.state).toBe("paused");
    await r.locked(10_000);
    expect(r.log.at(-1)).toBe("silence");
    r.lockPlay();
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 6.5");
    // The same in front, with the app's own buttons.
    r.pos.sec = 6.5;
    r.clipFails();
    r.engine.pause();
    r.engine.resume();
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 6.5");
  });

  it("a clip that stops loading while paused is played again from the lock screen", async () => {
    const r = rig([list([clip(1), clip(2)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.pos.sec = 4.25;
    r.lockPause();
    r.clipFails();
    expect(r.engine.state.state).toBe("paused");
    // A failed clip cannot be played: silence takes its place, not playing, so the lock
    // screen's play plays something, and the player says so.
    expect(r.log.at(-1)).toBe("cue silence");
    expect(r.native.playing).toBe(false);
    r.lockPlay();
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 3.25");
    // The same with the app's own buttons.
    r.pos.sec = 9;
    r.engine.pause();
    r.clipFails();
    expect(r.log.at(-1)).toBe("cue silence");
    r.engine.resume();
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 8");
  });

  it("preparing: silence plays, the lock screen shows the prayer, and it asks again", async () => {
    const waiting = list([clip(1), clip(2, false)], { ready: 1 });
    const r = rig([waiting, waiting, list([clip(1), clip(2)])]);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    expect(r.log).toEqual(["stop", "lock Hail Mary", "silence"]);
    await r.locked(2250);
    expect(r.loads()).toBe(1);
    await r.locked(250);
    expect(r.loads()).toBe(2);
    expect(r.engine.state.state).toBe("preparing");
    await r.locked(2500);
    expect(r.loads()).toBe(3);
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1");
    // The lock screen was set once and silence started once.
    expect(r.log.filter((l) => l.startsWith("lock"))).toEqual(["lock Hail Mary"]);
    expect(r.log.filter((l) => l === "silence")).toHaveLength(1);
    await r.unlock();
    expect(r.loads()).toBe(3);
  });

  it("preparing there gives up after two minutes and clears the lock screen", async () => {
    const r = rig([list([clip(1, false)], { ready: 0 })]);
    void r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    await flush();
    await r.locked(POLL_MAX_MS + POLL_MS);
    expect(r.engine.state).toMatchObject({ state: "error", error: "unavailable" });
    expect(r.log.slice(-2)).toEqual(["stop", "lock off"]);
    expect(r.native.playing).toBe(false);
  });

  it("preparing, a call holds it (never Stopped), and when the call ends it begins", async () => {
    const notYet = list([clip(1), clip(2, false)], { ready: 1 });
    const r = rig([notYet, list([clip(1), clip(2)])], { leaky: true });
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    expect(r.log).toEqual(["stop", "lock Hail Mary", "silence"]);
    // A call (or a headset unplugged, or the lock screen's pause; or the silence refused at
    // once while another app holds the sound): the player is paused, and the update says so.
    r.lockPause();
    expect(r.engine.state.state).toBe("paused");
    // Left paused as it is: Android plays it again by itself when the call ends.
    expect(r.log).toEqual(["stop", "lock Hail Mary", "silence"]);
    await r.locked(60_000); // the call: nothing plays, nothing is asked
    await r.unlock(); // nor on a timer that was on its way
    expect(r.loads()).toBe(1);
    expect(r.engine.state.state).toBe("paused");
    // The clips were made meanwhile. The call ends: the silence plays again, and it asks.
    r.lockPlay();
    expect(r.engine.state.state).toBe("preparing");
    await flush();
    expect(r.loads()).toBe(2);
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1");
    expect(r.states).toEqual(["preparing", "paused", "preparing", "playing"]);
  });

  it("a call while praying holds it where it is, and the prayer goes on when it ends", async () => {
    const r = rig([list([clip(1), clip(2)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.lockPause(); // Android pauses the clip itself, to play it again after the call
    expect(r.engine.state.state).toBe("paused");
    await r.locked(30_000);
    r.lockPlay();
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("resume");
    // Waiting for the network (silence plays), a call: the clip is tried again after it.
    r.pos.sec = 2.5;
    r.clipFails();
    r.lockPause();
    await r.locked(30_000);
    r.lockPlay();
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1 from 1.5");
    expect(r.log).not.toContain("pause");
    expect(r.states).not.toContain("stopped");
  });

  // 1.5 polish: this test once ended in "offline" while the phone was online (the 1.4 rule), the
  // fault: the app said the phone was offline when it was not. Online it says no answer came; the
  // phone offline by then, it says offline (the next test).
  it("preparing there, an answer that never comes is asked for again, then, online, it says no answer came", async () => {
    const notYet = list([clip(1), clip(2, false)], { ready: 1 });
    const r = rig([notYet]);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    expect(r.log).toEqual(["stop", "lock Hail Mary", "silence"]);
    // The network is lost: a request that failed waits for its next try on a JS timer,
    // which Android does not fire behind the lock screen, so no answer comes.
    r.net.hang = true;
    await r.locked(POLL_MS);
    expect(r.loads()).toBe(2);
    await r.locked(ANSWER_MAX_MS - 250);
    expect(r.loads()).toBe(2);
    await r.locked(250); // 20 s without an answer: that question is given up, and asked again
    expect(r.loads()).toBe(3);
    expect(r.net.signals[1]?.aborted).toBe(true);
    expect(r.net.signals[2]?.aborted).toBe(false);
    expect(r.engine.state.state).toBe("preparing");
    // Two minutes without an answer: it says so, the silence stops, the lock screen clears.
    await r.locked(POLL_MAX_MS);
    expect(r.engine.state).toMatchObject({ state: "error", error: "noAnswer" });
    expect(r.log.slice(-2)).toEqual(["stop", "lock off"]);
    expect(r.native.playing).toBe(false);
    expect(r.net.signals[0]?.aborted).toBe(false); // answered
    expect(r.net.signals.slice(1).every((s) => s?.aborted)).toBe(true);
    // The answers that come after all (the phone unlocked) change nothing.
    const after = [...r.log];
    await r.release();
    await r.unlock();
    expect(r.log).toEqual(after);
    expect(r.engine.state).toMatchObject({ state: "error", error: "noAnswer" });
  });

  it("preparing there, no answer, and the phone offline by then: it says offline, as in 1.4", async () => {
    const notYet = list([clip(1), clip(2, false)], { ready: 1 });
    const phone: { offline?: boolean } = {};
    const r = rig([notYet], phone);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    r.net.hang = true;
    await r.locked(60_000);
    phone.offline = true;
    await r.locked(POLL_MAX_MS);
    expect(r.engine.state).toMatchObject({ state: "error", error: "offline" });
  });

  it("online with no answer, a copy downloaded in the other voice is not prayed: it would be said to be offline", async () => {
    const notYet = list([clip(1), clip(2, false)], { ready: 1 });
    const female = list([clip(21), clip(22)]);
    const local = new Set(female.items.map((i) => (i as { url: string }).url));
    const online = rig([notYet], { local, otherVoice: female });
    void online.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    online.net.hang = true;
    await online.locked(POLL_MAX_MS + ANSWER_MAX_MS);
    expect(online.engine.state).toMatchObject({
      state: "error",
      error: "noAnswer",
      otherVoice: false,
    });
    expect(online.log.filter((l) => l.startsWith("clip"))).toEqual([]);
    // Offline by then, that copy is prayed (and the player says why, in the other voice).
    const phone: { offline?: boolean; local: Set<string>; otherVoice: Playlist } = {
      local,
      otherVoice: female,
    };
    const offline = rig([notYet], phone);
    void offline.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    offline.net.hang = true;
    await offline.locked(60_000);
    phone.offline = true;
    await offline.locked(POLL_MAX_MS);
    expect(offline.engine.state).toMatchObject({ state: "playing", otherVoice: true });
    expect(offline.log).toContain("clip 21?v=1 @1");
  });

  it("preparing there, once the network is back the question asked again begins it", async () => {
    const notYet = list([clip(1), clip(2, false)], { ready: 1 });
    const r = rig([notYet, notYet, list([clip(1), clip(2)])]);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    r.net.hang = true;
    await r.locked(POLL_MS); // asked again: no answer comes
    expect(r.loads()).toBe(2);
    r.net.hang = false; // the network is back; that request still waits on its frozen timer
    await r.locked(ANSWER_MAX_MS);
    expect(r.loads()).toBe(3);
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.at(-1)).toBe("clip 1?v=1 @1");
    // The answer to the question given up comes when the phone is unlocked: nothing more.
    await r.release();
    await r.unlock();
    expect(r.log.filter((l) => l.startsWith("clip"))).toEqual(["clip 1?v=1 @1"]);
    expect(r.engine.state).toMatchObject({ state: "playing", index: 0 });
  });

  it("preparing, paused while an answer is awaited: that question is given up, then asked anew", async () => {
    const notYet = list([clip(1), clip(2, false)], { ready: 1 });
    const r = rig([notYet, notYet, list([clip(1), clip(2)])]);
    void r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    await flush();
    r.net.hang = true;
    await r.locked(POLL_MS);
    expect(r.loads()).toBe(2);
    r.lockPause();
    expect(r.engine.state.state).toBe("paused");
    expect(r.net.signals[1]?.aborted).toBe(true);
    await r.release(); // its answer comes after all: the prayer stays paused
    expect(r.engine.state.state).toBe("paused");
    r.net.hang = false;
    r.lockPlay();
    await flush();
    expect(r.loads()).toBe(3);
    expect(r.engine.state.state).toBe("playing");
    expect(r.log.filter((l) => l.startsWith("clip"))).toEqual(["clip 1?v=1 @1"]);
  });

  it("an update or timer from the prayer before does nothing to the next one", async () => {
    // Another prayer that plays at once.
    const r = rig([hailMary(), list([clip(9)], { title: "Our Father" })], { leaky: true });
    await r.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    r.clipEnds(); // a 1,100 ms pause begins
    await r.engine.start({ kind: "prayer", slug: "our-father" }, "Our Father", 1);
    expect(r.log.at(-1)).toBe("clip 9?v=1 @1");
    await r.locked(5000);
    await r.unlock();
    expect(r.engine.state).toMatchObject({
      key: "prayer|our-father||",
      state: "playing",
      index: 0,
    });
    expect(r.log.at(-1)).toBe("clip 9?v=1 @1");
    expect(r.log.some((l) => l.startsWith("clip 2"))).toBe(false);

    // Another prayer still being prepared: only its own poll, at its own moment.
    const notYet = list([clip(9), clip(10, false)], { title: "Our Father", ready: 1 });
    const p = rig([hailMary(), notYet, list([clip(9), clip(10)], { title: "Our Father" })], {
      leaky: true,
    });
    await p.engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
    p.clipEnds(); // the pause would end at 1,100 ms
    await p.locked(500);
    void p.engine.start({ kind: "prayer", slug: "our-father" }, "Our Father", 1);
    await flush(); // it polls again at 500 + 2,500 ms
    expect(p.loads()).toBe(2);
    await p.locked(1000); // past the old pause's end
    p.cb.tick!();
    expect(p.loads()).toBe(2);
    expect(p.log.some((l) => l.startsWith("clip 2"))).toBe(false);
    await p.locked(1500);
    expect(p.loads()).toBe(3);
    expect(p.log.at(-1)).toBe("clip 9?v=1 @1");
    await p.unlock();
    expect(p.loads()).toBe(3);
    expect(p.engine.state).toMatchObject({
      key: "prayer|our-father||",
      state: "playing",
      index: 0,
    });
  });

  it("headphones' play after the prayer ended keeps the player quiet", async () => {
    const r = rig([list([clip(1)])]);
    await r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    r.clipEnds();
    expect(r.engine.state.state).toBe("finished");
    r.lockPlay();
    expect(r.log.at(-1)).toBe("quit");
    expect(r.engine.state.state).toBe("finished");
  });
});

describe("signed out", () => {
  it("Pray along stops: nothing goes on praying over the landing", () => {
    const emma = {
      id: "emma",
      email: "emma.dawson@example.com",
      firstName: "Emma",
      lastName: "Dawson",
      emailVerified: true,
    };
    useAccount.setState({ user: emma });
    const stop = jest.spyOn(getPlayer(), "stop");
    useAccount.setState({ user: null });
    expect(stop).toHaveBeenCalledTimes(1);
    // Only a sign-out stops it.
    useAccount.setState({ user: emma });
    useAccount.setState({ user: { ...emma, firstName: "Em" } });
    expect(stop).toHaveBeenCalledTimes(1);
    useAccount.setState({ user: null });
    stop.mockRestore();
  });
});

describe("helpers", () => {
  it("the playlist query leaves out the speed and the slug of the Rosary", () => {
    expect(prayAlongQuery({ kind: "rosary", slug: "x", set: "joyful" }, "male")).toEqual({
      kind: "rosary",
      slug: undefined,
      day: undefined,
      set: "joyful",
      chosen: undefined,
      voice: "male",
    });
  });
  it("the engine's clock only moves forward (performance.now)", () => {
    const now = jest.spyOn(globalThis.performance, "now").mockReturnValue(1234.5);
    const wall = jest.spyOn(Date, "now").mockReturnValue(9_999_999_999);
    try {
      expect(monotonicNow()).toBe(1234.5);
    } finally {
      now.mockRestore();
      wall.mockRestore();
    }
  });

  it("an empty playlist is unavailable; clip file names are stable", () => {
    expect(playlistProblem(list([]), () => null, false)).toBe("unavailable");
    expect(clipFileName("a")).toBe(clipFileName("a"));
    expect(clipFileName("a")).not.toBe(clipFileName("b"));
    expect(clipFileName("a")).toMatch(/^[0-9a-f]{16}\.m4a$/);
  });
});
