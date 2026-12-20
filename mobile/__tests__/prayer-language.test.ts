/**
 * 1.5: Pray along in the reader's prayer language (the Latin and Greek chips), and a change of it
 * while a prayer is prayed (PrayAlongEngine.follow): the prayer goes on in the words it is saying
 * until the new ones are ready, never in silence, then in them from the start of the part it has
 * reached; it stays one prayer (never preparing, finished or idle on the way), and the reader is
 * told what they need to know, once.
 */
import {
  CHOSEN_LANGUAGES,
  getPlayer,
  POLL_MAX_MS,
  POLL_MS,
  PrayAlongEngine,
  prayAlongQuery,
  prayerChosen,
  targetKey,
  withChosen,
  type AudioBackend,
  type Playlist,
  type PlaylistItem,
  type PlaylistSource,
  type PlayerState,
  type PrayAlongTarget,
} from "@/audio";
import { targetFromKey } from "@/audio/nowPraying";
import { followFrom, missingFrom, PART_PAUSE_MS, readyFrom, scriptSignature } from "@/audio/parts";
import { useSettings } from "@/store/settings";

const flush = () => new Promise((r) => setImmediate(r));

/** A line of a prayer in a language, in a part of it (none: a website that names no parts). */
const line = (lang: string, name: string, part?: number, ready = true): PlaylistItem => ({
  type: "clip",
  url: `https://etviafidei.com/api/pray-along/clip/${lang}-${name}?v=1`,
  ready,
  ...(part === undefined ? {} : { part }),
});
const pause = (ms: number): PlaylistItem => ({ type: "pause", ms });
const PRAYER = 1100;
const STANZA = 700;

/**
 * The Our Father as the website writes it: the Sign of the Cross, the prayer, the Sign of the
 * Cross. In English the prayer has two stanzas, in Latin three (another shape).
 */
const english = (ready = true, parts = true): PlaylistItem[] => {
  const p = (n: number) => (parts ? n : undefined);
  return [
    line("en", "sign", p(0), ready),
    pause(PRAYER),
    line("en", "1a", p(1), ready),
    pause(STANZA),
    line("en", "1b", p(1), ready),
    pause(PRAYER),
    line("en", "sign", p(2), ready),
  ];
};
const latin = (ready = true, parts = true): PlaylistItem[] => {
  const p = (n: number) => (parts ? n : undefined);
  return [
    line("la", "sign", p(0), ready),
    pause(PRAYER),
    line("la", "1a", p(1), ready),
    pause(STANZA),
    line("la", "1b", p(1), ready),
    pause(STANZA),
    line("la", "1c", p(1), ready),
    pause(PRAYER),
    line("la", "sign", p(2), ready),
  ];
};
const greek = (ready = true): PlaylistItem[] =>
  latin(ready).map((i) =>
    i.type === "clip" ? { ...i, url: i.url.replace("/clip/la-", "/clip/el-") } : i,
  );

const list = (items: PlaylistItem[], lang: string): Playlist => ({
  title: "Our Father",
  album: null,
  lang,
  voice: "female",
  rate: 1,
  total: items.length,
  ready: items.length,
  missing: 0,
  items,
});

const OUR_FATHER: PrayAlongTarget = { kind: "prayer", slug: "our-father" };

type Lang = "own" | "la" | "el";
type Failure = { code: string; status?: number; retryAfter?: number };

/**
 * The engine with a player that logs what it plays and a website whose answers are by language:
 * each language's answers in turn (the last one again after that), or why there is none.
 */
