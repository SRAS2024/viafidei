/**
 * @vitest-environment jsdom
 *
 * The player itself, with a stand-in for the browser's audio element: a line that can
 * never be said ends the prayer at once with that reason, never after a silent wait;
 * time paused is not time waited, so resuming after a long pause goes on praying; a
 * clip that will not load ends the prayer with a message, not a silence without end,
 * and keeps its place for the next press; a change of the prayer's language goes on in
 * the new language at the part it was saying; a prayer started in another tab pauses
 * this one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Item =
  | { type: "clip"; url: string; ready: boolean; missing?: boolean; part?: number }
  | { type: "pause"; ms: number };

/** What a browser rejects a play() with when a pause or a new file cuts it short. */
const abort = () => new DOMException("The play() request was interrupted.", "AbortError");

/** The one audio element the player makes; the test says when a file ends or fails. */
class FakeAudio {
  static last: FakeAudio | null = null;
  paused = true;
  ended = false;
  preload = "";
  preservesPitch = false;
  defaultPlaybackRate = 1;
  playbackRate = 1;
  /** Every file started, in order. */
  played: string[] = [];
  /** When true, a play() stays pending, as while its file loads, until start(). */
  hold = false;
  private current = "";
  private pending: { resolve: () => void; reject: (e: unknown) => void } | null = null;
  private handlers = new Map<string, Array<() => void>>();
  constructor() {
    FakeAudio.last = this;
  }
  get src() {
    return this.current;
  }
  /** A new file cuts short a play() still starting, as in a browser. */
  set src(url: string) {
    this.cutShort();
    this.current = url;
  }
  addEventListener(type: string, fn: () => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]);
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  load() {}
  play() {
    this.paused = false;
    this.ended = false;
    this.played.push(this.src);
    if (!this.hold) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      this.pending = { resolve, reject };
    });
  }
  /**
   * A pause cuts short a play() still starting, as in a browser, and is announced with a
   * "pause" event when the element was playing (a browser queues it; here it is at once).
   */
  pause() {
    const was = this.paused;
    this.paused = true;
    this.cutShort();
    if (!was) this.fire("pause");
  }
  /** The device pauses the audio itself: a phone call, Siri, headphones taken out. */
  interrupt() {
    this.pause();
  }
  /** Has the file not loaded (a browser's MediaError), or null. */
  error: { code: number } | null = null;
  /** The pending play() has started. */
  start() {
    this.pending?.resolve();
    this.pending = null;
  }
  private cutShort() {
    this.pending?.reject(abort());
    this.pending = null;
  }
  /** The file now playing has played to its end: "pause", then "ended", as in a browser. */
  end() {
    this.ended = true;
    this.paused = true;
    this.fire("pause");
    this.fire("ended");
  }
  /** The file now playing would not load. */
  fail() {
    this.paused = true;
    this.error = { code: 4 };
    this.fire("error");
  }
  private fire(type: string) {
    for (const fn of this.handlers.get(type) ?? []) fn();
  }
}

const TARGET = { kind: "prayer" as const, slug: "memorare" };
const PRESS_SILENCE = "/audio/silence-300.m4a";
const WAIT_SILENCE = "/audio/silence-1100.m4a";
const T0 = new Date("2026-11-22T03:00:00.000Z").getTime();

/** What the playlist answers now (the test changes it as the engine would). */
let items: Item[];
/** When set, the playlist in each prayer language ("" for the page's own). */
let byLanguage: Record<string, Item[]> | null = null;
/** The prayer language of each ask for the playlist ("" for the page's own). */
let askedIn: string[] = [];
/** When true, the network is down: every ask for the playlist fails. */
let offline = false;
/** When set, an ask for the Latin playlist waits for it, as on a slow network. */
let latinArrives: Promise<void> | null = null;
let playlistAsks = 0;
let player: typeof import("@/components/pray-along/player");
let statuses: string[];

const audio = () => FakeAudio.last!;
const status = () => player.getPlayerState().status;
const clip = (url: string, ready = true): Item => ({ type: "clip", url, ready });

