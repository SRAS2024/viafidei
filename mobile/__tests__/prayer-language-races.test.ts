/**
 * 1.5 review (PA-1, PA-3 to PA-7): the prayer's language changed while answers race, come late,
 * fail or are refused; while it is paused, offline or behind the lock screen; and what the reader
 * is told of it. The answers here come when the test gives them, never, or after a while, and the
 * phone goes offline and back: each test fails on a deliberate fault in the engine (see the
 * hand-over note v1.5-fix-prayalong.md).
 */
import {
  ANSWER_MAX_MS,
  LANGUAGE_RETRY_MAX_MS,
  LANGUAGE_RETRY_MS,
  POLL_MAX_MS,
  POLL_MS,
  PrayAlongEngine,
  RETRY_MAX_MS,
  RETRY_MS,
  type AudioBackend,
  type Playlist,
  type PlaylistItem,
  type PlaylistSource,
  type PlayerState,
  type PrayAlongTarget,
  nameOf,
} from "@/audio";
import { PAGE_WAITS_MS } from "@/api/again";

const flush = () => new Promise((r) => setImmediate(r));

const line = (lang: string, name: string, part?: number, ready = true): PlaylistItem => ({
  type: "clip",
  url: `https://etviafidei.com/api/pray-along/clip/${lang}-${name}?v=1`,
  ready,
  ...(part === undefined ? {} : { part }),
});
const pause = (ms: number): PlaylistItem => ({ type: "pause", ms });
const PRAYER = 1100;
const STANZA = 700;

/** The Our Father: the Sign of the Cross, the prayer (two stanzas in English, three in Latin). */
const english = (ready = true): PlaylistItem[] => [
  line("en", "sign", 0, ready),
  pause(PRAYER),
  line("en", "1a", 1, ready),
  pause(STANZA),
  line("en", "1b", 1, ready),
  pause(PRAYER),
  line("en", "sign", 2, ready),
];
const latin = (ready = true): PlaylistItem[] => [
  line("la", "sign", 0, ready),
  pause(PRAYER),
  line("la", "1a", 1, ready),
  pause(STANZA),
  line("la", "1b", 1, ready),
  pause(STANZA),
  line("la", "1c", 1, ready),
  pause(PRAYER),
  line("la", "sign", 2, ready),
];
const greek = (ready = true): PlaylistItem[] =>
  latin(ready).map((i) =>
    i.type === "clip" ? { ...i, url: i.url.replace("/clip/la-", "/clip/el-") } : i,
  );
/** One of its lines can never be said (the voice engine could not make it). */
const withMissing = (items: PlaylistItem[], at: number): PlaylistItem[] =>
  items.map((i, n) => (n === at && i.type === "clip" ? { ...i, ready: false, missing: true } : i));
const urls = (items: PlaylistItem[]) => items.flatMap((i) => (i.type === "clip" ? [i.url] : []));

const list = (items: PlaylistItem[], lang: string): Playlist => ({
  title: "Our Father",
  album: null,
  lang,
  voice: "female",
  rate: 1,
  total: items.length,
  ready: items.filter((i) => i.type === "clip" && i.ready).length,
  missing: items.filter((i) => i.type === "clip" && i.missing).length,
  items,
});

const OUR_FATHER: PrayAlongTarget = { kind: "prayer", slug: "our-father" };

type Lang = "own" | "la" | "el";
type Failure = { code: string; status?: number; retryAfter?: number };
/**
 * The phone's copy, which comes in place of an answer the website could not give, with why, as
 * src/api/client.ts gives it: the website down (DOWN: 503 is "unavailable"), a refusal the
 * client did not wait out (429, with the Retry-After it named, or none), or no answer at all
 * (the website out of reach: "offline", status 0, also while the phone is online).
 */
type Copy = {
  copy: Playlist;
  why: { code: "unavailable" | "rate_limited" | "offline"; status: number; retryAfter?: number };
};
/**
 * What the website does when asked: answers with a playlist, says why there is none, never
 * answers (the question is given up only when aborted), or answers when the test gives it (held:
 * also after the question was given up, as a slow network may); or the phone's copy comes instead.
 */
type Reply = Playlist | Failure | Copy | "never" | "held";

function rig(opts: {
  answers: Partial<Record<Lang, Reply[]>>;
  offline?: boolean;
  local?: Set<string>;
  otherVoice?: Partial<Record<Lang, Playlist>>;
  saved?: Partial<Record<Lang, Playlist>>;
  /** Downloaded only at this moment (ms): before it, there is no saved copy in that language. */
  savedAt?: Partial<Record<Lang, number>>;
  /** The saved copy is read this long (ms) after it is asked for: a slow read of the phone's copy. */
  savedDelay?: number;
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
  const net = { offline: Boolean(opts.offline) };
  const asked: { lang: Lang; at: number; signal?: AbortSignal }[] = [];
  const held: { lang: Lang; give: (r: Playlist | Failure) => void }[] = [];
  const turns: Partial<Record<Lang, number>> = {};
  const langOf = (target: PrayAlongTarget): Lang => (target.chosen as Lang | undefined) ?? "own";
  const source: PlaylistSource = {
    load: (target, signal) => {
      const lang = langOf(target);
      asked.push({ lang, at: t, signal });
      const all = opts.answers[lang] ?? [];
      const n = (turns[lang] = (turns[lang] ?? 0) + 1);
      const a = all[Math.min(n, all.length) - 1];
      // Offline, what comes is the phone's copy (src/api/client.ts).
      const copy = (p: Playlist) => ({
        playlist: p,
        ...(net.offline ? { why: { code: "offline" as const } } : {}),
      });
      if (!a) return Promise.reject({ code: "not_found", status: 404 });
      if (a === "never") {
        return new Promise((_, reject) =>
          signal?.addEventListener("abort", () => reject({ code: "aborted" })),
        );
      }
      if (a === "held") {
        return new Promise((resolve, reject) => {
          held.push({ lang, give: (r) => ("code" in r ? reject(r) : resolve(copy(r))) });
        });
      }
      if ("code" in a) return Promise.reject(a);
      if ("copy" in a) return Promise.resolve({ playlist: a.copy, why: a.why });
      return Promise.resolve(copy(a));
    },
    localClip: (u) => (opts.local?.has(u) ? `file:///${u.split("/").pop()}` : null),
    isOffline: () => net.offline,
    otherVoice: async (target) => opts.otherVoice?.[langOf(target)] ?? null,
    saved: (target) => {
      const lang = langOf(target);
      const copy = t >= (opts.savedAt?.[lang] ?? 0) ? (opts.saved?.[lang] ?? null) : null;
      const delay = opts.savedDelay ?? 0;
      if (!delay) return Promise.resolve(copy);
      return new Promise<Playlist | null>((resolve) =>
        clock.setTimeout(() => resolve(copy), delay),
      );
    },
  };
  const engine = new PrayAlongEngine(backend, source, clock);
  const states: PlayerState[] = [];
  /** Each note told, once per telling: "kind language current". */
  const notes: string[] = [];
  /** The note standing after each change of it, null included ("taken away"). */
  const standing: (string | null)[] = [null];
  let told = 0;
  engine.subscribe((s) => {
    if (states.at(-1) !== s.state) states.push(s.state);
    const now = s.note ? s.note.kind : null;
    if (standing.at(-1) !== now) standing.push(now);
    if (!s.note || s.note.n === told) return;
    told = s.note.n;
    notes.push(`${s.note.kind} ${s.note.language} ${s.note.current}`);
  });
  return {
    engine,
    log,
    asked,
    /** The languages asked for, in order. */
    langs: () => asked.map((a) => a.lang),
    count: (lang: Lang) => asked.filter((a) => a.lang === lang).length,
    held,
    net,
    answers: opts.answers,
    states,
    notes,
    standing,
    native,
    advance,
    now: () => t,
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

const RATE_LIMITED = (retryAfter: number): Failure => ({
  code: "rate_limited",
  status: 429,
  retryAfter,
});

/**
 * The website down (503): the phone's copy comes in place of its answer, why "unavailable"
 * (src/api/client.ts, client.test.ts).
 */
const DOWN = (copy: Playlist): Copy => ({ copy, why: { code: "unavailable", status: 503 } });

/**
 * A long prayer (a Rosary, say): `n` lines with the prayer's pause after each, made alike in each
 * language (clip for clip, pause for pause), so a change goes on at the same line (parts.ts).
 */
const longList = (n: number, lang = "en", ready = true): PlaylistItem[] =>
  Array.from({ length: n }, (_, i) => [
    line(lang, `l${i}`, undefined, ready),
    pause(PRAYER),
  ]).flat();

/** `n` lines said, each a second long, with the prayer's pause after each (the next begins). */
async function linesSaid(r: ReturnType<typeof rig>, n: number) {
  for (let i = 0; i < n && r.engine.state.state === "playing"; i++) {
    await r.advance(1000);
    await r.lineEnds();
    await r.advance(PRAYER);
  }
}

describe("answers that race, come late or fail while the language changes (PA-3)", () => {
  it("a slow Latin answer that comes after Greek was chosen says nothing of Latin", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: ["held"], el: [list(greek(false), "el")] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.follow("el");
    // Latin's question was given up when Greek was chosen.
    expect(r.asked.find((a) => a.lang === "la")?.signal?.aborted).toBe(true);
    r.held[0]!.give(list(latin(false), "la"));
    await flush();
    expect(r.notes).toEqual(["wait el en"]);
    expect(r.engine.state.chosen).toBe("el");
  });

  it("two chips pressed fast while preparing: it begins in the last, and the first answer does nothing", async () => {
    const r = rig({
      answers: {
        own: [list(english(false), "en")],
        la: ["held"],
        el: [list(greek(), "el")],
      },
    });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.follow("la");
    await r.follow("el");
    await started;
    expect(r.asked.find((a) => a.lang === "la")?.signal?.aborted).toBe(true);
    r.held[0]!.give(list(latin(), "la"));
    await flush();
    expect(r.said()).toEqual(["el-sign"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "el", count: 9 });
    expect(r.states).toEqual(["preparing", "playing"]);
  });

  it("an answer later than 20 s, then one in time: it goes on in Latin, and says nothing of offline", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: ["never", list(latin(), "la")] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(ANSWER_MAX_MS - 1);
    expect(r.count("la")).toBe(1);
    await r.advance(1);
    expect(r.count("la")).toBe(2);
    expect(r.asked[1]!.signal?.aborted).toBe(true);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.notes).toEqual([]);
  });

  it("behind the lock screen, an answer that does not come is asked for again on the player's updates", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: ["never", list(latin(), "la")] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.locked(ANSWER_MAX_MS + 250);
    expect(r.count("la")).toBe(2);
    await r.lineEnds();
    // The pause before the next line plays silence: its end comes on the player's updates too.
    await r.locked(PRAYER + 250);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
  });

  it("an answer that comes in the middle of a line: the line is said to its end, then the next in Latin", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: ["held"] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    await r.follow("la");
    r.held[0]!.give(list(latin(), "la"));
    await flush();
    // Not a word cut.
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    expect(r.engine.state).toMatchObject({ state: "playing", count: 7, index: 2 });
    await r.lineEnds();
    await r.advance(STANZA);
    // The part it was in, from its start, in Latin.
    expect(r.said()).toEqual(["en-sign", "en-1a", "la-1a"]);
  });

  it("the prayer ends in an error while Latin is being made: the Latin that comes after changes nothing", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [list(latin(false), "la")] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    // The line stops loading, and is tried again every 3 s for two minutes.
    for (let i = 0; i < 30; i++) {
      await r.lineFails();
      await r.advance(RETRY_MS);
    }
    await r.follow("la");
    expect(r.notes).toEqual(["wait la en"]);
    for (let i = 0; i < 15 && r.engine.state.state !== "error"; i++) {
      await r.lineFails();
      await r.advance(RETRY_MS);
    }
    expect(r.engine.state).toMatchObject({ state: "error", error: "failed", note: null });
    expect(r.now()).toBeLessThan(RETRY_MAX_MS + 10 * RETRY_MS);
    r.answers.la = [list(latin(), "la")];
    const asked = r.asked.length;
    await r.advance(POLL_MAX_MS);
    expect(r.engine.state.state).toBe("error");
    expect(r.asked).toHaveLength(asked);
    expect(r.said().filter((s) => s.startsWith("la-"))).toEqual([]);
  });

  it("a chip pressed once the prayer has ended: nothing is asked, told or played", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [list(latin(), "la")] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    for (const ms of [PRAYER, STANZA, PRAYER]) {
      await r.lineEnds();
      await r.advance(ms);
    }
    await r.lineEnds();
    expect(r.engine.state).toMatchObject({ state: "finished", note: null });
    const asked = r.asked.length;
    const played = r.log.length;
    await r.follow("la");
    await r.advance(POLL_MAX_MS);
    expect(r.asked).toHaveLength(asked);
    expect(r.log).toHaveLength(played);
    expect(r.notes).toEqual([]);
    // The next prayer is asked in it (src/components/PrayAlongPlayer.tsx reads the setting).
    expect(r.engine.state).toMatchObject({ state: "finished", note: null });
  });

  it("offline, a Latin ready on the website but not on the phone is not gone on to", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: [list(latin(), "la")] },
      offline: true,
      local: new Set(urls(english())),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["offline la en"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
  });

  it("offline, a copy in the other voice with a line still to come missing is not gone on to", async () => {
    const holed = withMissing(latin(), 6);
    const r = rig({
      answers: { own: [list(english(), "en")], la: [{ code: "offline", status: 0 }] },
      offline: true,
      // Every file on the phone, even one of the line since lost (an older download).
      local: new Set([...urls(english()), ...urls(latin())]),
      otherVoice: { la: list(holed, "la") },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["offline la en"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
    expect(r.engine.state.otherVoice).toBe(false);
  });

  it("a prayer with no Latin of its own that names its parts: the next line, not the part again", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [list(english(), "en")] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    await r.follow("la");
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b"]);
    expect(r.notes).toEqual([]);
  });
});