function rig(opts: {
  answers: Partial<Record<Lang, (Playlist | Failure)[]>>;
  offline?: boolean;
  local?: Set<string>;
  /** The phone's copies (src/audio/index.ts): in the other voice, and in the chosen one. */
  otherVoice?: Partial<Record<Lang, Playlist>>;
  saved?: Partial<Record<Lang, Playlist>>;
}) {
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
      t = Math.max(t, next.at);
      next.fn();
      await flush();
    }
    t = end;
    await flush();
  };
  const log: string[] = [];
  const cb: { ended?: () => void; error?: () => void; remote?: (p: boolean) => void } = {};
  let tick: () => void = () => undefined;
  const native = { playing: false };
  const backend: AudioBackend = {
    playClip: (uri) => {
      native.playing = true;
      log.push(uri.split("/").pop()!.split("?")[0]!);
    },
    position: () => 0,
    playSilence: () => {
      native.playing = true;
      log.push("silence");
    },
    cueSilence: () => {
      native.playing = false;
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
    setRate: () => undefined,
    stop: () => {
      native.playing = false;
      log.push("stop");
    },
    quit: () => undefined,
    lockScreen: (m) => log.push(m ? `lock ${m.title}` : "lock off"),
    onEnded: (f) => (cb.ended = f),
    onError: (f) => (cb.error = f),
    onRemote: (f) => (cb.remote = f),
    onTick: (f) => (tick = f),
  };
  const asked: Lang[] = [];
  const turns: Partial<Record<Lang, number>> = {};
  const langOf = (target: PrayAlongTarget): Lang => (target.chosen as Lang | undefined) ?? "own";
  const source: PlaylistSource = {
    load: async (target) => {
      const lang = langOf(target);
      asked.push(lang);
      const all = opts.answers[lang] ?? [];
      const n = (turns[lang] = (turns[lang] ?? 0) + 1);
      const a = all[Math.min(n, all.length) - 1];
      if (!a) throw { code: "not_found", status: 404 };
      if ("code" in a) throw a;
      return { playlist: a, ...(opts.offline ? { why: { code: "offline" } } : {}) };
    },
    localClip: (u) => (opts.local?.has(u) ? `file:///${u.split("/").pop()}` : null),
    isOffline: () => Boolean(opts.offline),
    otherVoice: async (target) => opts.otherVoice?.[langOf(target)] ?? null,
    saved: async (target) => opts.saved?.[langOf(target)] ?? null,
  };
  const engine = new PrayAlongEngine(backend, source, clock);
  const states: PlayerState[] = [];
  /** Each note told, once per telling (a note told again is said again: never twice). */
  const notes: string[] = [];
  let told = 0;
  engine.subscribe((s) => {
    if (states.at(-1) !== s.state) states.push(s.state);
    if (!s.note || s.note.n === told) return;
    told = s.note.n;
    notes.push(`${s.note.kind} ${s.note.language} ${s.note.current}`);
  });
  return {
    engine,
    log,
    asked,
    states,
    notes,
    native,
    advance,
    /** The line being said plays to its end. */
    lineEnds: async () => {
      native.playing = false;
      cb.ended!();
      await flush();
    },
    lineFails: async () => {
      native.playing = false;
      cb.error!();
      await flush();
    },
    lockPause: async () => {
      native.playing = false;
      cb.remote!(false);
      await flush();
    },
    lockPlay: async () => {
      native.playing = true;
      cb.remote!(true);
      await flush();
    },
    /** Behind the lock screen on Android: no JS timer, only the player's updates. */
    locked: async (ms: number, every = 250) => {
      const end = t + ms;
      while (t < end) {
        t = Math.min(end, t + every);
        if (native.playing) tick();
        await flush();
      }
    },
    follow: async (chosen: string | null) => {
      engine.follow(chosen);
      await flush();
    },
    /** What was said aloud, the silences left out. */
    said: () => log.filter((l) => /^(en|la|el)-/.test(l)),
  };
}

const ownThenLatin = (laAnswers: (Playlist | Failure)[] = [list(latin(), "la")]) =>
  rig({ answers: { own: [list(english(), "en")], la: laAnswers } });