/** `wait`, or an AbortError as soon as `signal` is aborted. */
function untilAborted(wait: Promise<void>, signal?: AbortSignal): Promise<void> {
  if (!signal) return wait;
  return new Promise<void>((resolve, reject) => {
    const aborted = () => reject(new DOMException("The operation was aborted.", "AbortError"));
    if (signal.aborted) aborted();
    signal.addEventListener("abort", aborted, { once: true });
    void wait.then(resolve, reject);
  });
}

/** Lets the player's awaited fetches settle. */
async function settle() {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
}

/** Moves the clock on, as if `ms` went by. */
function later(ms: number) {
  vi.setSystemTime(Date.now() + ms);
}

/** Presses the megaphone and lets the press's short silence end. */
async function press() {
  await player.startPrayAlong(TARGET, { chosen: "la", title: "Memorare" });
  if (status() === "loading" && audio().src === PRESS_SILENCE) audio().end();
  await settle();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  vi.resetModules();
  FakeAudio.last = null;
  playlistAsks = 0;
  byLanguage = null;
  askedIn = [];
  offline = false;
  latinArrives = null;
  vi.stubGlobal("Audio", FakeAudio);
  // No other tabs, unless a test makes them (Node has a real BroadcastChannel).
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: { signal?: AbortSignal }) => {
      if (String(input).startsWith("/api/pray-along?")) {
        playlistAsks += 1;
        const chosen = new URLSearchParams(String(input).split("?")[1]).get("chosen") ?? "";
        askedIn.push(chosen);
        if (offline) throw new TypeError("Failed to fetch");
        // As a browser's fetch does, a request given up on (aborted) rejects.
        if (chosen === "la" && latinArrives) await untilAborted(latinArrives, init?.signal);
        const list = byLanguage ? (byLanguage[chosen] ?? byLanguage[""]!) : items;
        // A copy, as a fresh response would be: the player may mark its items.
        const body = { title: "Memorare", items: list.map((i) => ({ ...i })) };
        return { ok: true, status: 200, json: async () => body };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }),
  );
  player = await import("@/components/pray-along/player");
  statuses = [];
  player.subscribePlayer((s) => statuses.push(s.status));
});

