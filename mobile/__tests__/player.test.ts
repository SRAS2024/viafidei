import {
  PrayAlongEngine,
  playlistProblem,
  POLL_MS,
  RETRY_MS,
  type AudioBackend,
  type Playlist,
  type PlaylistSource,
} from "@/audio/engine";
import { prayAlongQuery } from "@/audio";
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
      const i = timers.findIndex((x) => x.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  };
  const advance = async (ms: number) => {
    const end = t + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > end) break;
      timers.shift();
      t = next.at;
      next.fn();
      await Promise.resolve();
      await Promise.resolve();
    }
    t = end;
  };
  const log: string[] = [];
  const cb: { ended?: () => void; error?: () => void; remote?: (p: boolean) => void } = {};
  const pos = { sec: 0 };
  const backend: AudioBackend = {
    playClip: (uri, rate, from = 0) =>
      log.push(`clip ${uri.split("/").pop()} @${rate}${from ? ` from ${from}` : ""}`),
    position: () => pos.sec,
    playSilence: () => log.push("silence"),
    pause: () => log.push("pause"),
    resume: () => log.push("resume"),
    setRate: (r) => log.push(`rate ${r}`),
    stop: () => log.push("stop"),
    lockScreen: (m) => log.push(m ? `lock ${m.title}` : "lock off"),
    onEnded: (f) => (cb.ended = f),
    onError: (f) => (cb.error = f),
    onRemote: (f) => (cb.remote = f),
  };
  let n = 0;
  const source: PlaylistSource = {
    load: async () => {
      n++;
      if (opts.loadError) throw opts.loadError;
      return { playlist: playlists[Math.min(n - 1, playlists.length - 1)]!, fromCache: false };
    },
    localClip: (u) => (opts.local?.has(u) ? `file:///clips/${u.split("/").pop()}` : null),
    isOffline: () => Boolean(opts.offline),
    ...(opts.otherVoice !== undefined ? { otherVoice: async () => opts.otherVoice ?? null } : {}),
  };
  const engine = new PrayAlongEngine(backend, source, clock);
  return { engine, log, cb, advance, loads: () => n, pos };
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
    expect(r.engine.state.key).toBe("prayer|b|||");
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

  it("while preparing, a pause stops it (nothing is playing yet) and says Stopped", async () => {
    const r = rig([list([clip(1, false)], { ready: 0 })]);
    void r.engine.start({ kind: "prayer", slug: "a" }, "A", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    r.engine.pause();
    expect(r.engine.state.state).toBe("stopped");
    await r.advance(POLL_MS * 3);
    expect(r.log.some((l) => l.startsWith("clip"))).toBe(false);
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
  it("an empty playlist is unavailable; clip file names are stable", () => {
    expect(playlistProblem(list([]), () => null, false)).toBe("unavailable");
    expect(clipFileName("a")).toBe(clipFileName("a"));
    expect(clipFileName("a")).not.toBe(clipFileName("b"));
    expect(clipFileName("a")).toMatch(/^[0-9a-f]{16}\.m4a$/);
  });
});