describe("what is said of the language stays where it is (PA-1)", () => {
  it("being prepared, then here: the note's words change where they stand, never taken away between", async () => {
    const r = rig({
      answers: {
        own: [list(english(), "en")],
        la: [list(latin(false), "la"), list(latin(), "la")],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(POLL_MS);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.notes).toEqual(["wait la en", "now la la"]);
    expect(r.standing).toEqual([null, "wait", "now"]);
    // It stays until the prayer ends.
    for (const ms of [STANZA, STANZA, PRAYER]) {
      await r.lineEnds();
      await r.advance(ms);
      expect(r.engine.state.note?.kind).toBe("now");
    }
    await r.lineEnds();
    expect(r.engine.state).toMatchObject({ state: "finished", note: null });
  });

  it("being prepared, then not to be had: the same, in its place", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [list(latin(false), "la")] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(POLL_MAX_MS);
    expect(r.notes).toEqual(["wait la en", "none la en"]);
    expect(r.standing).toEqual([null, "wait", "none"]);
  });
});

describe("two minutes without an answer (PA-4)", () => {
  it("online: it says no answer came, never that the phone is offline", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: ["never"] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(POLL_MAX_MS + ANSWER_MAX_MS);
    expect(r.notes).toEqual(["noAnswer la en"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it("the phone offline by then: offline, as it is", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: ["never"] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(60_000);
    r.net.offline = true;
    await r.advance(POLL_MAX_MS);
    expect(r.notes).toEqual(["offline la en"]);
  });
});

describe("begun in Latin, with a Latin line that can never be said (PA-5)", () => {
  const holed = () => list(withMissing(latin(), 6), "la");

  it("the prayer is prayed whole in the reader's own language, and says so", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [holed()] } });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.langs()).toEqual(["la", "own"]);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", count: 7 });
    expect(r.notes).toEqual(["none la en"]);
    expect(r.states).toEqual(["preparing", "playing"]);
    for (const ms of [PRAYER, STANZA, PRAYER]) {
      await r.lineEnds();
      await r.advance(ms);
    }
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "en-sign"]);
  });

  it("being made in the reader's own language: it waits for it, then begins and says so", async () => {
    const r = rig({
      answers: { own: [list(english(false), "en"), list(english(), "en")], la: [holed()] },
    });
    const started = r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    await r.advance(POLL_MS);
    await started;
    expect(r.langs()).toEqual(["la", "own", "own"]);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.notes).toEqual(["none la en"]);
  });

  it("missing in the reader's own language too: it cannot be prayed whole, and says why", async () => {
    const r = rig({
      answers: { own: [list(withMissing(english(), 4), "en")], la: [holed()] },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.engine.state).toMatchObject({ state: "error", error: "missing", note: null });
    expect(r.said()).toEqual([]);
  });

  it("the chip turned off while its own language is asked for: begun without a word of Latin", async () => {
    const r = rig({ answers: { own: ["held"], la: [holed()] } });
    const started = r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.follow(null);
    // Asked for in it already: not again.
    expect(r.langs()).toEqual(["la", "own"]);
    r.held[0]!.give(list(english(), "en"));
    await started;
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.engine.state).toMatchObject({ chosen: null, note: null });
  });

  it("Greek chosen meanwhile: asked for in Greek", async () => {
    const r = rig({ answers: { own: ["held"], la: [holed()], el: [list(greek(), "el")] } });
    const started = r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.follow("el");
    await started;
    expect(r.langs()).toEqual(["la", "own", "el"]);
    expect(r.said()).toEqual(["el-sign"]);
    expect(r.notes).toEqual([]);
  });
});

describe("a language given up on is asked for again (PA-6)", () => {
  it("offline, then online again: asked at the next line's start, and the prayer goes on in it", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: [list(latin(), "la")] },
      offline: true,
      local: new Set(urls(english())),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["offline la en"]);
    // Still offline: the next line asks nothing.
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.count("la")).toBe(1);
    r.net.offline = false;
    await r.lineEnds();
    await r.advance(STANZA);
    // Online at a line's start: asked again; the line begun ends first.
    expect(r.count("la")).toBe(2);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "la-sign"]);
    // Said, in place of what was said of offline.
    expect(r.notes).toEqual(["offline la en", "now la la"]);
    expect(r.standing).toEqual([null, "offline", "now"]);
  });

  // 1.5 polish: the tail of this test once had the language asked for again by itself polled every
  // 2.5 s (`advance(POLL_MS)` found it ready), the fault: a whole new two minutes of questions at
  // each time. Now that time is one question, and the next comes after twice the wait. A long
  // prayer, so a line still begins after that wait.
  it("not to be had: asked again by itself once LANGUAGE_RETRY_MS have gone, at a line's start, quietly, with one question", async () => {
    const r = rig({
      answers: { own: [list(longList(40), "en")], la: [list(longList(40, "la", false), "la")] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(POLL_MAX_MS);
    expect(r.notes).toEqual(["wait la en", "none la en"]);
    const asked = r.count("la");
    // A line soon after: not yet.
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.count("la")).toBe(asked);
    await r.advance(LANGUAGE_RETRY_MS);
    // No line begins: nothing is asked.
    expect(r.count("la")).toBe(asked);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.count("la")).toBe(asked + 1);
    // Still being made: nothing is said, and the note stands as it was said (1.5 round 5, iPhone
    // F8: it went back to "being prepared", so a swipe to it read what was never said).
    expect(r.notes).toEqual(["wait la en", "none la en"]);
    expect(r.engine.state.note).toMatchObject({ kind: "none", n: 2 });
    // Made meanwhile. That one question was all: nothing is asked again before twice the wait,
    // neither by a poll nor at the next line.
    r.answers.la = [list(longList(40, "la"), "la")];
    await r.lineEnds();
    await r.advance(PRAYER);
    await r.advance(POLL_MAX_MS);
    expect(r.count("la")).toBe(asked + 1);
    // The first line after it: one question, ready, and the prayer goes on in Latin and says so.
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.count("la")).toBe(asked + 2);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said().at(-1)).toMatch(/^la-l/);
    expect(r.notes).toEqual(["wait la en", "none la en", "now la la"]);
  });

  it("given up on again, it waits twice as long before the next time", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: [{ code: "unavailable", status: 503 }] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["none la en"]);
    /** A line said for `ms`, then the pause after it: the next line begins. */
    const nextLineAfter = async (ms: number, pauseMs: number) => {
      await r.advance(ms);
      await r.lineEnds();
      await r.advance(pauseMs);
    };
    // 31.1 s: the first time; given up on again, the next not before 60 s more.
    await nextLineAfter(LANGUAGE_RETRY_MS, PRAYER);
    expect(r.count("la")).toBe(2);
    await nextLineAfter(LANGUAGE_RETRY_MS, STANZA);
    expect(r.count("la")).toBe(2);
    await nextLineAfter(LANGUAGE_RETRY_MS, PRAYER);
    expect(r.count("la")).toBe(3);
    // Quietly: said once.
    expect(r.notes).toEqual(["none la en"]);
  });

  it("a line tried again after it stopped loading is no new line: nothing is asked", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: [{ code: "unavailable", status: 503 }] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(LANGUAGE_RETRY_MS);
    await r.lineFails();
    await r.advance(RETRY_MS);
    expect(r.said()).toEqual(["en-sign", "en-sign"]);
    expect(r.count("la")).toBe(1);
  });

  it("Resume asks again at once", async () => {
    const r = rig({
      answers: {
        own: [list(english(), "en")],
        la: [{ code: "unavailable", status: 503 }, list(latin(), "la")],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["none la en"]);
    r.engine.pause();
    await r.advance(5000);
    expect(r.count("la")).toBe(1);
    r.engine.resume();
    await flush();
    expect(r.count("la")).toBe(2);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.notes).toEqual(["none la en", "now la la"]);
  });

  it("chosen away from meanwhile: nothing is asked again", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: [{ code: "offline", status: 0 }] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.follow(null);
    expect(r.engine.state.note).toBeNull();
    for (const ms of [PRAYER, STANZA, PRAYER]) {
      await r.lineEnds();
      await r.advance(ms + LANGUAGE_RETRY_MS);
    }
    expect(r.count("la")).toBe(1);
  });

  it("begun offline in the reader's own language: online again, Latin is asked for at a line's start", async () => {
    const r = rig({
      answers: { la: [{ code: "offline", status: 0 }, list(latin(), "la")] },
      offline: true,
      local: new Set(urls(english())),
      saved: { own: list(english(), "en") },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.notes).toEqual(["offline la en"]);
    r.net.offline = false;
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.count("la")).toBe(2);
    await r.lineEnds();
    await r.advance(STANZA);
    expect(r.said()).toEqual(["en-sign", "en-1a", "la-1a"]);
    expect(r.notes).toEqual(["offline la en", "now la la"]);
  });
});

describe("paused while the new language is being made (PA-6)", () => {
  it("chosen while paused: asked at once, then for two minutes more, and never given up while paused", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [list(latin(false), "la")] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    r.engine.pause();
    await r.follow("la");
    expect(r.count("la")).toBe(1);
    expect(r.notes).toEqual(["wait la en"]);
    await r.advance(POLL_MAX_MS);
    const asked = r.count("la");
    expect(asked).toBeGreaterThan(40);
    await r.advance(10 * POLL_MAX_MS);
    // It waits for Resume, saying nothing more.
    expect(r.count("la")).toBe(asked);
    expect(r.notes).toEqual(["wait la en"]);
    expect(r.engine.state.state).toBe("paused");
    r.answers.la = [list(latin(), "la")];
    r.engine.resume();
    await flush();
    expect(r.count("la")).toBe(asked + 1);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.notes).toEqual(["wait la en", "now la la"]);
  });

  it("its two minutes stand still while paused, and go on after Resume", async () => {
    const r = rig({ answers: { own: [list(english(), "en")], la: [list(latin(false), "la")] } });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(60_000);
    r.engine.pause();
    await r.advance(10 * 60_000);
    expect(r.notes).toEqual(["wait la en"]);
    r.engine.resume();
    await flush();
    await r.advance(50_000);
    expect(r.notes).toEqual(["wait la en"]);
    await r.advance(20_000);
    expect(r.notes).toEqual(["wait la en", "none la en"]);
  });
});