afterEach(() => {
  player.stopPrayAlong();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the pray-along player", () => {
  it("plays none of a prayer with a line that can never be said, and says why at once", async () => {
    items = [
      clip("/c/ave"),
      { type: "pause", ms: 700 },
      { ...clip("/c/amen", false), missing: true },
    ];
    await player.startPrayAlong(TARGET, { chosen: "la", title: "Memorare" });
    // "Preparing the audio…", then the reason, with no wait in between.
    expect(statuses).toEqual(["loading", "missing"]);
    expect(player.getPlayerState()).toEqual({ status: "missing", targetId: "prayer:memorare::" });
    // Only the press's own short silence ever started, and it was stopped.
    expect(audio().played).toEqual([PRESS_SILENCE]);
    expect(audio().paused).toBe(true);
    audio().end();
    await settle();
    expect(audio().played).toEqual([PRESS_SILENCE]);
    expect(playlistAsks).toBe(1);
  });

  it("ends the prayer with the reason when a line it is waiting for can now never be said", async () => {
    items = [clip("/c/ave"), clip("/c/amen", false)];
    await press();
    expect(status()).toBe("playing");
    expect(audio().src).toBe("/c/ave");
    audio().end();
    // The Amen is being made: silence while it is waited for.
    expect(status()).toBe("waiting");
    expect(audio().src).toBe(WAIT_SILENCE);
    // The engine gives up on it in both voices; the next ask learns so.
    items = [clip("/c/ave"), { ...clip("/c/amen", false), missing: true }];
    later(3_000);
    audio().end();
    await settle();
    expect(status()).toBe("missing");
    expect(audio().played).not.toContain("/c/amen");
    expect(audio().src).toBe("");
  });

  it("does not count time paused as time waited: resuming after a long pause prays on", async () => {
    items = [clip("/c/ave"), clip("/c/amen", false)];
    await press();
    audio().end();
    expect(status()).toBe("waiting");
    later(10_000);
    player.pausePrayAlong();
    expect(status()).toBe("paused");
    // The reader's own pause is said once, though the element announces it too.
    expect(statuses.filter((s) => s === "paused")).toHaveLength(1);
    // Five minutes away, far past the two-minute wait for a clip.
    later(5 * 60_000);
    player.resumePrayAlong();
    expect(status()).toBe("waiting");
    later(3_000);
    audio().end();
    await settle();
    // About 13 s waited, not five minutes: still waiting, and asking again.
    expect(status()).toBe("waiting");
    expect(playlistAsks).toBe(2);
    // The Amen is made: it plays, and the prayer is prayed to its end.
    items = [clip("/c/ave"), clip("/c/amen")];
    later(3_000);
    audio().end();
    await settle();
    audio().end();
    expect(audio().src).toBe("/c/amen");
    expect(status()).toBe("playing");
    audio().end();
    expect(status()).toBe("finished");
  });

  it("takes Pause pressed while a file is still starting as a pause, not as an error", async () => {
    items = [clip("/c/ave"), clip("/c/amen", false)];
    await press();
    // The wait's silence is still loading when the reader presses Pause: the browser
    // cuts its play() short with an AbortError.
    audio().hold = true;
    audio().end();
    expect(status()).toBe("waiting");
    player.pausePrayAlong();
    await settle();
    expect(status()).toBe("paused");
    // Resumed, and paused again before the silence had started: still only paused.
    player.resumePrayAlong();
    expect(status()).toBe("waiting");
    player.pausePrayAlong();
    await settle();
    expect(status()).toBe("paused");
    // Resumed for good, it goes on waiting and prays the Amen once it is made.
    audio().hold = false;
    player.resumePrayAlong();
    await settle();
    expect(status()).toBe("waiting");
    items = [clip("/c/ave"), clip("/c/amen")];
    later(3_000);
    audio().end();
    await settle();
    audio().end();
    expect(audio().src).toBe("/c/amen");
    audio().end();
    expect(status()).toBe("finished");
  });

  it("takes a pause the device makes itself (a phone call) as a pause the reader can resume", async () => {
    items = [clip("/c/ave"), clip("/c/amen")];
    await press();
    expect(status()).toBe("playing");
    audio().interrupt();
    // Taken for the device's once the player has looked again (a file's own end also
    // fires "pause", just before "ended").
    expect(status()).toBe("playing");
    await new Promise((r) => setTimeout(r, 350));
    // Said, and the button now offers to resume (the lock screen's Play works too).
    expect(status()).toBe("paused");
    player.resumePrayAlong();
    expect(status()).toBe("playing");
    expect(audio().paused).toBe(false);
    audio().end();
    expect(audio().src).toBe("/c/amen");
    // A file's own end (its "pause" event comes first) is never taken for a pause.
    await new Promise((r) => setTimeout(r, 350));
    expect(status()).toBe("playing");
    audio().end();
    expect(statuses).not.toContain("error");
    expect(status()).toBe("finished");
    expect(statuses.filter((s) => s === "paused")).toHaveLength(1);
  });

  it("goes on when the press's own short silence would not load before the playlist came", async () => {
    items = [clip("/c/ave")];
    const started = player.startPrayAlong(TARGET, { chosen: "la", title: "Memorare" });
    // The silence fails while the playlist is still on its way (no session yet).
    audio().fail();
    await started;
    await settle();
    expect(audio().src).toBe("/c/ave");
    expect(status()).toBe("playing");
    audio().end();
    expect(status()).toBe("finished");
  });

  it("still ends the prayer when the browser refuses to play, as it did", async () => {
    items = [clip("/c/ave")];
    await player.startPrayAlong(TARGET, { chosen: "la", title: "Memorare" });
    audio().play = () => Promise.reject(new DOMException("Not allowed.", "NotAllowedError"));
    audio().end();
    await settle();
    expect(status()).toBe("error");
  });

  it("still ends a wait of more than two minutes, not paused, as not ready yet", async () => {
    items = [clip("/c/ave"), clip("/c/amen", false)];
    await press();
    audio().end();
    expect(status()).toBe("waiting");
    later(60_000);
    player.pausePrayAlong();
    later(30_000);
    player.resumePrayAlong();
    // 60 s waited before the pause and 61 s after it: past the two minutes.
    later(61_000);
    audio().end();
    await settle();
    expect(status()).toBe("unavailable");
  });

  it("ends the prayer with a message when a clip will not load, instead of a silence without end", async () => {
    items = [clip("/c/ave")];
    await press();
    expect(audio().src).toBe("/c/ave");
    for (let attempt = 1; attempt < 3; attempt++) {
      audio().fail();
      // Taken for not made yet: waited for, asked for again, and tried again.
      expect(status()).toBe("waiting");
      expect(audio().src).toBe(WAIT_SILENCE);
      later(3_000);
      audio().end();
      await settle();
      audio().end();
      expect(audio().src).toBe("/c/ave");
    }
    audio().fail();
    expect(status()).toBe("error");
    expect(audio().played.filter((u) => u === "/c/ave")).toHaveLength(3);
  });
});