describe("the prayer is asked for in the reader's prayer language", () => {
  it("Latin and Greek are sent as chosen; any other choice is the reader's own language", () => {
    expect(CHOSEN_LANGUAGES).toEqual(["la", "el"]);
    expect(prayerChosen("la")).toBe("la");
    expect(prayerChosen("el")).toBe("el");
    for (const other of ["en", "es", "pl", "zz", "", null, undefined]) {
      expect(prayerChosen(other)).toBeUndefined();
    }
    expect(withChosen(OUR_FATHER, "la")).toEqual({ ...OUR_FATHER, chosen: "la" });
    expect(withChosen({ ...OUR_FATHER, chosen: "el" }, undefined)).toEqual(OUR_FATHER);
    expect("chosen" in withChosen({ ...OUR_FATHER, chosen: "el" }, undefined)).toBe(false);
  });

  it("the playlist's query carries it, and the prayer's key never does", () => {
    expect(prayAlongQuery({ ...OUR_FATHER, chosen: "la" }, "female")).toMatchObject({
      kind: "prayer",
      slug: "our-father",
      chosen: "la",
      voice: "female",
    });
    expect(targetKey({ ...OUR_FATHER, chosen: "la" })).toBe(targetKey(OUR_FATHER));
    expect(targetKey({ kind: "novena", slug: "n", day: 3, chosen: "el" })).toBe("novena|n|3|");
    // A key kept from 1.4 ended with the language: the prayer is read back without it.
    expect(targetFromKey("prayer|our-father|||la")).toEqual(OUR_FATHER);
    expect(targetFromKey("guide|how-to-pray-the-rosary||joyful")).toEqual({
      kind: "guide",
      slug: "how-to-pray-the-rosary",
      set: "joyful",
    });
  });

  it("it begins in it, and says nothing more than it always did", async () => {
    const r = ownThenLatin();
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.asked).toEqual(["la"]);
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.engine.state).toMatchObject({ chosen: "la", note: null, key: "prayer|our-father||" });
  });

  it("the reader's prayer language changed anywhere is followed by the player (src/audio/index.ts)", () => {
    const follow = jest.spyOn(getPlayer(), "follow");
    try {
      useSettings.getState().setPrayerLanguage("la");
      expect(follow).toHaveBeenLastCalledWith("la");
      useSettings.getState().setPrayerLanguage("el");
      expect(follow).toHaveBeenLastCalledWith("el");
      // Spanish is the reader's own words to Pray along: none is asked for.
      useSettings.getState().setPrayerLanguage("es");
      expect(follow).toHaveBeenLastCalledWith(null);
      useSettings.getState().setPrayerLanguage(null);
      expect(follow).toHaveBeenCalledTimes(4);
      // Something else in the settings changes nothing.
      useSettings.getState().setVoice("male");
      expect(follow).toHaveBeenCalledTimes(4);
    } finally {
      follow.mockRestore();
      useSettings.getState().setVoice("female");
    }
  });
});