describe("refused because too many ask at once (PA-7)", () => {
  beforeEach(() => void jest.spyOn(Math, "random").mockReturnValue(0));
  afterEach(() => jest.restoreAllMocks());

  it("preparing, a chip pressed meanwhile asks in it when the turn comes, not before", async () => {
    const r = rig({ answers: { own: [RATE_LIMITED(30)], la: [list(latin(), "la")] } });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true });
    await r.advance(5000);
    await r.follow("la");
    expect(r.langs()).toEqual(["own"]);
    await r.advance(24_999);
    expect(r.langs()).toEqual(["own"]);
    await r.advance(1);
    await started;
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "la @30000"]);
    expect(r.said()).toEqual(["la-sign"]);
  });

  it("preparing, Resume waits for the turn too", async () => {
    const r = rig({ answers: { own: [RATE_LIMITED(40), list(english(), "en")] } });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    r.engine.pause();
    await r.advance(10_000);
    r.engine.resume();
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true });
    await r.advance(29_999);
    expect(r.langs()).toEqual(["own"]);
    await r.advance(1);
    await started;
    expect(r.asked.map((a) => a.at)).toEqual([0, 40_000]);
    expect(r.engine.state.state).toBe("playing");
  });

  it("a prayer pressed anew before the turn is asked for at once: the phone's copy may begin it", async () => {
    const r = rig({ answers: { own: [RATE_LIMITED(40), list(english(), "en")] } });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(5000);
    r.engine.stop();
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    expect(r.asked.map((a) => a.at)).toEqual([0, 5000]);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    expect(r.said()).toEqual(["en-sign"]);
  });

  it("under way, a change refused: another language chosen meanwhile is asked for when the turn comes", async () => {
    const r = rig({
      answers: {
        own: [list(english(), "en")],
        la: [RATE_LIMITED(30)],
        el: [list(greek(), "el")],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(5000);
    await r.follow("el");
    expect(r.count("el")).toBe(0);
    await r.advance(24_999);
    expect(r.count("el")).toBe(0);
    await r.advance(1);
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "la @0", "el @30000"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "el-1a"]);
  });

  it("once its turn has come, the next change asks at once", async () => {
    const r = rig({
      answers: {
        own: [list(english(), "en")],
        la: [RATE_LIMITED(30), list(latin(false), "la")],
        el: [list(greek(false), "el")],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(30_000);
    expect(r.count("la")).toBe(2);
    await r.follow("el");
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual([
      "own @0",
      "la @0",
      "la @30000",
      "el @30000",
    ]);
  });
});

describe("a language asked for again by itself asks one question each time (1.5 polish)", () => {
  beforeEach(() => void jest.spyOn(Math, "random").mockReturnValue(0));
  afterEach(() => jest.restoreAllMocks());

  /** A line begins every LINE_MS (a second said, then the prayer's pause). */
  const LINE_MS = 1000 + PRAYER;

  it("twenty minutes of a Latin never made: the reader's two minutes of questions, then one at each time, twice as long apart", async () => {
    const r = rig({
      answers: { own: [list(longList(600), "en")], la: [list(longList(600, "la", false), "la")] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, 570);
    expect(r.now()).toBeGreaterThan(19 * 60_000);
    const times = r.asked.filter((a) => a.lang === "la").map((a) => a.at);
    // The reader's change: every 2.5 s for its two minutes, as before.
    expect(times.filter((at) => at <= POLL_MAX_MS)).toHaveLength(POLL_MAX_MS / POLL_MS + 1);
    // Then, asked again by itself: one question at the first line after each moment, the first
    // 30 s after it was given up on, then twice as long after each (up to 5 minutes). Before the
    // fix every one of them asked every 2.5 s for two minutes (245 questions in 20 minutes).
    const again = times.filter((at) => at > POLL_MAX_MS);
    expect(again).toHaveLength(6);
    let moment = POLL_MAX_MS + LANGUAGE_RETRY_MS;
    let gap = LANGUAGE_RETRY_MS;
    for (const at of again) {
      expect(at).toBeGreaterThanOrEqual(moment);
      expect(at).toBeLessThan(moment + LINE_MS);
      gap = Math.min(gap * 2, LANGUAGE_RETRY_MAX_MS);
      moment = at + gap;
    }
    expect(times).toHaveLength(55);
    // Said twice in all: being prepared, then not to be had; the times asked again change nothing
    // of it (round 5, iPhone F8: the first one put "being prepared" back where it stood).
    expect(r.notes).toEqual(["wait la en", "none la en"]);
    expect(r.standing).toEqual([null, "wait", "none"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(r.said().every((s) => s.startsWith("en-"))).toBe(true);
  });

  it("once it is made, the next time asks once, goes on in it and says only that it now goes on in it", async () => {
    const r = rig({
      answers: {
        own: [list(longList(100), "en")],
        la: [{ code: "unavailable", status: 503 }, list(longList(100, "la"), "la")],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["none la en"]);
    await linesSaid(r, Math.ceil(LANGUAGE_RETRY_MS / LINE_MS) + 2);
    expect(r.count("la")).toBe(2);
    expect(r.said().at(-1)).toMatch(/^la-l/);
    expect(r.notes).toEqual(["none la en", "now la la"]);
  });

  it("refused when asked again by itself: nothing before this prayer's turn, then one question", async () => {
    const r = rig({
      answers: {
        own: [list(longList(200), "en")],
        la: [
          { code: "unavailable", status: 503 },
          RATE_LIMITED(80),
          list(longList(200, "la", false), "la"),
        ],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, Math.ceil(200_000 / LINE_MS));
    const times = r.asked.filter((a) => a.lang === "la").map((a) => a.at);
    // 0: the reader's (503). The first line past 30 s: refused for 80 s. Its next time (60 s on)
    // waits for the turn, then asks once at the first line after it: being made, it asks no more
    // until twice the wait has gone (120 s).
    const refusedAt = 15 * LINE_MS;
    expect(times.slice(0, 2)).toEqual([0, refusedAt]);
    expect(times).toHaveLength(3);
    expect(times[2]).toBeGreaterThanOrEqual(refusedAt + 80_000);
    expect(times[2]).toBeLessThan(refusedAt + 80_000 + LINE_MS);
    expect(r.notes).toEqual(["none la en"]);
    // Being made when asked again: the note stands as it was said (round 5, iPhone F8).
    expect(r.engine.state.note).toMatchObject({ kind: "none", n: 1 });
  });

  // 1.5 polish, round 2: a time asked again whose one question had no answer in 20 s once went on
  // asking every 20 s for two minutes (25 questions in 20 minutes where 7 are asked).
  it("a website that never answers it: no second question within a time, and the note quietly says no answer came", async () => {
    const r = rig({
      answers: {
        own: [list(longList(600), "en")],
        la: [{ code: "unavailable", status: 503 }, "never"],
      },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["none la en"]);
    await linesSaid(r, 570);
    expect(r.now()).toBeGreaterThan(19 * 60_000);
    const times = r.asked.filter((a) => a.lang === "la").map((a) => a.at);
    // 0: the reader's (503: not to be had). Then one question each time, at the first line after
    // its moment: 30 s after, then twice the wait after the 20 s its question waited in vain (60,
    // 120, 240 s, then 300 s each).
    expect(times[0]).toBe(0);
    let moment = LANGUAGE_RETRY_MS;
    let gap = LANGUAGE_RETRY_MS;
    for (const at of times.slice(1)) {
      expect(at).toBeGreaterThanOrEqual(moment);
      expect(at).toBeLessThan(moment + LINE_MS);
      gap = Math.min(gap * 2, LANGUAGE_RETRY_MAX_MS);
      moment = at + ANSWER_MAX_MS + gap;
    }
    expect(times).toHaveLength(7);
    // Each of those questions was given up after its 20 s (none is left open).
    const again = r.asked.filter((a) => a.lang === "la").slice(1);
    expect(again.every((a) => a.signal?.aborted)).toBe(true);
    // Said once; then its words put right where they stand (no answer came), the same note.
    expect(r.notes).toEqual(["none la en"]);
    expect(r.standing).toEqual([null, "none", "noAnswer"]);
    expect(r.engine.state.note).toMatchObject({ kind: "noAnswer", n: 1 });
    expect(r.said().every((s) => s.startsWith("en-"))).toBe(true);
  });
});

describe("a refusal of an earlier prayer holds nothing of the next (1.5 polish)", () => {
  beforeEach(() => void jest.spyOn(Math, "random").mockReturnValue(0));
  afterEach(() => jest.restoreAllMocks());

  it("a chip pressed while the next prayer prepares asks in it at once", async () => {
    const r = rig({ answers: { own: [RATE_LIMITED(90), "held"], la: [list(latin(), "la")] } });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true });
    await r.advance(1000);
    r.engine.stop();
    // Pressed anew: asked for at once (its answer is slow); a chip meanwhile.
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(1000);
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: false });
    await r.follow("la");
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "own @1000", "la @2000"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", busy: false });
    expect(r.said()).toEqual(["la-sign"]);
  });

  it("Resume while the next prayer prepares asks at once", async () => {
    const r = rig({ answers: { own: [RATE_LIMITED(90), "held", list(english(), "en")] } });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(1000);
    r.engine.stop();
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    r.engine.pause();
    await r.advance(5000);
    r.engine.resume();
    await flush();
    expect(r.asked.map((a) => a.at)).toEqual([0, 1000, 6000]);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    expect(r.said()).toEqual(["en-sign"]);
  });

  // 1.5 polish, round 3: begun from the phone's copy (the website down), the next prayer leaves the
  // earlier one's refusal standing, as only the website's own answer ends it. A chip pressed while
  // it is prayed does not wait for that turn: before 1.5 polish, Latin was asked 85 s late here,
  // the prayer going on in English meanwhile with no word of why.
  it("a chip pressed while the next prayer is prayed from the phone's copy asks in it at once", async () => {
    const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
    const r = rig({
      answers: {
        own: [RATE_LIMITED(90), DOWN({ ...list(longList(20), "en"), title: "Hail Mary" })],
        la: [{ ...list(longList(20, "la"), "la"), title: "Hail Mary" }],
      },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: true });
    await r.advance(1000);
    r.engine.stop();
    // The next prayer: the website is down (503), and the phone's copy begins it.
    await r.engine.start(HAIL_MARY, "Hail Mary", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    await r.advance(4000);
    await r.follow("la");
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "own @1000", "la @5000"]);
    // Here at once: the line being said goes on to its end, and the next is said in Latin. Nothing
    // is told, as nothing was said of it being prepared.
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "la-l1"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", busy: false });
    expect(r.notes).toEqual([]);
  });

  // 1.5, round 4 (round-3 verifier, probe P5): the next prayer's own refusal named no turn to wait
  // for (a 429 with no Retry-After, as an edge proxy may send, or one too long), and the phone's copy
  // began it. That refusal held nothing, but the earlier prayer's turn was left standing for it:
  // Latin was asked only at 90 s, the prayer going on in English meanwhile with no word of why.
  it("the next prayer refused with no turn named, begun from the phone's copy: a chip asks at once", async () => {
    const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
    const r = rig({
      answers: {
        own: [
          RATE_LIMITED(90),
          {
            copy: { ...list(longList(20), "en"), title: "Hail Mary" },
            why: { code: "rate_limited", status: 429 },
          },
        ],
        la: [{ ...list(longList(20, "la"), "la"), title: "Hail Mary" }],
      },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(1000);
    r.engine.stop();
    await r.engine.start(HAIL_MARY, "Hail Mary", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    await r.advance(4000);
    await r.follow("la");
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "own @1000", "la @5000"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "la-l1"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", busy: false });
    expect(r.notes).toEqual([]);
  });

  // Round-3 verifier, probe P3: the earlier prayer's refusal (90 s) stands while the next is prayed
  // from the phone's copy (the website down), and the chip's Latin got its own 503: given up, it is
  // asked again by itself at the first line 30 s on (35.5 s), not at that earlier turn.
  it("the chip's own 503, the earlier prayer's refusal standing: Latin is asked again quietly 30 s on", async () => {
    const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
    const r = rig({
      answers: {
        own: [RATE_LIMITED(90), DOWN({ ...list(longList(80), "en"), title: "Hail Mary" })],
        la: [
          { code: "unavailable", status: 503 },
          { ...list(longList(80, "la"), "la"), title: "Hail Mary" },
        ],
      },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(1000);
    r.engine.stop();
    await r.engine.start(HAIL_MARY, "Hail Mary", 1);
    await r.advance(4000);
    await r.follow("la");
    // Not to be had now: said once, and the prayer goes on in English.
    expect(r.notes).toEqual(["none la en"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    await linesSaid(r, 45);
    expect(r.asked.filter((a) => a.lang === "la").map((a) => a.at)).toEqual([5000, 35_500]);
    expect(r.said().find((l) => l.startsWith("la-"))).toBe("la-l16");
    expect(r.said().at(-1)).toMatch(/^la-l/);
    expect(r.notes).toEqual(["none la en", "now la la"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", busy: false });
  });

  // Round-3 verifier, probe P4: the next prayer's own 429 (Retry-After 60) came with the phone's
  // copy, which began it. That refusal is this prayer's own: a chip waits for its turn, 61 s (the
  // refusal came at 1 s), and not a moment more or less.
  it("the next prayer's own refusal (Retry-After 60), begun from the phone's copy: a chip waits for that turn", async () => {
    const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
    const r = rig({
      answers: {
        own: [
          RATE_LIMITED(90),
          {
            copy: { ...list(longList(80), "en"), title: "Hail Mary" },
            why: { code: "rate_limited", status: 429, retryAfter: 60 },
          },
        ],
        la: [{ ...list(longList(80, "la"), "la"), title: "Hail Mary" }],
      },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(1000);
    r.engine.stop();
    await r.engine.start(HAIL_MARY, "Hail Mary", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    await r.advance(4000);
    await r.follow("la");
    expect(r.langs()).toEqual(["own", "own"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    await linesSaid(r, 45);
    expect(r.asked.filter((a) => a.lang === "la").map((a) => a.at)).toEqual([61_000]);
    expect(r.said().find((l) => l.startsWith("la-"))).toBe("la-l28");
    expect(r.notes).toEqual([]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", busy: false });
  });
});

describe("never offline while the phone is online (1.5 polish)", () => {
  it("no answer about the new language for two minutes: its copy in the other voice is not gone on to", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: ["never"] },
      local: new Set([...urls(english()), ...urls(latin())]),
      otherVoice: { la: list(latin(), "la") },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(POLL_MAX_MS + ANSWER_MAX_MS);
    // Going on in it would be said to be "offline, in the voice it was downloaded in".
    expect(r.notes).toEqual(["noAnswer la en"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", otherVoice: false });
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
  });

  it("offline by then, that copy is gone on to, as before", async () => {
    const r = rig({
      answers: { own: [list(english(), "en")], la: ["never"] },
      local: new Set([...urls(english()), ...urls(latin())]),
      otherVoice: { la: list(latin(), "la") },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await r.advance(60_000);
    r.net.offline = true;
    await r.advance(POLL_MAX_MS);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.engine.state).toMatchObject({ state: "playing", otherVoice: true });
  });
});

// 1.5 polish, round 2: online, two minutes with no answer about the prayer itself once ended in "no
// answer" with nothing prayed, though the phone had the prayer downloaded (in 1.4 its copy in the
// reader's own language was prayed, said to be "offline"); and the prayer as it was downloaded was
// never tried there at all.
describe("begun with no answer in two minutes: a copy on the phone is prayed (1.5 polish)", () => {
  beforeEach(() => void jest.spyOn(Math, "random").mockReturnValue(0));
  afterEach(() => jest.restoreAllMocks());

  it("online, in Latin, downloaded only in the reader's own language: that is prayed, and it says no answer came, never offline", async () => {
    const own = list(longList(60), "en");
    const r = rig({
      answers: {
        la: [...Array<Reply>(6).fill("never"), list(longList(60, "la"), "la")],
      },
      local: new Set(urls(own.items)),
      saved: { own },
    });
    const started = r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.advance(POLL_MAX_MS - 1);
    expect(r.engine.state.state).toBe("preparing");
    await r.advance(1);
    await started;
    expect(r.count("la")).toBe(6);
    expect(r.said()).toEqual(["en-l0"]);
    expect(r.engine.state).toMatchObject({
      state: "playing",
      chosen: "la",
      otherVoice: false,
      error: null,
    });
    expect(r.notes).toEqual(["noAnswer la en"]);
    expect(r.states).toEqual(["preparing", "playing"]);
    // Latin is asked for again by itself, once, at the first line 30 s on (not before); made by
    // then, the prayer goes on in it and says so.
    await linesSaid(r, 10);
    expect(r.count("la")).toBe(6);
    await linesSaid(r, 8);
    expect(r.count("la")).toBe(7);
    expect(r.said().at(-1)).toMatch(/^la-l/);
    expect(r.notes).toEqual(["noAnswer la en", "now la la"]);
  });

  it("the phone offline by then: the same copy is prayed, and it says offline", async () => {
    const own = list(english(), "en");
    const r = rig({ answers: { la: ["never"] }, local: new Set(urls(english())), saved: { own } });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.advance(110_000);
    r.net.offline = true;
    await r.advance(10_000);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.notes).toEqual(["offline la en"]);
    expect(r.engine.state).toMatchObject({ state: "playing", error: null, otherVoice: false });
  });

  // Downloaded while it waited, after its last question was asked: one there from the start is
  // prayed after a page's patience (1.5, round 4: see "downloaded as it is asked for" below).
  it("the prayer as it was downloaded, in the language asked for, comes first: prayed with nothing to tell of its language", async () => {
    const r = rig({
      answers: { la: ["never"] },
      local: new Set([...urls(latin()), ...urls(english())]),
      saved: { la: list(latin(), "la"), own: list(english(), "en") },
      savedAt: { la: 110_000 },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.advance(POLL_MAX_MS);
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.engine.state).toMatchObject({
      state: "playing",
      chosen: "la",
      count: 9,
      otherVoice: false,
      error: null,
    });
    expect(r.notes).toEqual([]);
  });

  it("asked in the reader's own language: the prayer as it was downloaded, online and with the phone offline by then", async () => {
    for (const offlineBy of [false, true]) {
      const r = rig({
        answers: { own: ["never"] },
        local: new Set(urls(english())),
        saved: { own: list(english(), "en") },
        // Downloaded while it waited (as above).
        savedAt: { own: 110_000 },
      });
      void r.engine.start(OUR_FATHER, "Our Father", 1);
      await r.advance(110_000);
      r.net.offline = offlineBy;
      await r.advance(10_000);
      expect(r.said()).toEqual(["en-sign"]);
      expect(r.engine.state).toMatchObject({ state: "playing", otherVoice: false, error: null });
      expect(r.notes).toEqual([]);
    }
  });

  it("a copy with a clip not on the phone is not prayed: online it says no answer came", async () => {
    const own = list(english(), "en");
    const r = rig({
      answers: { la: ["never"] },
      // One line of it was never downloaded.
      local: new Set(urls(english()).filter((u) => !u.includes("/en-1a"))),
      saved: { own },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.advance(POLL_MAX_MS);
    expect(r.engine.state).toMatchObject({ state: "error", error: "noAnswer", note: null });
    expect(r.said()).toEqual([]);
  });

  it("online, a copy in the other voice is still not prayed (it would be said to be offline); offline by then, it is", async () => {
    const opts = () => ({
      answers: { la: ["never"] as Reply[] },
      local: new Set([...urls(english()), ...urls(latin())]),
      otherVoice: { la: list(latin(), "la"), own: list(english(), "en") },
    });
    const online = rig(opts());
    void online.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await online.advance(POLL_MAX_MS);
    expect(online.engine.state).toMatchObject({
      state: "error",
      error: "noAnswer",
      otherVoice: false,
    });
    expect(online.said()).toEqual([]);
    expect(online.notes).toEqual([]);
    const offline = rig(opts());
    void offline.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await offline.advance(110_000);
    offline.net.offline = true;
    await offline.advance(10_000);
    expect(offline.engine.state).toMatchObject({ state: "playing", otherVoice: true });
    expect(offline.said()).toEqual(["la-sign"]);
  });
});

// 1.5, round 4 (Pixel F10): online with the website silent, a prayer downloaded in the language and
// voice asked for was held two minutes by "Preparing the audio…" before it was prayed. Downloaded as
// it is asked for, it is prayed from the phone after a page's patience (PAGE_WAITS_MS: how long a
// page waits before it shows the phone's copy), with nothing more said. The two minutes stand only
// where no download matches what was asked for: the website may be making it.
describe("downloaded as it is asked for: a website that does not answer does not hold it (1.5, round 4)", () => {
  const ENGLISH = () => list(english(), "en");

  it("online, the website silent: the download is prayed after a page's patience, with nothing more said", async () => {
    const r = rig({
      answers: { own: ["never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    const started = r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS - 1);
    expect(r.engine.state).toMatchObject({ state: "preparing", busy: false });
    // Meanwhile the lock screen shows the prayer and the silence of the wait plays (round 2: a
    // phone locked at the press goes on, see below), after what was playing stopped.
    expect(r.log).toEqual(["stop", "lock Our Father", "silence"]);
    await r.advance(1);
    await started;
    expect(r.log).toEqual(["stop", "lock Our Father", "silence", "en-sign"]);
    expect(r.engine.state).toMatchObject({
      state: "playing",
      count: 7,
      otherVoice: false,
      error: null,
      note: null,
    });
    expect(r.states).toEqual(["preparing", "playing"]);
    expect(r.notes).toEqual([]);
    // One question, given up as the download began, and nothing asked again.
    expect(r.count("own")).toBe(1);
    expect(r.asked[0]!.signal?.aborted).toBe(true);
    await linesSaid(r, 3);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "en-sign"]);
    expect(r.count("own")).toBe(1);
  });

  it("the website's answer within that patience is prayed; the download only once it has gone by", async () => {
    const answered = rig({
      answers: { own: ["held"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void answered.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await answered.advance(PAGE_WAITS_MS - 1);
    answered.held[0]!.give({ ...list(longList(3), "en"), title: "Our Father" });
    await flush();
    await answered.advance(ANSWER_MAX_MS);
    expect(answered.said()).toEqual(["en-l0"]);
    expect(answered.states).toEqual(["preparing", "playing"]);
    expect(answered.engine.state).toMatchObject({ state: "playing", count: 6 });
    // A moment later, the download.
    const silent = rig({
      answers: { own: ["held"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void silent.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await silent.advance(PAGE_WAITS_MS);
    expect(silent.said()).toEqual(["en-sign"]);
    expect(silent.engine.state).toMatchObject({ state: "playing", count: 7 });
  });

  it("an answer that comes after the download began neither begins the prayer again nor doubles it", async () => {
    const r = rig({
      answers: { own: ["held"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS);
    expect(r.said()).toEqual(["en-sign"]);
    const log = [...r.log];
    r.held[0]!.give({ ...list(longList(3), "en"), title: "Our Father" });
    await flush();
    await r.advance(ANSWER_MAX_MS);
    expect(r.log).toEqual(log);
    expect(r.states).toEqual(["preparing", "playing"]);
    expect(r.engine.state).toMatchObject({ state: "playing", index: 0, count: 7 });
    expect(r.count("own")).toBe(1);
    // It goes on as it was downloaded.
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
  });

  it("a refusal that comes after the download began holds nothing: a chip asks at once", async () => {
    const r = rig({
      answers: { own: ["held"], la: [list(latin(), "la")] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS);
    expect(r.said()).toEqual(["en-sign"]);
    r.held[0]!.give(RATE_LIMITED(60));
    await flush();
    expect(r.engine.state).toMatchObject({ state: "playing", busy: false });
    await r.advance(1000);
    await r.follow("la");
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "la @5000"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "la-1a"]);
    expect(r.notes).toEqual([]);
  });

  it("the Latin asked for has a line that cannot be said: the reader's own, as downloaded, after the patience, and it says why", async () => {
    const r = rig({
      answers: { la: [list(withMissing(latin(), 2), "la")], own: ["never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS - 1);
    expect(r.engine.state).toMatchObject({ state: "preparing", note: null });
    await r.advance(1);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.langs()).toEqual(["la", "own"]);
    expect(r.notes).toEqual(["none la en"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it("paused while it prepares: nothing begins while paused, and after Resume the patience counts from its question", async () => {
    const r = rig({
      answers: { own: ["never", "never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(2000);
    r.engine.pause();
    await r.advance(10_000);
    expect(r.engine.state.state).toBe("paused");
    expect(r.said()).toEqual([]);
    r.engine.resume();
    await flush();
    await r.advance(PAGE_WAITS_MS - 1);
    expect(r.engine.state.state).toBe("preparing");
    expect(r.said()).toEqual([]);
    await r.advance(1);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.asked.map((a) => a.at)).toEqual([0, 12_000]);
    expect(r.states).toEqual(["preparing", "paused", "preparing", "playing"]);
    expect(r.notes).toEqual([]);
  });

  // Nothing waits on a JS timer alone once anything plays (engine.ts): behind the lock screen
  // Android fires none, and the player's updates end the patience as they end a poll. Round 2 (the
  // round-4 verifier, on the Pixel and probe VC): with the phone locked right after the press,
  // nothing played while the download waited its patience, so it began only when the phone woke
  // (16 s later on the Pixel). Now the silence of the wait plays and the lock screen shows the
  // prayer from the moment the download is found (the app still in front).
  it("locked right after the press: the download stands in at the player's first update after the patience", async () => {
    const r = rig({
      answers: { own: ["never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    expect(r.log).toEqual(["stop", "lock Our Father", "silence"]);
    await r.locked(PAGE_WAITS_MS - 1);
    expect(r.engine.state).toMatchObject({ state: "preparing", note: null });
    await r.locked(250);
    expect(r.engine.state).toMatchObject({ state: "playing", count: 7, note: null });
    expect(r.log).toEqual(["stop", "lock Our Father", "silence", "en-sign"]);
    expect(r.asked.map((a) => a.at)).toEqual([0]);
    expect(r.asked[0]!.signal?.aborted).toBe(true);
    expect(r.notes).toEqual([]);
    // It goes on there line by line (the pauses end on the player's updates too).
    await r.lineEnds();
    await r.locked(PRAYER + 250);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
  });

  it("paused while it prepares behind the lock screen: after the lock screen's play the silence plays again, and the patience ends there too", async () => {
    const r = rig({
      answers: { own: ["never", "never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.locked(1000);
    r.engine.pause();
    // Paused, nothing plays: no update comes, and nothing begins.
    await r.locked(5000);
    expect(r.engine.state.state).toBe("paused");
    expect(r.said()).toEqual([]);
    r.engine.resume();
    await flush();
    expect(r.log.at(-1)).toBe("silence");
    await r.locked(PAGE_WAITS_MS - 1);
    expect(r.engine.state.state).toBe("preparing");
    await r.locked(250);
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.asked.map((a) => a.at)).toEqual([0, 6000]);
    expect(r.states).toEqual(["preparing", "paused", "preparing", "playing"]);
  });

  it("only a download as asked stands in: asked in Latin, an English one waits the two minutes", async () => {
    const own = ENGLISH();
    const englishOnly = rig({
      answers: { la: ["never"] },
      local: new Set(urls(english())),
      saved: { own },
    });
    void englishOnly.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await englishOnly.advance(ANSWER_MAX_MS + PAGE_WAITS_MS);
    expect(englishOnly.engine.state).toMatchObject({ state: "preparing", note: null });
    expect(englishOnly.said()).toEqual([]);
    // One with a clip not on the phone, or one only in the other voice: neither stands in.
    const partial = rig({
      answers: { own: ["never"] },
      local: new Set(urls(english()).filter((u) => !u.includes("/en-1b"))),
      saved: { own },
    });
    const otherVoice = rig({
      answers: { own: ["never"] },
      local: new Set(urls(english())),
      otherVoice: { own },
    });
    for (const r of [partial, otherVoice]) {
      void r.engine.start(OUR_FATHER, "Our Father", 1);
      await flush();
      await r.advance(ANSWER_MAX_MS + PAGE_WAITS_MS);
      expect(r.engine.state.state).toBe("preparing");
      expect(r.said()).toEqual([]);
    }
    // Downloaded in Latin: prayed in Latin after a page's patience, with nothing to tell.
    const latinToo = rig({
      answers: { la: ["never"] },
      local: new Set([...urls(latin()), ...urls(english())]),
      saved: { la: list(latin(), "la"), own },
    });
    void latinToo.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await latinToo.advance(PAGE_WAITS_MS);
    expect(latinToo.said()).toEqual(["la-sign"]);
    expect(latinToo.engine.state).toMatchObject({
      state: "playing",
      chosen: "la",
      count: 9,
      note: null,
    });
    expect(latinToo.langs()).toEqual(["la"]);
    expect(latinToo.notes).toEqual([]);
  });
});

// 1.5, round 4, round 2 (the round-4 verifier): the download as it is asked for stood in only for
// the prayer's own questions, and only for a website that said nothing. A website that answers that
// its clips are being made (a newer text, its voice engine behind) held a whole download two
// minutes, then ended in "unavailable" (probe VF); a change of language to a downloaded Latin waited
// its two minutes with the website silent, then said no answer came (probes VA, VJ). The decision
// stands: the two minutes only where no download matches what was asked for.
/** The same lines in a newer text, whose clips the website is making (`?v=2`). */
const newer = (items: PlaylistItem[]): PlaylistItem[] =>
  items.map((i) =>
    i.type === "clip" ? { ...i, url: i.url.replace("?v=1", "?v=2"), ready: false } : i,
  );

describe("downloaded as it is asked for, round 2: being made, a change of language, a slow look (1.5, round 4)", () => {
  const ENGLISH = () => list(english(), "en");

  it("the website says its clips are being made (a newer text): the download as it was is prayed at once, with nothing more said", async () => {
    const r = rig({
      answers: { own: [list(newer(english()), "en")] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    expect(r.engine.state).toMatchObject({
      state: "playing",
      count: 7,
      error: null,
      note: null,
      busy: false,
    });
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.states).toEqual(["preparing", "playing"]);
    expect(r.notes).toEqual([]);
    await linesSaid(r, 3);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "en-sign"]);
    // One question: nothing is asked again.
    expect(r.count("own")).toBe(1);
    // A download with a clip not on the phone does not stand in: it waits for the clips, as before.
    const partial = rig({
      answers: { own: [list(newer(english()), "en")] },
      local: new Set(urls(english()).filter((u) => !u.includes("/en-1b"))),
      saved: { own: ENGLISH() },
    });
    void partial.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await partial.advance(2 * POLL_MS);
    expect(partial.engine.state).toMatchObject({ state: "preparing", busy: false });
    expect(partial.said()).toEqual([]);
    expect(partial.count("own")).toBe(3);
  });

  it("the whole website silent: the English download, then the Latin chip goes on in the Latin download a page's patience on, at a line's start, with no note", async () => {
    const own = list(longList(20), "en");
    const la = list(longList(20, "la"), "la");
    const r = rig({
      answers: { own: ["never"], la: ["never"] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { own, la },
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS);
    expect(r.said()).toEqual(["en-l0"]);
    await r.advance(500);
    await r.follow("la");
    // Its patience runs from 4.5 s to 8.5 s: the line begun at 6.6 s is still said in English.
    await r.advance(1000);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "en-l1"]);
    // The download stood in at 8.5 s: the next line is said in Latin, from the same place.
    await r.advance(2000);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "en-l1", "la-l2"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(r.notes).toEqual([]);
    // One question for Latin, given up as its download stood in, and none after it.
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "la @4500"]);
    expect(r.asked[1]!.signal?.aborted).toBe(true);
    await linesSaid(r, 5);
    expect(r.count("la")).toBe(1);
    expect(r.said().at(-1)).toMatch(/^la-l/);
  });

  it("a change of language goes on in its download only when it is whole: with a clip missing, the two minutes as before", async () => {
    const own = list(longList(80), "en");
    const la = list(longList(80, "la"), "la");
    const r = rig({
      answers: { own: [own], la: ["never"] },
      // One Latin line was never downloaded.
      local: new Set([...urls(own.items), ...urls(la.items).filter((u) => !u.includes("/la-l5?"))]),
      saved: { la },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, 4);
    expect(r.count("la")).toBe(1);
    await linesSaid(r, 60);
    expect(r.notes).toEqual(["noAnswer la en"]);
    expect(r.said().every((s) => s.startsWith("en-"))).toBe(true);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it("a change while the website says its Latin is being made (a newer text): the prayer goes on in the Latin download at the next line, with no word of waiting", async () => {
    const own = list(longList(20), "en");
    const la = list(longList(20, "la"), "la");
    const r = rig({
      answers: { own: [own], la: [list(newer(la.items), "la")] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { la },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    // The line being said goes on to its end; the next is said in Latin.
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "la-l1"]);
    expect(r.notes).toEqual([]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    // One question: nothing is asked again.
    await r.advance(POLL_MAX_MS);
    expect(r.count("la")).toBe(1);
  });

  it("a Latin download made before the prayer had Latin (its own words) is not gone on to while the website makes the Latin", async () => {
    const own = list(longList(20), "en");
    const r = rig({
      answers: {
        own: [own],
        la: [list(longList(20, "la", false), "la"), list(longList(20, "la"), "la")],
      },
      local: new Set(urls(own.items)),
      // Downloaded with Latin chosen when the prayer had no Latin: its copy is the prayer's own words.
      saved: { la: { ...own } },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["wait la en"]);
    await r.advance(POLL_MS);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "la-l1"]);
    expect(r.notes).toEqual(["wait la en", "now la la"]);
    expect(r.count("la")).toBe(2);
  });

  it("asked again by itself with the website silent: a Latin downloaded meanwhile stands in, and it says only that it now goes on in it", async () => {
    const la = list(longList(40, "la"), "la");
    const own = list(longList(40), "en");
    const r = rig({
      answers: { own: [own], la: [{ code: "unavailable", status: 503 }, "never"] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { la },
      savedAt: { la: 10_000 },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["none la en"]);
    await linesSaid(r, 20);
    expect(r.count("la")).toBe(2);
    expect(r.said().at(-1)).toMatch(/^la-l/);
    expect(r.notes).toEqual(["none la en", "now la la"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it("after a Latin download stood in, the chip back to the reader's own language asks for it at once, and the next line is in it", async () => {
    const r = rig({
      answers: { la: ["never"], own: [list(english(), "en")] },
      local: new Set([...urls(latin()), ...urls(english())]),
      saved: { la: list(latin(), "la") },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS);
    expect(r.said()).toEqual(["la-sign"]);
    await r.follow(null);
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["la @0", "own @4000"]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["la-sign", "en-1a"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: null, note: null });
  });

  it.each([
    [1000, PAGE_WAITS_MS],
    [5000, 5000],
  ])(
    "its download read slowly (%i ms): it stands in at %i ms, a page's patience after the question or as soon as it is read",
    async (delay, at) => {
      const r = rig({
        answers: { own: ["never"] },
        local: new Set(urls(english())),
        saved: { own: ENGLISH() },
        savedDelay: delay,
      });
      void r.engine.start(OUR_FATHER, "Our Father", 1);
      await flush();
      await r.advance(at - 1);
      expect(r.engine.state.state).toBe("preparing");
      expect(r.said()).toEqual([]);
      await r.advance(1);
      expect(r.said()).toEqual(["en-sign"]);
      expect(r.count("own")).toBe(1);
    },
  );

  it("a download read slowly, of a language no longer asked for, neither stands in nor cuts short the new question's wait", async () => {
    const r = rig({
      // English's question is never answered, and not given up by the network either.
      answers: { own: ["held"], la: ["never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
      savedDelay: 1000,
    });
    void r.engine.start(OUR_FATHER, "Our Father", 1);
    await flush();
    await r.advance(500);
    await r.follow("la");
    await r.advance(PAGE_WAITS_MS);
    expect(r.engine.state).toMatchObject({ state: "preparing", chosen: "la" });
    expect(r.said()).toEqual([]);
    // Latin's question keeps its deadline: asked again 20 s after it was asked.
    await r.advance(ANSWER_MAX_MS - PAGE_WAITS_MS);
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["own @0", "la @500", "la @20500"]);
    // Nothing played meanwhile for the English download.
    expect(r.log).toEqual(["stop"]);
  });
});

// 1.5, round 4, round 3 (the round-4 verifier on 4469e29a): offline later in the session, after the
// website had said a newer text was being made, a whole download was said not to be downloaded: the
// client gives the answer it kept last under the download's key, and that one's clips are not on the
// phone (on the Pixel and probe). The same with the website out of reach while the phone is online.
// And a download in another language than the one asked for stood in: a Latin downloaded before the
// prayer had Latin holds the prayer's own words, prayed at once while the website made its Latin
// (probe WA1), or taken for "nothing to change" while the website said nothing (probe WA2).
describe("downloaded as it is asked for, round 3: offline after being made, a download in other words (1.5, round 4)", () => {
  const ENGLISH = () => list(english(), "en");
  /** No answer could be had and the client kept no copy of one (src/api/client.ts throws). */
  const NO_COPY: Failure = { code: "offline", status: 0 };

  /** The website out of reach while the phone is online: no answer, the copy kept instead. */
  const OUT_OF_REACH = (copy: Playlist): Copy => ({ copy, why: { code: "offline", status: 0 } });

  it.each<[string, boolean, Reply]>([
    [
      "offline, the copy kept is the website's answer that a newer text was being made",
      true,
      list(newer(english()), "en"),
    ],
    ["offline, no copy of the answer was kept", true, NO_COPY],
    [
      "online with the website out of reach, the copy kept is that answer",
      false,
      OUT_OF_REACH(list(newer(english()), "en")),
    ],
  ])(
    "%s: the download as it was is prayed, with nothing more said",
    async (_how, offline, reply) => {
      const r = rig({
        answers: { own: [reply] },
        offline,
        local: new Set(urls(english())),
        saved: { own: ENGLISH() },
      });
      await r.engine.start(OUR_FATHER, "Our Father", 1);
      expect(r.engine.state).toMatchObject({
        state: "playing",
        count: 7,
        otherVoice: false,
        error: null,
        note: null,
      });
      expect(r.notes).toEqual([]);
      await linesSaid(r, 3);
      expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "en-sign"]);
      expect(r.count("own")).toBe(1);
      // A download with a clip not on the phone is not prayed: it says why, as before.
      const partial = rig({
        answers: { own: [reply] },
        offline,
        local: new Set(urls(english()).filter((u) => !u.includes("/en-1b"))),
        saved: { own: ENGLISH() },
      });
      await partial.engine.start(OUR_FATHER, "Our Father", 1);
      expect(partial.engine.state.state).toBe("error");
      expect(partial.said()).toEqual([]);
    },
  );

  it("offline or the website out of reach, a change to Latin whose answer kept is that a newer Latin was being made, or none at all: the prayer goes on in the Latin download at the next line, with no note", async () => {
    const own = list(longList(20), "en");
    const la = list(longList(20, "la"), "la");
    const beingMade = list(newer(la.items), "la");
    const cases: [boolean, Reply][] = [
      [true, beingMade],
      [true, NO_COPY],
      [false, OUT_OF_REACH(beingMade)],
    ];
    for (const [offline, reply] of cases) {
      const r = rig({
        answers: { own: [own], la: [reply] },
        local: new Set([...urls(own.items), ...urls(la.items)]),
        saved: { la },
      });
      await r.engine.start(OUR_FATHER, "Our Father", 1);
      r.net.offline = offline;
      await r.follow("la");
      await r.lineEnds();
      await r.advance(PRAYER);
      expect(r.said()).toEqual(["en-l0", "la-l1"]);
      expect(r.notes).toEqual([]);
      expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
      expect(r.count("la")).toBe(1);
    }
  });

  it("asked in Latin while the website makes its Latin: a Latin download of the prayer's own words (made before it had Latin) is not prayed, the Latin is once it is made; a Latin download is prayed at once", async () => {
    const r = rig({
      answers: { la: [list(latin(false), "la"), list(latin(false), "la"), list(latin(), "la")] },
      local: new Set(urls(english())),
      // Downloaded with Latin chosen when the prayer had no Latin: its Latin copy is its own words.
      saved: { la: ENGLISH() },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    expect(r.engine.state).toMatchObject({ state: "preparing", note: null });
    expect(r.said()).toEqual([]);
    await r.advance(2 * POLL_MS);
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["la @0", "la @2500", "la @5000"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", count: 9, note: null });
    expect(r.notes).toEqual([]);
    // Downloaded in Latin while the website makes a newer Latin text: prayed at once.
    const latinToo = rig({
      answers: { la: [list(newer(latin()), "la")] },
      local: new Set(urls(latin())),
      saved: { la: list(latin(), "la") },
    });
    await latinToo.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(latinToo.said()).toEqual(["la-sign"]);
    expect(latinToo.engine.state).toMatchObject({ state: "playing", count: 9, note: null });
    expect(latinToo.count("la")).toBe(1);
  });

  it("a change while the website makes the Latin: a Latin download of the prayer's own words in an older text is not gone on to either", async () => {
    const own = list(longList(20), "en");
    // Downloaded with Latin chosen before the prayer had Latin, and before its words were changed.
    const older = list(
      own.items.map((i) =>
        i.type === "clip" ? { ...i, url: i.url.replace("/clip/en-l", "/clip/en-o") } : i,
      ),
      "en",
    );
    const r = rig({
      answers: {
        own: [own],
        la: [list(longList(20, "la", false), "la"), list(longList(20, "la"), "la")],
      },
      local: new Set([...urls(own.items), ...urls(older.items)]),
      saved: { la: older },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toEqual(["wait la en"]);
    await r.advance(POLL_MS);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-l0", "la-l1"]);
    expect(r.notes).toEqual(["wait la en", "now la la"]);
    expect(r.count("la")).toBe(2);
  });

  it("the website silent about Latin, the Latin download only the prayer's own words: it does not stand in; Latin is asked for its two minutes, then it says no answer came, and asks again by itself later", async () => {
    const own = list(longList(90), "en");
    const r = rig({
      answers: { own: [own], la: ["never"] },
      local: new Set(urls(own.items)),
      saved: { la: { ...own } },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, 4);
    expect(r.notes).toEqual([]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    await linesSaid(r, 60);
    expect(r.notes).toEqual(["noAnswer la en"]);
    const at = r.asked.filter((a) => a.lang === "la").map((a) => a.at);
    expect(at).toEqual([0, 20_000, 40_000, 60_000, 80_000, 100_000]);
    await linesSaid(r, 20);
    expect(r.count("la")).toBe(7);
    expect(r.asked.at(-1)!.at).toBeGreaterThanOrEqual(120_000 + LANGUAGE_RETRY_MS);
    expect(r.said().every((s) => s.startsWith("en-"))).toBe(true);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
  });

  it("the chip back to the reader's own language, the prayer said in its own words for a Latin it does not have: its download stands in, nothing to change", async () => {
    const r = rig({
      answers: { la: [ENGLISH()], own: ["never"] },
      local: new Set(urls(english())),
      saved: { own: ENGLISH() },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.said()).toEqual(["en-sign"]);
    await r.follow(null);
    await r.advance(PAGE_WAITS_MS);
    expect(r.asked.map((a) => `${a.lang} @${a.at}`)).toEqual(["la @0", "own @0"]);
    expect(r.asked[1]!.signal?.aborted).toBe(true);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: null, note: null });
    await r.advance(POLL_MAX_MS + ANSWER_MAX_MS);
    expect(r.count("own")).toBe(1);
    expect(r.notes).toEqual([]);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["en-sign", "en-1a"]);
  });
});

// 1.5, round 5 (the round-4 verifier on 9c617940, probes PT1 to PT6 and PT11; iPhone F8 and F9). The
// language the download holds decides what it stands in for only where Latin or Greek was asked:
// in the reader's own language every download of the prayer is the prayer.
describe("round 5: a usable download prays promptly; the note stands as it was said (1.5, round 5)", () => {
  /** The reader's language (Spanish), gained by the prayer after it was downloaded (lang "en"). */
  const spanish = (items: PlaylistItem[], ready = true): PlaylistItem[] =>
    items.map((i) =>
      i.type === "clip" ? { ...i, url: i.url.replace("/clip/en-", "/clip/es-"), ready } : i,
    );

  it("PT1: the reader's own language, the website making a translation the download did not have: the download is prayed at once, one question, nothing said", async () => {
    const r = rig({
      answers: { own: [list(spanish(english(), false), "es")] },
      local: new Set(urls(english())),
      saved: { own: list(english(), "en") },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", count: 7, error: null, note: null });
    expect(r.said()).toEqual(["en-sign"]);
    await r.advance(POLL_MAX_MS + ANSWER_MAX_MS);
    await linesSaid(r, 3);
    expect(r.said()).toEqual(["en-sign", "en-1a", "en-1b", "en-sign"]);
    expect(r.count("own")).toBe(1);
    expect(r.notes).toEqual([]);
  });

  it("PT6: praying Latin, the chip back to the reader's own language while the website makes its translation: the next line is the own download's, one question, nothing said", async () => {
    const own = list(longList(40), "en");
    const la = list(longList(40, "la"), "la");
    const r = rig({
      answers: { la: [la], own: [list(spanish(longList(40), false), "es")] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { own },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await linesSaid(r, 2);
    await r.follow(null);
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.said()).toEqual(["la-l0", "la-l1", "la-l2", "en-l3"]);
    expect(r.notes).toEqual([]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: null, note: null });
    await linesSaid(r, 60);
    expect(r.count("own")).toBe(1);
    expect(
      r
        .said()
        .slice(3)
        .every((l) => l.startsWith("en-")),
    ).toBe(true);
  });

  it("guards: in Latin, a Latin download of the own words while the website makes its Latin is still not prayed at once; a Latin download is", async () => {
    // (Round 3's rule, which the own-language case above no longer follows.)
    const r = rig({
      answers: { la: [list(latin(false), "la"), list(latin(), "la")] },
      local: new Set(urls(english())),
      saved: { la: ENGLISH_LIST(), own: ENGLISH_LIST() },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    await r.advance(POLL_MS);
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.notes).toEqual([]);
  });

  it("a prayer with no Latin, downloaded with Latin chosen, while the website makes a newer text of it (its own words, lang and all): prayed at once; so is a novena's Latin download with words of its own (lang 'la', its Sign of the Cross added in Latin)", async () => {
    const r = rig({
      answers: { la: [list(newer(english()), "en")] },
      local: new Set(urls(english())),
      saved: { la: ENGLISH_LIST(), own: ENGLISH_LIST() },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.count("la")).toBe(1);
    // A novena asked in Latin always answers lang "la" (src/lib/pray-along/script.ts signLang), and
    // its Sign of the Cross is added in Latin unless the day's text writes it out itself
    // (wrapInSign). A download with that Latin Sign is not the reader's own words: it is prayed at
    // once. One that holds the own words word for word is not (round 6, RV1 below).
    const day = (items: PlaylistItem[]) => list([...latin().slice(0, 2), ...items.slice(2)], "la");
    const novena = rig({
      answers: { la: [day(newer(english()))] },
      local: new Set(urls(day(english()).items)),
      saved: { la: day(english()), own: ENGLISH_LIST() },
    });
    await novena.engine.start(
      { kind: "novena", slug: "divine-mercy", day: 1, chosen: "la" },
      "Day 1",
      1,
    );
    expect(novena.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(novena.said()).toEqual(["la-sign"]);
    expect(novena.count("la")).toBe(1);
  });

  it("PT2: two minutes of the Latin being made: the reader's own language is prayed in its place (its download), says why once, and Latin is asked again later by itself", async () => {
    const r = rig({
      answers: { la: [list(latin(false), "la")], own: ["never"] },
      local: new Set(urls(english())),
      saved: { la: ENGLISH_LIST(), own: ENGLISH_LIST() },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.advance(POLL_MAX_MS - POLL_MS);
    expect(r.engine.state.state).toBe("preparing");
    await r.advance(POLL_MS + PAGE_WAITS_MS);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", error: null });
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.notes).toEqual(["none la en"]);
    // Nothing downloaded and the website's own language ready: prayed from it, the same note.
    const site = rig({ answers: { la: [list(latin(false), "la")], own: [ENGLISH_LIST()] } });
    void site.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await site.advance(POLL_MAX_MS + 1);
    expect(site.engine.state).toMatchObject({ state: "playing", error: null });
    expect(site.notes).toEqual(["none la en"]);
    expect(site.count("own")).toBe(1);
  });

  it("PT3: asked in Latin, the website silent, the Latin download only the own words: prayed after a page's patience as the own language, the no-answer note said once, Latin asked again later by itself", async () => {
    const own = list(longList(120), "en");
    const r = rig({
      answers: { la: ["never"] },
      local: new Set(urls(own.items)),
      saved: { la: { ...own }, own },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(r.said()).toEqual(["en-l0"]);
    expect(r.notes).toEqual(["noAnswer la en"]);
    await linesSaid(r, Math.ceil((LANGUAGE_RETRY_MS + ANSWER_MAX_MS) / (1000 + PRAYER)) + 2);
    expect(r.count("la")).toBe(2);
    expect(r.notes).toEqual(["noAnswer la en"]);
    // A Latin download (its own Latin words): it stands in with nothing said, as in round 1.
    const la = list(longList(120, "la"), "la");
    const latinToo = rig({
      answers: { la: ["never"] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { la, own },
    });
    void latinToo.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await latinToo.advance(PAGE_WAITS_MS);
    expect(latinToo.said()).toEqual(["la-l0"]);
    expect(latinToo.notes).toEqual([]);
  });

  it("PT4: a change to Latin, the website out of reach, the copy kept the own-words Latin download: not 'nothing to change', the note said once, Latin asked again later", async () => {
    const own = list(longList(120), "en");
    const r = rig({
      answers: {
        own: [own],
        la: [
          { copy: { ...own }, why: { code: "offline", status: 0 } },
          list(longList(120, "la"), "la"),
        ],
      },
      local: new Set(urls(own.items)),
      saved: { la: { ...own } },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    // Offline words while the website is out of reach until the offline lane's silence() is merged.
    expect(r.notes).toHaveLength(1);
    expect(r.notes[0]).toMatch(/^(offline|noAnswer) la en$/);
    await linesSaid(r, 40);
    expect(r.count("la")).toBe(2);
    expect(r.said().at(-1)).toMatch(/^la-l/);
    expect(r.notes.at(-1)).toBe("now la la");
  });

  it("PT5: from Latin to a Greek download of the own words, the website silent: it does not stand in; the prayer goes on in Latin and says no answer came", async () => {
    const own = list(longList(120), "en");
    const la = list(longList(120, "la"), "la");
    const r = rig({
      answers: { la: [la], el: ["never"] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { el: { ...own }, own },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await r.follow("el");
    await linesSaid(r, 60);
    expect(r.said().every((l) => l.startsWith("la-"))).toBe(true);
    expect(r.notes).toEqual(["noAnswer el la"]);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "el" });
  });

  it("PT11: a change to Latin offline, Latin downloaded in both voices: this voice's download is gone on to first", async () => {
    const own = list(longList(20), "en");
    const la = list(longList(20, "la"), "la");
    const laOther = list(
      longList(20, "la").map((i) =>
        i.type === "clip" ? { ...i, url: i.url.replace("?v=1", "?v=m") } : i,
      ),
      "la",
    );
    const r = rig({
      answers: { own: [own], la: [list(newer(longList(20, "la")), "la")] },
      local: new Set([...urls(own.items), ...urls(la.items), ...urls(laOther.items)]),
      saved: { la },
      otherVoice: { la: laOther },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    r.net.offline = true;
    await r.follow("la");
    await r.lineEnds();
    await r.advance(PRAYER);
    expect(r.engine.state).toMatchObject({ state: "playing", otherVoice: false });
    expect(r.log.at(-1)).toBe("la-l1");
  });

  it("iPhone F8: after 'cannot be prayed aloud in Latin right now', a later time asked again that answers 'being made' leaves the name and note as they were said", async () => {
    const r = rig({
      answers: { own: [list(longList(200), "en")], la: [list(longList(200, "la", false), "la")] },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, Math.ceil(POLL_MAX_MS / (1000 + PRAYER)) + 1);
    expect(r.notes).toEqual(["wait la en", "none la en"]);
    const said = r.engine.state.note;
    const asked = r.count("la");
    await linesSaid(r, Math.ceil(LANGUAGE_RETRY_MS / (1000 + PRAYER)) + 2);
    expect(r.count("la")).toBe(asked + 1);
    expect(r.engine.state.note).toEqual(said);
    expect(r.standing).toEqual([null, "wait", "none"]);
  });

  it("iPhone F9: Latin chosen at the press or later, once English plays for want of it the name, the state and the note are the same; a Rosary set keeps its name", async () => {
    const set = "How to Pray the Holy Rosary, Joyful Mysteries";
    const guide = (items: PlaylistItem[], lang: string) => ({
      ...list(items, lang),
      title: "How to Pray the Holy Rosary",
    });
    const ROSARY: PrayAlongTarget = {
      kind: "guide",
      slug: "how-to-pray-the-rosary",
      set: "joyful",
    };
    const snapOf = (r: ReturnType<typeof rig>) => {
      const s = r.engine.state;
      return { title: s.title, state: s.state, chosen: s.chosen, note: s.note && s.note.kind };
    };
    const atPress = rig({
      answers: { la: [guide(longList(200, "la", false), "la")], own: [guide(longList(200), "en")] },
    });
    void atPress.engine.start({ ...ROSARY, chosen: "la" }, set, 1);
    await flush();
    expect(atPress.engine.state).toMatchObject({ title: set, state: "preparing" });
    await atPress.advance(POLL_MAX_MS + 1);
    const later = rig({
      answers: { own: [guide(longList(200), "en")], la: [guide(longList(200, "la", false), "la")] },
    });
    await later.engine.start(ROSARY, set, 1);
    await later.follow("la");
    await linesSaid(later, Math.ceil(POLL_MAX_MS / (1000 + PRAYER)) + 1);
    const expected = { title: set, state: "playing", chosen: "la", note: "none" };
    expect(snapOf(atPress)).toEqual(expected);
    expect(snapOf(later)).toEqual(expected);
    // The page's name stands only where it names more than the website's title.
    expect(nameOf({ title: "How to Pray the Holy Rosary" }, set)).toBe(set);
    expect(nameOf({ title: "Ave Maria" }, "Hail Mary")).toBe("Ave Maria");
    // Longer, but not the website's title with more: the website's title wins.
    expect(nameOf({ title: "Pater Noster" }, "The Lord's Prayer (Our Father)")).toBe(
      "Pater Noster",
    );
    expect(nameOf({ title: "" }, "Hail Mary")).toBe("Hail Mary");
  });
});

// 1.5, round 5 repair (the round-5 verifier on 87bb10d8: probes VR1, VR4, VR6 and VR7, and the PT3
// limit). Each fails on 87bb10d8 or on a mutant of it that the round-5 tests let through.
describe("round 5 repair: own words told apart, and an offline note put right (1.5, round 5 repair)", () => {
  /** Lines enough to cover `ms` of praying. */
  const lines = (ms: number) => Math.ceil(ms / (1000 + PRAYER)) + 2;

  it("VR1: Latin chosen offline, then online: the quiet retry answers 'being made', and the note no longer says the phone is offline (put right where it stands, not said again)", async () => {
    const own = list(longList(300), "en");
    const r = rig({
      answers: { own: [own], la: [list(longList(300, "la", false), "la")] },
      local: new Set(urls(own.items)),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    r.net.offline = true;
    await r.follow("la");
    expect(r.notes).toEqual(["offline la en"]);
    const n = r.engine.state.note!.n;
    r.net.offline = false;
    await linesSaid(r, 3);
    expect(r.count("la")).toBe(2);
    expect(r.engine.state.note).toMatchObject({ n, kind: "none", language: "la", current: "en" });
    expect(r.notes).toEqual(["offline la en"]);
    expect(r.standing).toEqual([null, "offline", "none"]);
    expect(r.said().every((l) => l.startsWith("en-"))).toBe(true);
  });

  it("VR1b: the same after 'no answer came': the website answers 'being made' at the retry, and the note says it cannot be had right now, never 'being prepared'", async () => {
    const own = list(longList(300), "en");
    const r = rig({
      answers: { own: [own], la: ["never"] },
      local: new Set(urls(own.items)),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, lines(POLL_MAX_MS + ANSWER_MAX_MS));
    expect(r.notes).toEqual(["noAnswer la en"]);
    // At the next time asked again by itself, the website answers that the Latin is being made.
    r.answers.la!.splice(0, r.answers.la!.length, list(longList(300, "la", false), "la"));
    await linesSaid(r, lines(LANGUAGE_RETRY_MS + ANSWER_MAX_MS));
    expect(r.engine.state.note).toMatchObject({ kind: "none", language: "la" });
    expect(r.notes).toEqual(["noAnswer la en"]);
    expect(r.standing).toEqual([null, "noAnswer", "none"]);
  });

  it("VR4: praying Latin after English (no own download), a change to a Greek copy of the own words, the website silent: it does not stand in (own words known only as said)", async () => {
    const own = list(longList(200), "en");
    const la = list(longList(200, "la"), "la");
    const r = rig({
      answers: { own: [own], la: [la], el: ["never"] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      // A Greek download made before the prayer had Greek, without a lang (an older copy): known
      // only by its words, as said in English at the start.
      saved: { el: { ...own, lang: "" } },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    await linesSaid(r, 3);
    expect(r.said().at(-1)).toMatch(/^la-/);
    await r.follow("el");
    await linesSaid(r, lines(POLL_MAX_MS + ANSWER_MAX_MS));
    expect(
      r
        .said()
        .slice(4)
        .every((l) => l.startsWith("la-")),
    ).toBe(true);
    expect(r.notes).toEqual(["noAnswer el la"]);
  });

  it("VR6: Latin at the press offline, the Latin download only the own words: prayed as the own language with the offline note", async () => {
    const own = list(longList(200), "en");
    const r = rig({
      answers: { la: [list(longList(200, "la"), "la")] },
      offline: true,
      local: new Set(urls(own.items)),
      saved: { la: { ...own }, own },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(r.said()).toEqual(["en-l0"]);
    expect(r.notes).toEqual(["offline la en"]);
  });

  it("VR7: a change to Latin, the website out of reach (no copy), the Latin download only the own words: not 'nothing to change'; a note, and Latin asked again later", async () => {
    const own = list(longList(200), "en");
    const r = rig({
      answers: {
        own: [own],
        la: [{ code: "offline", status: 0 }, list(longList(200, "la"), "la")],
      },
      local: new Set(urls(own.items)),
      saved: { la: { ...own } },
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    await r.follow("la");
    expect(r.notes).toHaveLength(1);
    expect(r.notes[0]).toMatch(/^(offline|noAnswer) la en$/);
    await linesSaid(r, lines(LANGUAGE_RETRY_MS + ANSWER_MAX_MS));
    expect(r.count("la")).toBe(2);
    expect(r.said().at(-1)).toMatch(/^la-/);
    expect(r.notes.at(-1)).toBe("now la la");
  });

  it("PT3 limit closed: asked in Latin, the website silent, nothing downloaded or said in the own words, a Latin download whose lang is English: prayed as the own language with the no-answer note, Latin asked again later", async () => {
    const own = list(longList(120), "en");
    const r = rig({
      answers: { la: ["never"] },
      local: new Set(urls(own.items)),
      saved: { la: { ...own } },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await flush();
    await r.advance(PAGE_WAITS_MS);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(r.said()).toEqual(["en-l0"]);
    expect(r.notes).toEqual(["noAnswer la en"]);
    await linesSaid(r, lines(LANGUAGE_RETRY_MS + ANSWER_MAX_MS));
    expect(r.count("la")).toBe(2);
    // Offline at the press: the same copy is prayed as the own language with the offline note.
    const off = rig({
      answers: { la: [list(longList(120, "la"), "la")] },
      offline: true,
      local: new Set(urls(own.items)),
      saved: { la: { ...own } },
    });
    await off.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    expect(off.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(off.notes).toEqual(["offline la en"]);
    // From Latin to Greek, the Greek download in English (lang "en"): it does not stand in either.
    const la = list(longList(120, "la"), "la");
    const toGreek = rig({
      answers: { la: [la], el: ["never"] },
      local: new Set([...urls(own.items), ...urls(la.items)]),
      saved: { el: { ...own } },
    });
    await toGreek.engine.start({ ...OUR_FATHER, chosen: "la" }, "Our Father", 1);
    await toGreek.follow("el");
    await linesSaid(toGreek, lines(POLL_MAX_MS + ANSWER_MAX_MS));
    expect(toGreek.said().every((l) => l.startsWith("la-"))).toBe(true);
    expect(toGreek.notes).toEqual(["noAnswer el la"]);
  });
});

describe("round 6: a note put right says nothing over the prayer; a novena's own words are no Latin (1.5, round 6)", () => {
  /** Lines enough to cover `ms` of praying. */
  const lines = (ms: number) => Math.ceil(ms / (1000 + PRAYER)) + 2;
  const NOVENA_DAY: PrayAlongTarget = { kind: "novena", slug: "st-joseph", day: 1 };

  it("VR1 heard: the offline note put right while the prayer plays keeps, for the screen reader, the words told; paused, they are put right too, and nothing is said", async () => {
    const own = list(longList(300), "en");
    const r = rig({
      answers: { own: [own], la: [list(longList(300, "la", false), "la")] },
      local: new Set(urls(own.items)),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    r.net.offline = true;
    await r.follow("la");
    const n = r.engine.state.note!.n;
    expect(r.engine.state.note!.named).toBeUndefined();
    r.net.offline = false;
    await linesSaid(r, 3);
    expect(r.engine.state.state).toBe("playing");
    expect(r.engine.state.note).toEqual({
      n,
      kind: "none",
      language: "la",
      current: "en",
      named: { kind: "offline", language: "la", current: "en" },
    });
    r.engine.pause();
    await flush();
    expect(r.engine.state.state).toBe("paused");
    expect(r.engine.state.note).toEqual({ n, kind: "none", language: "la", current: "en" });
    r.engine.resume();
    await flush();
    await linesSaid(r, lines(LANGUAGE_RETRY_MS + ANSWER_MAX_MS));
    expect(r.engine.state.note).toEqual({ n, kind: "none", language: "la", current: "en" });
    expect(r.notes).toEqual(["offline la en"]);
  });

  it("RV1: a novena day asked in Latin whose Latin download holds word for word the own words (lang 'la', as the website answers a day with no Latin that writes the Sign of the Cross out in English), the website now making its Latin: not prayed at once; the Latin once made", async () => {
    const r = rig({
      answers: { la: [list(latin(false), "la"), list(latin(), "la")] },
      local: new Set(urls(english())),
      saved: { la: list(english(), "la"), own: list(english(), "en") },
    });
    void r.engine.start({ ...NOVENA_DAY, chosen: "la" }, "Day 1", 1);
    await flush();
    expect(r.engine.state.state).toBe("preparing");
    expect(r.said()).toEqual([]);
    await r.advance(POLL_MS);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.count("la")).toBe(2);
  });

  it("RV1 change: praying the novena day in Greek, a change to Latin while the website makes its Latin, the Latin download the own words word for word: not gone on to; the Latin once made", async () => {
    const el = list(greek(), "el");
    const r = rig({
      answers: { el: [el], la: [list(latin(false), "la"), list(latin(), "la")] },
      local: new Set([...urls(english()), ...urls(greek())]),
      saved: { la: list(english(), "la"), own: list(english(), "en") },
    });
    await r.engine.start({ ...NOVENA_DAY, chosen: "el" }, "Day 1", 1);
    expect(r.said()).toEqual(["el-sign"]);
    await r.follow("la");
    expect(r.notes).toEqual(["wait la el"]);
    for (let i = 0; i < 4 && r.engine.state.state === "playing"; i++) {
      await r.advance(POLL_MS);
      await r.lineEnds();
      await r.advance(PRAYER);
    }
    expect(r.said().some((l) => l.startsWith("en-"))).toBe(false);
    expect(r.said().at(-1)).toMatch(/^la-/);
    expect(r.notes).toEqual(["wait la el", "now la la"]);
  });
});

/** The English Our Father, all ready. */
function ENGLISH_LIST(): Playlist {
  return list(english(), "en");
}

// 1.5, round 6 repair (the round-6 verifier on cb73d87d: probes V1, V1c, V3 and V4, mutants MT and
// MW). The Latin site's reader's own words are the Latin itself (the website's server.ts asks with
// readerLanguage = liturgicalReaderLanguage(pageLang), and resolvePrayerLanguage gives that reader
// the received Latin text with or without `chosen`), so a Latin download with their own words is
// the Latin: round 4's B holds for them. And the words the screen reader keeps after a quiet
// correction are pinned.
describe("round 6 repair: the Latin site's own words are the Latin; the words kept for the screen reader (1.5, round 6 repair)", () => {
  /** Lines enough to cover `ms` of praying. */
  const lines = (ms: number) => Math.ceil(ms / (1000 + PRAYER)) + 2;
  const NOVENA_DAY: PrayAlongTarget = { kind: "novena", slug: "st-joseph", day: 1 };
  /** The Latin being made anew (a newer text or voice): new clips, none of them made yet. */
  const madeAnew = () =>
    list(
      latin(false).map((i) =>
        i.type === "clip" ? { ...i, url: i.url.replace("?v=1", "?v=2") } : i,
      ),
      "la",
    );

  it("V1: the Latin site (own words the Latin), Latin chosen, the website making it anew: the Latin download is prayed at once, with no note", async () => {
    const r = rig({
      answers: { la: [madeAnew(), madeAnew()], own: [madeAnew()] },
      local: new Set(urls(latin())),
      saved: { la: list(latin(), "la"), own: list(latin(), "la") },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Pater Noster", 1);
    await flush();
    await flush();
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(r.said()).toEqual(["la-sign"]);
    expect(r.count("la")).toBe(1);
    await linesSaid(r, 3);
    expect(r.notes).toEqual([]);
    expect(r.said().every((l) => l.startsWith("la-"))).toBe(true);
  });

  it("V1c: the Latin site, praying Greek, a change to Latin while it is made anew: the Latin download is gone on to at the next line, with no note", async () => {
    const r = rig({
      answers: { el: [list(greek(), "el")], la: [madeAnew(), madeAnew()] },
      local: new Set([...urls(latin()), ...urls(greek())]),
      saved: { la: list(latin(), "la"), own: list(latin(), "la") },
    });
    await r.engine.start({ ...OUR_FATHER, chosen: "el" }, "Pater Noster", 1);
    expect(r.said()).toEqual(["el-sign"]);
    await r.follow("la");
    await linesSaid(r, 3);
    expect(r.notes).toEqual([]);
    expect(r.said()[0]).toBe("el-sign");
    expect(r.said().slice(1)).not.toHaveLength(0);
    expect(
      r
        .said()
        .slice(1)
        .every((l) => l.startsWith("la-")),
    ).toBe(true);
  });

  it("V7: the Latin site, Latin chosen, the website silent: after a page's patience the Latin download is prayed as the Latin, with no 'no answer' note", async () => {
    const r = rig({
      answers: { la: ["never", "never"], own: ["never"] },
      local: new Set(urls(latin())),
      saved: { la: list(latin(), "la"), own: list(latin(), "la") },
    });
    void r.engine.start({ ...OUR_FATHER, chosen: "la" }, "Pater Noster", 1);
    await r.advance(PAGE_WAITS_MS + 1000);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(r.said()[0]).toBe("la-sign");
    expect(r.notes).toEqual([]);
  });

  it("RK: a novena day's Latin download of the own English words, prayed offline as English: the note names English, and the Latin being made later is waited for, not gone on to in those words", async () => {
    const r = rig({
      offline: true,
      answers: {
        la: [list(latin(false), "la")],
        el: [list(greek(), "el")],
      },
      local: new Set([...urls(english()), ...urls(greek())]),
      saved: { la: list(english(), "la"), own: list(english(), "en") },
    });
    await r.engine.start({ ...NOVENA_DAY, chosen: "la" }, "Day 1", 1);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.notes).toEqual(["offline la en"]);
    r.net.offline = false;
    r.answers.la = ["never"];
    await r.follow("el");
    await linesSaid(r, 2);
    expect(r.said().at(-1)).toMatch(/^el-/);
    r.answers.la = [list(latin(false), "la"), list(latin(false), "la"), list(latin(false), "la")];
    const before = r.said().length;
    await r.follow("la");
    await linesSaid(r, 3);
    expect(
      r
        .said()
        .slice(before)
        .every((l) => l.startsWith("el-")),
    ).toBe(true);
    expect(r.notes.at(-1)).toBe("wait la el");
  });

  it("RK2: the same day's Latin download of the own English words, the website silent: after a page's patience it is prayed as English, and the note names English", async () => {
    const r = rig({
      answers: { la: ["never", "never"] },
      local: new Set(urls(english())),
      saved: { la: list(english(), "la"), own: list(english(), "en") },
    });
    void r.engine.start({ ...NOVENA_DAY, chosen: "la" }, "Day 1", 1);
    await r.advance(PAGE_WAITS_MS + 1000);
    expect(r.engine.state).toMatchObject({ state: "playing", chosen: "la" });
    expect(r.said()).toEqual(["en-sign"]);
    expect(r.notes).toEqual(["noAnswer la en"]);
  });

  it("V3: the offline note put right ('being made'), then a later retry gets no answer: the screen reader keeps the offline words told, and nothing more is said", async () => {
    const own = list(longList(400), "en");
    const making = () => list(longList(400, "la", false), "la");
    const r = rig({
      answers: { own: [own], la: [making(), making(), "never", "never", "never", "never"] },
      local: new Set(urls(own.items)),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    r.net.offline = true;
    await r.follow("la");
    r.net.offline = false;
    await linesSaid(r, 3);
    const told = { kind: "offline", language: "la", current: "en" };
    expect(r.engine.state.note).toMatchObject({ kind: "none", named: told });
    const seen: string[] = [];
    const span = lines(LANGUAGE_RETRY_MAX_MS + POLL_MAX_MS * 2 + ANSWER_MAX_MS);
    for (let i = 0; i < span && r.engine.state.state === "playing"; i++) {
      await linesSaid(r, 1);
      const n = r.engine.state.note!;
      expect(n.named).toEqual(told);
      if (seen.at(-1) !== n.kind) seen.push(n.kind);
    }
    expect(seen).toContain("noAnswer");
    expect(r.notes).toEqual(["offline la en"]);
  });

  it("V4: a line that cannot load after the note was put right: the words kept for the screen reader stay as told while it waits and after it goes on", async () => {
    const own = list(longList(300), "en");
    const r = rig({
      answers: { own: [own], la: [list(longList(300, "la", false), "la")] },
      local: new Set(urls(own.items)),
    });
    await r.engine.start(OUR_FATHER, "Our Father", 1);
    r.net.offline = true;
    await r.follow("la");
    r.net.offline = false;
    await linesSaid(r, 3);
    const told = { kind: "offline", language: "la", current: "en" };
    expect(r.engine.state.note).toMatchObject({ kind: "none", named: told });
    await r.lineFails();
    expect(r.engine.state.state).toBe("waiting");
    expect(r.engine.state.note!.named).toEqual(told);
    await r.advance(RETRY_MS);
    expect(r.engine.state.state).toBe("playing");
    expect(r.engine.state.note!.named).toEqual(told);
    expect(r.notes).toEqual(["offline la en"]);
  });
});