const ID = "prayer:memorare::";
const PAUSE_700 = "/audio/silence-700.m4a";
const part = (url: string, n: number, ready = true): Item => ({
  type: "clip",
  url,
  ready,
  part: n,
});
const gap: Item = { type: "pause", ms: 700 };

/** The Memorare in the page's English and in Latin: the Sign of the Cross, the prayer, the Sign. */
function englishAndLatin() {
  byLanguage = {
    "": [
      part("/en/sign", 0),
      gap,
      part("/en/memorare-1", 1),
      part("/en/memorare-2", 1),
      gap,
      part("/en/sign", 2),
    ],
    la: [part("/la/signum", 0), gap, part("/la/memorare", 1), gap, part("/la/signum", 2)],
  };
}

/** Presses the megaphone in the page's own language and lets the press's silence end. */
async function pressInEnglish() {
  await player.startPrayAlong(TARGET, { chosen: null, title: "Memorare" });
  if (status() === "loading" && audio().src === PRESS_SILENCE) audio().end();
  await settle();
}

describe("the pray-along player and the page's language", () => {
  it("goes on in the language chosen mid-prayer, at the start of the part it was saying", async () => {
    englishAndLatin();
    await pressInEnglish();
    expect(audio().src).toBe("/en/sign");
    audio().end();
    expect(audio().src).toBe(PAUSE_700);
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/memorare-2");
    player.followPrayAlongLanguage(ID, "la");
    // The old words go on while the new playlist is asked for.
    expect(audio().src).toBe("/en/memorare-2");
    await settle();
    expect(askedIn).toEqual(["", "la"]);
    // The Memorare starts again, in Latin; the opening Sign of the Cross is not repeated.
    expect(audio().src).toBe("/la/memorare");
    expect(status()).toBe("playing");
    expect(audio().played).not.toContain("/la/signum");
    audio().end();
    audio().end();
    expect(audio().src).toBe("/la/signum");
    audio().end();
    expect(status()).toBe("finished");
    expect(statuses).not.toContain("error");
  });

  it("changes nothing when the prayer has no words of its own in the language chosen", async () => {
    byLanguage = { "": [part("/en/sign", 0), part("/en/memorare-1", 1), part("/en/sign", 2)] };
    await pressInEnglish();
    audio().end();
    expect(audio().src).toBe("/en/memorare-1");
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    expect(askedIn).toEqual(["", "la"]);
    // Not cut short or said again.
    expect(audio().src).toBe("/en/memorare-1");
    expect(audio().played.filter((u) => u === "/en/memorare-1")).toHaveLength(1);
    audio().end();
    audio().end();
    expect(status()).toBe("finished");
  });

  it("stays paused when the language changes while paused, and Resume says the part in it", async () => {
    englishAndLatin();
    await pressInEnglish();
    audio().end();
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/memorare-2");
    player.pausePrayAlong();
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    expect(status()).toBe("paused");
    expect(audio().paused).toBe(true);
    player.resumePrayAlong();
    expect(audio().src).toBe("/la/memorare");
    expect(status()).toBe("playing");
  });

  it("asks again in the new language when it changes while the playlist is on its way", async () => {
    englishAndLatin();
    const started = player.startPrayAlong(TARGET, { chosen: null, title: "Memorare" });
    player.followPrayAlongLanguage(ID, "la");
    await started;
    audio().end();
    await settle();
    expect(askedIn).toEqual(["", "la"]);
    expect(audio().src).toBe("/la/signum");
    expect(audio().played).not.toContain("/en/sign");
  });

  it("starts from the beginning when the two languages' parts do not line up", async () => {
    byLanguage = {
      "": [part("/en/sign", 0), part("/en/a", 1), part("/en/b", 2), part("/en/sign", 3)],
      la: [part("/la/signum", 0), part("/la/ab", 1), part("/la/signum", 2)],
    };
    await pressInEnglish();
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/b");
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    expect(audio().src).toBe("/la/signum");
    expect(audio().played.filter((u) => u === "/la/signum")).toHaveLength(1);
  });

  it("asks for no playlist in the old language while the new one is on its way", async () => {
    byLanguage = {
      "": [part("/en/sign", 0), part("/en/memorare", 1, false), part("/en/sign", 2)],
      la: [part("/la/signum", 0), part("/la/memorare", 1), part("/la/signum", 2)],
    };
    await pressInEnglish();
    audio().end();
    expect(status()).toBe("waiting");
    let arrive!: () => void;
    latinArrives = new Promise<void>((resolve) => (arrive = resolve));
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    // The wait goes on, asking for nothing meanwhile.
    later(3_000);
    audio().end();
    await settle();
    expect(askedIn).toEqual(["", "la"]);
    arrive();
    await settle();
    expect(audio().src).toBe("/la/memorare");
    expect(status()).toBe("playing");
    audio().end();
    audio().end();
    expect(status()).toBe("finished");
  });

  // A change of language into a playlist with a line that can never be said ended the
  // prayer as "missing" and lost its place, counting lines already said; a change of the
  // chips had never stopped the audio before.
  it("goes on in the old words when the new language cannot be said from where it is", async () => {
    englishAndLatin();
    byLanguage!.la = [
      part("/la/signum", 0),
      gap,
      part("/la/memorare", 1),
      gap,
      { type: "clip", url: "/la/signum", ready: false, missing: true, part: 2 },
    ];
    await pressInEnglish();
    audio().end();
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/memorare-2");
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    expect(status()).toBe("playing");
    expect(audio().src).toBe("/en/memorare-2");
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/sign");
    audio().end();
    expect(status()).toBe("finished");
    expect(statuses).not.toContain("missing");
    // A later change back asks for nothing: the prayer was still in the page's language.
    player.followPrayAlongLanguage(ID, null);
    expect(askedIn).toEqual(["", "la"]);
  });

  it("does not count a line already said against the new language", async () => {
    englishAndLatin();
    byLanguage!.la = [
      { type: "clip", url: "/la/signum", ready: false, missing: true, part: 0 },
      gap,
      part("/la/memorare", 1),
      gap,
      part("/la/amen", 2),
    ];
    await pressInEnglish();
    audio().end();
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/memorare-2");
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    expect(audio().src).toBe("/la/memorare");
    audio().end();
    audio().end();
    expect(audio().src).toBe("/la/amen");
    audio().end();
    expect(status()).toBe("finished");
  });

  // A request that never answered, with a clip still to be made, was a silence without
  // end: a wait asks for nothing while a change of language is on its way.
  it("gives up on a playlist that never answers, and keeps the place", async () => {
    englishAndLatin();
    await pressInEnglish();
    audio().end();
    audio().end();
    audio().end();
    expect(audio().src).toBe("/en/memorare-2");
    latinArrives = new Promise<void>(() => undefined);
    const timers = vi.spyOn(globalThis, "setTimeout");
    player.followPrayAlongLanguage(ID, "la");
    await settle();
    expect(status()).toBe("playing");
    const giveUp = timers.mock.calls.find(([, ms]) => ms === player.PLAYLIST_TIMEOUT_MS);
    expect(giveUp).toBeDefined();
    timers.mockRestore();
    (giveUp![0] as () => void)();
    await settle();
    expect(player.getPlayerState()).toEqual({ status: "error", targetId: ID, resumable: true });
    // The Latin comes now: the press goes on in it, at the part it had reached.
    latinArrives = null;
    await player.startPrayAlong(TARGET, { chosen: "la", title: "Memorare" });
    if (audio().src === PRESS_SILENCE) audio().end();
    await settle();
    expect(audio().src).toBe("/la/memorare");
  });

  it("leaves a prayer of another button alone", async () => {
    englishAndLatin();
    await pressInEnglish();
    player.followPrayAlongLanguage("prayer:hail-mary::", "la");
    await settle();
    expect(askedIn).toEqual([""]);
    expect(audio().src).toBe("/en/sign");
  });
});