describe("a change of language while a prayer is prayed", () => {
  it("the line being said ends, its pause is kept, and the next part is said in Latin", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    expect(r.said()).toEqual(["en-sign"]);
    await r.follow("la");
    expect(r.asked).toEqual(["own", "la"]);
    // Nothing is cut: the Sign of the Cross goes on in English to its end.
    expect(r.said()).toEqual(["en-sign"]);
    await r.lineEnds();
    expect(r.log.at(-1)).toBe("silence");
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", count: 9, index: 2 });
    // It was ready at once: the chip and the voice say it, nothing more.
    expect(r.notes).toEqual([]);
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said().at(-1)).toBe("la-1b");
  });

  it("in the middle of a part, the part is said again from its start in Latin", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    await r.follow("la");
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said()).toEqual(["en-sign", "en-1a", "la-1a"]);
  });

  it("asked between two lines (in a pause), the pause ends first", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(500);
    await r.follow("la");
    expect(r.log.at(-1)).toBe("silence");
    await r.advance(PRAYER - 501);
    expect(r.said()).toEqual(["en-sign"]);
    await r.advance(1);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
  });

  it("paused, it stays paused; Resume says the part in Latin, and the lock screen's play too", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    r.engine.pause();
    await r.follow("la");
    expect(r.engine.state).toMatchObject({ state: "paused", chosen: "la", index: 2, count: 9 });
    // The old words are not left in the player for the lock screen's play.
    expect(r.log.at(-1)).toBe("cue silence");
    await r.lockPlay();
    expect(r.engine.state.state).toBe("playing");
    expect(r.said()).toEqual(["en-sign", "en-1a", "la-1a"]);
  });

  it("paused in a pause, Resume keeps a whole pause before the Latin", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(300);
    r.engine.pause();
    await r.follow("la");
    r.engine.resume();
    await r.advance(PRAYER - 1);
    expect(r.said()).toEqual(["en-sign"]);
    await r.advance(1);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
  });

  it("the lock screen's pause while Latin waits for the line's end: Resume says it in Latin", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.lockPause();
    // The Sign of the Cross it was saying, from its start, in Latin.
    expect(r.engine.state).toMatchObject({ state: "paused", chosen: "la", index: 0, count: 9 });
    expect(r.log.at(-1)).toBe("cue silence");
    await r.lockPlay();
    expect(r.said()).toEqual(["en-sign", "la-sign"]);
  });

  it("a line that stops loading meanwhile is said in Latin at once", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.lineFails();
    expect(r.engine.state.state).toBe("playing");
    // The Sign of the Cross that could not be said in English is said in Latin.
    expect(r.said()).toEqual(["en-sign", "la-sign"]);
  });

  it("while preparing, it is asked for in Latin at once, its two minutes going on", async () => {
    const r = rig({
      answers: { own: [list(english(false), "en")], la: [list(latin(false), "la")] },
    });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(100_000);
    const before = r.asked.length;
    await r.follow("la");
    expect(r.asked.slice(before)).toEqual(["la"]);
    expect(r.engine.state).toMatchObject({ state: "preparing", chosen: "la" });
    // Not two more minutes: the first two end it. The reader's own language is asked for once in
    // place of the Latin still being made (round 5); being made too, and not downloaded: it ends.
    await r.advance(POLL_MAX_MS - 100_000);
    await started;
    expect(r.engine.state).toMatchObject({ state: "error", error: "unavailable" });
    const after = r.asked.slice(before);
    expect(after.slice(0, -1).every((l) => l === "la")).toBe(true);
    expect(after.at(-1)).toBe("own");
  });

  it("while preparing, once Latin is ready it begins in Latin", async () => {
    const r = rig({
      answers: { own: [list(english(false), "en")], la: [list(latin(), "la")] },
    });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.follow("la");
    await started;
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.states).toEqual(["preparing", "playing"]);
  });

  it("paused while preparing, Resume asks in Latin", async () => {
    const r = rig({
      answers: { own: [list(english(false), "en")], la: [list(latin(), "la")] },
    });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    r.engine.pause();
    await r.follow("la");
    expect(r.asked).toEqual(["own"]);
    r.engine.resume();
    await started;
    expect(r.asked).toEqual(["own", "la"]);
    expect(r.said()).toEqual(["la-sign"]);
  });

  it("a prayer with no Latin of its own: nothing changes, nothing is said", async () => {
    const r = ownThenLatin([list(english(), "en")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    expect(r.notes).toEqual([]);
    expect(r.engine.state.chosen).toBe("la");
    // Back to English and on to Latin again: still the same words, and not a word said.
    await r.follow(null);
    await r.follow("la");
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b"]);
    expect(r.notes).toEqual([]);
  });

  it("a Latin line still to come that cannot be made: it goes on in English, and says so", async () => {
    const missing = latin().map((i, n) => (n === 6 ? { ...i, missing: true } : i));
    const r = ownThenLatin([list(missing, "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["none la en"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it("a Latin line already past that cannot be made does not hold it back", async () => {
    const missing = latin().map((i, n) => (n === 0 ? { ...i, missing: true } : i));
    const r = ownThenLatin([list(missing, "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    await r.follow("la");
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said()).toEqual(["en-sign", "en-1a", "la-1a"]);
  });

  it("Latin being made: English goes on (never silent), it says so once, and changes by itself", async () => {
    const r = ownThenLatin([
      list(latin(false), "la"),
      list(latin(false), "la"),
      list(latin(), "la"),
    ]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["wait la en"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    await r.advance(POLL_MS);
    expect(r.asked.filter((l) => l === "la")).toHaveLength(2);
    await r.advance(POLL_MS);
    expect(r.asked.filter((l) => l === "la")).toHaveLength(3);
    // Ready now: the English line ends first.
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said()).toEqual(["en-sign", "en-1a", "la-1a"]);
    expect(r.notes).toEqual(["wait la en", "now la la"]);
    expect(r.asked.filter((l) => l === "la")).toHaveLength(3);
  });

  it("Latin not made in two minutes: English goes on, and it says so", async () => {
    const r = ownThenLatin([list(latin(false), "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(POLL_MAX_MS);
    expect(r.notes).toEqual(["wait la en", "none la en"]);
    const asked = r.asked.length;
    await r.advance(POLL_MAX_MS);
    expect(r.asked).toHaveLength(asked);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it.each([
    // Round 4: no answer while the phone is online is not the phone's being offline.
    [{ code: "offline", status: 0 }, "noAnswer la en"],
    [{ code: "unavailable", status: 503 }, "none la en"],
    [{ code: "server_error", status: 500 }, "none la en"],
    [{ code: "not_found", status: 404 }, "none la en"],
  ])("Latin could not be had (%o): English goes on, and it says why", async (failure, note) => {
    const r = ownThenLatin([failure]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual([note]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    expect(r.engine.state.state).toBe("playing");
  });

  it("too many ask at once: it asks again when it may, English going on meanwhile", async () => {
    const r = ownThenLatin([
      { code: "rate_limited", status: 429, retryAfter: 5 },
      list(latin(), "la"),
    ]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual([]);
    // In the five seconds it is told, and the few more that spread those refused (src/api/again.ts).
    await r.advance(10_000);
    expect(r.asked.filter((l) => l === "la")).toHaveLength(2);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
  });

  it("Latin with no answer: offline words only while the phone is offline (round 4)", async () => {
    const noAnswer = { code: "offline", status: 0 } as const;
    const online = ownThenLatin([noAnswer]);
    await online.engine.start(OUR_FATHER, "Our Father", 1);
    await online.follow("la");
    expect(online.notes).toEqual(["noAnswer la en"]);
    const offline = rig({
      answers: { own: [list(english(), "en")], la: [noAnswer] },
      offline: true,
      local: new Set(english().flatMap((i) => (i.type === "clip" ? [i.url] : []))),
    });
    await offline.engine.start(OUR_FATHER, "Our Father", 1);
    await offline.follow("la");
    expect(offline.notes).toEqual(["offline la en"]);
  });

  it("offline, the Latin downloaded in the other voice is used", async () => {
    const other = list(latin(), "la");
    const r = rig({
      answers: { own: [list(english(), "en")], la: [{ code: "offline", status: 0 }] },
      offline: true,
      local: new Set([...english(), ...latin()].flatMap((i) => (i.type === "clip" ? [i.url] : []))),
      otherVoice: { la: other },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.engine.state).toMatchObject({ otherVoice: true, chosen: "la" });
  });

  it("a second change supersedes the first: Greek, and nothing more of Latin", async () => {
    const r = rig({
      answers: {
        own: [list(english(), "en")],
        la: [list(latin(false), "la")],
        el: [list(greek(), "el")],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["wait la en"]);
    await r.follow("el");
    // What was said of Latin is no longer true.
    expect(r.engine.state.note).toBeNull();
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "el-1a"]);
    const asked = r.asked.length;
    await r.advance(POLL_MAX_MS);
    expect(r.asked).toHaveLength(asked);
    expect(r.engine.state.chosen).toBe("el");
  });

  it("back to English before Latin is ready: nothing changes, and no more is said of Latin", async () => {
    const r = ownThenLatin([list(latin(false), "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.follow(null);
    expect(r.engine.state).toMatchObject({ chosen: null, note: null });
    const asked = r.asked.length;
    await r.advance(POLL_MAX_MS);
    expect(r.asked).toHaveLength(asked);
    expect(r.said()).toEqual(["en-sign"]);
  });

  it("from Latin back to English, the same way", async () => {
    const r = ownThenLatin();
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.follow(null);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["la-sign", "en-1a"]);
    expect(r.engine.state.chosen).toBeNull();
  });

  it("stopped during a change: nothing more is asked or played", async () => {
    const r = ownThenLatin([list(latin(false), "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    r.engine.stop();
    const asked = r.asked.length;
    const played = r.log.length;
    await r.advance(POLL_MAX_MS);
    expect(r.asked).toHaveLength(asked);
    expect(r.log).toHaveLength(played);
    expect(r.engine.state).toMatchObject({ state: "stopped", note: null });
  });

  it("the prayer's end while Latin is being made: it finishes, and the wait is no longer told", async () => {
    const r = ownThenLatin([list(latin(false), "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    await r.lineEnds();
    await r.advance(STANZA);
    await r.lineEnds();
    await r.advance(PRAYER);
    await r.follow("la");
    await r.lineEnds();
    expect(r.engine.state).toMatchObject({ state: "finished", note: null });
    const asked = r.asked.length;
    await r.advance(POLL_MAX_MS);
    expect(r.asked).toHaveLength(asked);
  });

  it("a ready Latin at the very end: the prayer's last line is its last", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    for (const ms of [PRAYER, STANZA, PRAYER]) {
      await r.lineEnds();
      await r.advance(ms);
    }
    await r.follow("la");
    await r.lineEnds();
    expect(r.engine.state.state).toBe("finished");
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "en-sign"]);
  });

  it("it stays one prayer: never preparing, finished or idle on the way", async () => {
    const r = ownThenLatin([list(latin(false), "la"), list(latin(), "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    r.engine.pause();
    await r.advance(POLL_MS);
    r.engine.resume();
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-sign", "la-1a"]);
    expect(r.states).toEqual(["preparing", "playing", "paused", "playing"]);
    expect(r.engine.state.key).toBe("prayer|our-father||");
  });

  it("behind the lock screen the change goes on with the player's updates", async () => {
    const r = ownThenLatin([list(latin(false), "la"), list(latin(), "la")]);
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.locked(POLL_MS + 250);
    expect(r.asked.filter((l) => l === "la")).toHaveLength(2);
    await r.lineEnds();
    await r.locked(PRAYER + 250);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
  });

  it("asked again for the language it is asked in, nothing is asked", async () => {
    const r = ownThenLatin();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.follow("la");
    expect(r.asked).toEqual(["own", "la"]);
  });

  it.each(["finished", "stopped", "error", "idle"] as const)(
    "%s, nothing is prayed: nothing is asked (the next prayer is asked in it)",
    async (end) => {
      const r = rig({
        answers: {
          own: end === "error" ? [{ code: "server_error", status: 500 }] : [list(english(), "en")],
          la: [list(latin(), "la")],
        },
      });
      if (end !== "idle") await r.engine.start(OUR_FATHER, "Our Father", 1);
      if (end === "finished") {
        for (const ms of [PRAYER, STANZA, PRAYER, 0]) {
          await r.lineEnds();
          await r.advance(ms);
        }
      }
      if (end === "stopped") r.engine.stop();
      expect(r.engine.state.state).toBe(end);
      await r.follow("la");
      expect(r.asked.filter((l) => l === "la")).toEqual([]);
    },
  );
});

describe("offline, asked in Latin, with only the reader's own language downloaded", () => {
  const everyClip = new Set(english().flatMap((i) => (i.type === "clip" ? [i.url] : [])));

  it("plays the reader's own language (a download from before 1.5), and says so", async () => {
    const r = rig({
      answers: { la: [{ code: "offline", status: 0 }] },
      offline: true,
      local: everyClip,
      saved: { own: list(english(), "en") },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", otherVoice: false });
    expect(r.notes).toEqual(["offline la en"]);
  });

  it("in the other voice too, when that is the copy on the phone", async () => {
    const r = rig({
      answers: { la: [{ code: "offline", status: 0 }] },
      offline: true,
      local: everyClip,
      otherVoice: { own: list(english(), "en") },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.engine.state).toMatchObject({ otherVoice: true });
    expect(r.notes).toEqual(["offline la en"]);
  });

  it("the Latin in the other voice comes first, without a word about the language", async () => {
    const r = rig({
      answers: { la: [{ code: "offline", status: 0 }] },
      offline: true,
      local: new Set([...latin(), ...english()].flatMap((i) => (i.type === "clip" ? [i.url] : []))),
      otherVoice: { la: list(latin(), "la") },
      saved: { own: list(english(), "en") },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.notes).toEqual([]);
  });

  it("nothing on the phone: the honest offline message, as before", async () => {
    const r = rig({ answers: { la: [{ code: "offline", status: 0 }] }, offline: true });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.engine.state).toMatchObject({ state: "error", error: "offline", note: null });
  });

  it("back to the reader's own language there: what was said of Latin is withdrawn", async () => {
    const r = rig({
      answers: { la: [{ code: "offline", status: 0 }] },
      offline: true,
      local: everyClip,
      saved: { own: list(english(), "en") },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.follow(null);
    expect(r.engine.state).toMatchObject({ chosen: null, note: null });
    expect(r.asked).toEqual(["la"]);
  });
});

describe("where the prayer goes on (src/audio/parts.ts)", () => {
  it("with the website's parts: the start of the same part, whatever the shapes", () => {
    const en = english();
    const la = latin();
    expect(followFrom(en, 0, la)).toBe(0);
    // A pause belongs to the part of the line after it.
    expect(followFrom(en, 1, la)).toBe(2);
    expect(followFrom(en, 2, la)).toBe(2);
    expect(followFrom(en, 4, la)).toBe(2);
    expect(followFrom(en, 5, la)).toBe(8);
    expect(followFrom(en, 6, la)).toBe(8);
    expect(followFrom(la, 6, en)).toBe(2);
    // Past the end: the last part.
    expect(followFrom(en, 99, la)).toBe(8);
  });

  it("parts that do not agree (another number of them): from the beginning", () => {
    const two = [line("la", "a", 0), pause(PRAYER), line("la", "b", 1)];
    expect(followFrom(english(), 4, two)).toBe(0);
  });

  it("without the website's parts: the same item when the playlists are made alike", () => {
    const en = english(true, false);
    const same = en.map((i) =>
      i.type === "clip" ? { ...i, url: i.url.replace("/clip/en-", "/clip/la-") } : i,
    );
    for (let at = 0; at < en.length; at++) expect(followFrom(en, at, same)).toBe(at);
  });

  it("without them and made otherwise: the part the longer pauses mark, else the beginning", () => {
    const en = english(true, false);
    const la = latin(true, false);
    expect(PART_PAUSE_MS).toBe(PRAYER);
    expect(followFrom(en, 0, la)).toBe(0);
    expect(followFrom(en, 4, la)).toBe(2);
    expect(followFrom(en, 6, la)).toBe(8);
    const fewer = [line("la", "a"), pause(STANZA), line("la", "b")];
    expect(followFrom(en, 4, fewer)).toBe(0);
    expect(followFrom([], 0, la)).toBe(0);
    expect(followFrom(en, 3, [])).toBe(0);
  });

  it("only one part named and others not: read as having none", () => {
    const some = latin().map((i, n) =>
      n === 0 && i.type === "clip" ? { ...i, part: undefined } : i,
    );
    expect(followFrom(english(), 4, some)).toBe(
      followFrom(english(true, false), 4, latin(true, false)),
    );
  });

  it("what a playlist says, what can never be said, and what can be said now", () => {
    expect(scriptSignature([line("en", "a"), pause(STANZA)])).toBe(
      "https://etviafidei.com/api/pray-along/clip/en-a|~700",
    );
    expect(scriptSignature(english(false))).toBe(scriptSignature(english(true)));
    const holes = latin().map((i, n) => (n === 4 ? { ...i, missing: true } : i));
    expect(missingFrom(holes, 2)).toBe(true);
    expect(missingFrom(holes, 5)).toBe(false);
    const partly = latin().map((i, n) =>
      n === 2 && i.type === "clip" ? { ...i, ready: false } : i,
    );
    expect(readyFrom(partly, 0, () => null, false)).toBe(false);
    expect(readyFrom(partly, 3, () => null, false)).toBe(true);
    // Offline only what is on the phone counts.
    expect(readyFrom(latin(), 0, () => null, true)).toBe(false);
    expect(readyFrom(latin(), 0, (u) => u, true)).toBe(true);
  });
});