describe("the pray-along player after a failure", () => {
  /** Fails the clip now playing three times, as a file that will not load. */
  async function failThreeTimes() {
    const url = audio().src;
    for (let attempt = 1; attempt < 3; attempt++) {
      audio().fail();
      later(3_000);
      audio().end();
      await settle();
      audio().end();
      expect(audio().src).toBe(url);
    }
    audio().fail();
  }

  it("keeps the place of a clip that will not load: the next press goes on from it", async () => {
    items = [clip("/c/one"), clip("/c/two"), clip("/c/three")];
    await press();
    audio().end();
    expect(audio().src).toBe("/c/two");
    await failThreeTimes();
    expect(player.getPlayerState()).toEqual({ status: "error", targetId: ID, resumable: true });
    await press();
    // From the line that failed, not from the beginning.
    expect(audio().src).toBe("/c/two");
    expect(audio().played.filter((u) => u === "/c/one")).toHaveLength(1);
    expect(player.getPlayerState()).toEqual({ status: "playing", targetId: ID });
    audio().end();
    audio().end();
    expect(status()).toBe("finished");
  });

  it("says the network, not 'not ready', when two minutes of asks got no answer, and keeps the place", async () => {
    items = [clip("/c/ave"), clip("/c/amen", false)];
    await press();
    audio().end();
    expect(status()).toBe("waiting");
    offline = true;
    later(3_000);
    audio().end();
    await settle();
    expect(status()).toBe("waiting");
    later(120_000);
    audio().end();
    await settle();
    expect(player.getPlayerState()).toEqual({ status: "error", targetId: ID, resumable: true });
    // Back online, and the Amen made: the press goes on with the Amen.
    offline = false;
    items = [clip("/c/ave"), clip("/c/amen")];
    await press();
    expect(audio().src).toBe("/c/amen");
    expect(audio().played.filter((u) => u === "/c/ave")).toHaveLength(1);
  });

  it("keeps the place of a wait that ran out, as not ready yet", async () => {
    items = [clip("/c/ave"), clip("/c/amen", false)];
    await press();
    audio().end();
    later(121_000);
    audio().end();
    await settle();
    expect(player.getPlayerState()).toEqual({
      status: "unavailable",
      targetId: ID,
      resumable: true,
    });
  });

  it("keeps the place when the press that was to go on from it fails too", async () => {
    items = [clip("/c/one"), clip("/c/two")];
    await press();
    audio().end();
    await failThreeTimes();
    offline = true;
    await press();
    expect(player.getPlayerState()).toEqual({ status: "error", targetId: ID, resumable: true });
    offline = false;
    await press();
    expect(audio().src).toBe("/c/two");
  });

  it("forgets the place when the prayer's button leaves the page", async () => {
    const leave = player.registerPrayAlongButton(ID);
    items = [clip("/c/one"), clip("/c/two")];
    await press();
    audio().end();
    await failThreeTimes();
    expect(player.getPlayerState().resumable).toBe(true);
    leave();
    await new Promise((r) => setTimeout(r, 450));
    expect(player.getPlayerState()).toEqual({ status: "error", targetId: ID });
    await press();
    expect(audio().src).toBe("/c/one");
  });

  it("keeps no place for a prayer that had not begun: its megaphone simply starts it", async () => {
    items = [clip("/c/amen", false)];
    await press();
    expect(status()).toBe("loading");
    later(121_000);
    audio().end();
    await settle();
    expect(player.getPlayerState()).toEqual({ status: "unavailable", targetId: ID });
  });

  it("does not keep a place for a prayer that was stopped or cannot be prayed", async () => {
    items = [clip("/c/one"), clip("/c/two")];
    await press();
    player.stopPrayAlong();
    expect(player.getPlayerState()).toEqual({ status: "stopped", targetId: ID });
    await press();
    expect(audio().src).toBe("/c/one");
  });
});

describe("one prayer at a time", () => {
  class FakeChannel {
    static all: FakeChannel[] = [];
    onmessage: ((event: MessageEvent) => void) | null = null;
    posted: unknown[] = [];
    constructor(readonly name: string) {
      FakeChannel.all.push(this);
    }
    postMessage(data: unknown) {
      this.posted.push(data);
    }
    closed = false;
    close() {
      this.closed = true;
    }
  }

  beforeEach(() => {
    FakeChannel.all = [];
    vi.stubGlobal("BroadcastChannel", FakeChannel);
  });

  it("stops the first prayer on the page when another is started", async () => {
    items = [clip("/c/ave"), clip("/c/amen")];
    await press();
    expect(audio().src).toBe("/c/ave");
    const other = { kind: "prayer" as const, slug: "hail-mary" };
    const started = player.startPrayAlong(other, { chosen: null, title: "Hail Mary" });
    expect(statuses.slice(-2)).toEqual(["stopped", "loading"]);
    await started;
    audio().end();
    await settle();
    expect(player.getPlayerState().targetId).toBe("prayer:hail-mary::");
    expect(audio().played.filter((u) => u === "/c/ave")).toHaveLength(2);
  });

  it("pauses when a prayer starts in another tab of the site, and says so to the others", async () => {
    items = [clip("/c/ave"), clip("/c/amen")];
    await press();
    const channel = FakeChannel.all[0]!;
    expect(channel.name).toBe("vf-pray-along");
    expect(channel.posted).toEqual([{ type: "praying", tab: expect.any(String) }]);
    const tab = (channel.posted[0] as { tab: string }).tab;
    // Its own word is not taken for another tab's.
    channel.onmessage!({ data: { type: "praying", tab } } as MessageEvent);
    expect(status()).toBe("playing");
    channel.onmessage!({ data: { type: "praying", tab: "another-tab" } } as MessageEvent);
    expect(status()).toBe("paused");
    expect(audio().paused).toBe(true);
    // Resumed here, it tells the other tabs in turn.
    player.resumePrayAlong();
    expect(status()).toBe("playing");
    expect(channel.posted).toHaveLength(2);
  });

  // An open channel keeps Firefox (and older Chrome) from keeping the page for Back.
  it("closes the channel as the page is left, and opens it again to pray", async () => {
    items = [clip("/c/ave"), clip("/c/amen")];
    await press();
    const first = FakeChannel.all[0]!;
    window.dispatchEvent(new Event("pagehide"));
    expect(first.closed).toBe(true);
    player.stopPrayAlong();
    await press();
    expect(FakeChannel.all).toHaveLength(2);
    expect(FakeChannel.all[1]!.closed).toBe(false);
    expect(FakeChannel.all[1]!.posted).toEqual([{ type: "praying", tab: expect.any(String) }]);
  });
});
