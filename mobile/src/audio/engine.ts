/**
 * Pray along (docs/api-v1.md §4.11): one player for the whole app.
 *
 * - Starting a prayer stops any other.
 * - Never a partial prayer: a playlist with a missing line does not play, and a playlist is
 *   started only once every clip is ready (polled every 2.5 s, at most 120 s), and, offline,
 *   only when every clip is on the phone. While it waits for clips being made, silence plays
 *   and the lock screen shows the prayer, so a locked phone keeps asking. An answer that has
 *   not come after 20 s is asked for again within those two minutes, then the prayer says it
 *   is offline: behind the lock screen a request that failed waits for its next try on a JS
 *   timer, which never fires there.
 * - Pauses are honoured exactly (the 3,000 ms intention pause included). During a pause a
 *   silent clip plays, so the phone keeps the app awake behind the lock screen.
 * - Refused because too many ask at once (a parish hall that prays together), it asks again by
 *   itself as soon as it may (src/api/again.ts), within the two minutes too, and says so. The
 *   phone's copy of the playlist, when every clip of it is made, is prayed at once instead.
 * - A clip that stops loading (network lost) is tried again every 3 s for up to 2 minutes,
 *   from where it stopped (a second before, so the cut word is heard whole), with silence
 *   playing meanwhile, then the prayer says it could not continue. A clip paused while it
 *   waits, or one that stops loading while paused, is tried again when resumed, from the
 *   lock screen too.
 * - A pause the app did not make (the lock screen, headphones, a call, another app's sound)
 *   holds the prayer where it is, while preparing too; only Stop ends a prayer. The player,
 *   paused already, is left as it is: Android plays it again by itself when a call ends, and
 *   the prayer goes on with it.
 * - Nothing waits on a JS timer alone. Android runs none while the app is not in front (the
 *   screen locked, or another app open): React Native fires them on screen frames. So every
 *   wait (a pause's end, the next try, the next poll, an answer) also ends at the first
 *   update from the native player after its moment, and whichever comes first acts, once.
 *   Those updates keep coming behind the lock screen while anything plays, which is why
 *   silence plays whenever the prayer waits; there a pause ends within one update (a tenth
 *   of a second on Android) of its exact length. Time is read from a clock that only moves
 *   forward, so setting the phone's time changes no pause.
 * - Offline, a prayer downloaded in the other voice plays in that voice (and says so)
 *   rather than not at all; one downloaded only in the reader's own language, not in the Latin or
 *   Greek asked for, plays in that language (and says so).
 * - The prayer language (1.5, follow): the reader's Latin or Greek is asked for with the prayer
 *   (`chosen`). Changed while it is prayed (the chips), the prayer goes on in the new language at
 *   the same part (parts.ts), and until that is ready it goes on in the words it was saying:
 *   never in silence, never through preparing, finished or idle (the streak watches those), and
 *   with the same title, lock screen and controls.
 * - States are spoken: preparing, praying, paused, finished, stopped, error.
 */
import { againInMs } from "@/api/again";
import type { ApiError } from "@/api/errors";
import { withChosen } from "./chosen";
import { followFrom, missingFrom, readyFrom, scriptSignature } from "./parts";

export type PlaylistItem =
  /** `part`: the part of the prayer the clip belongs to (the website's, 1.5; parts.ts). */
  | { type: "clip"; url: string; ready: boolean; missing?: boolean; part?: number }
  | { type: "pause"; ms: number; reason?: string };

export type Playlist = {
  title: string;
  album: string | null;
  lang: string;
  voice: "female" | "male";
  rate: number;
  total: number;
  ready: number;
  missing: number;
  items: PlaylistItem[];
};

export type PrayAlongTarget = {
  kind: "prayer" | "novena" | "rosary" | "guide";
  slug?: string;
  day?: number;
  set?: string;
  /**
   * The reader's prayer language (la or el) the prayer is asked in; none: the reader's own. Not
   * part of the prayer's key: the same prayer in another language is the same prayer.
   */
  chosen?: string;
};

export type PlayerState =
  "idle" | "preparing" | "playing" | "paused" | "waiting" | "finished" | "stopped" | "error";

export type PlayerError = "missing" | "unavailable" | "offline" | "busy" | "failed";

/** Why the website's answer could not be had (an ApiError). */
type NoAnswer = Partial<Pick<ApiError, "code" | "status" | "retryAfter">>;

/** A playlist; with `why`, the phone's copy of it in place of the website's answer. */
type Loaded = { playlist: Playlist; why?: NoAnswer };

export interface AudioBackend {
  /**
   * Loads and plays `uri` at `rate` from `fromSec` seconds (0: the start); `onEnded` when it
   * finishes, `onError` when it cannot.
   */
  playClip(uri: string, rate: number, fromSec?: number): void;
  /** How far into the current clip playback has got, in seconds (0 when unknown). */
  position(): number;
  /** Plays looped silence (a pause item, or while the prayer waits). */
  playSilence(): void;
  /**
   * Puts looped silence in place of a clip that failed while paused, without playing it, so
   * the lock screen's play has something to play (a failed clip does not play).
   */
  cueSilence(): void;
  pause(): void;
  resume(): void;
  setRate(rate: number): void;
  stop(): void;
  /**
   * Stops and, on Android, gives up the player with the media session it has there: a press of
   * play on headphones with nothing to pray would leave that session standing, empty and paused.
   */
  quit(): void;
  lockScreen(meta: { title: string; album: string | null } | null): void;
  onEnded(cb: () => void): void;
  onError(cb: () => void): void;
  /** A play/pause from the lock screen, headphones or an interruption. */
  onRemote(cb: (playing: boolean) => void): void;
  /**
   * Every update from the native player: several a second while anything plays (the
   * silence included), also behind the lock screen, where Android runs no JS timers.
   */
  onTick(cb: () => void): void;
}

export interface PlaylistSource {
  /**
   * The playlist for a target, or throws why there is none. `signal` is aborted once the
   * prayer no longer waits for this answer (paused, stopped, or too late).
   */
  load(target: PrayAlongTarget, signal?: AbortSignal): Promise<Loaded>;
  /** A local file for a clip when it was downloaded, else null. */
  localClip(url: string): string | null;
  isOffline(): boolean;
  /**
   * Offline only: the same playlist downloaded in the other voice (the voice was changed
   * after downloading), or null.
   */
  otherVoice?(target: PrayAlongTarget): Promise<Playlist | null>;
  /**
   * Offline only: the playlist downloaded in the chosen voice, or null. Asked for the reader's
   * own language when the Latin or Greek asked for was not downloaded (1.5).
   */
  saved?(target: PrayAlongTarget): Promise<Playlist | null>;
}

export type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

export const POLL_MS = 2500;
export const POLL_MAX_MS = 120_000;
/**
 * How long an answer about the playlist is waited for before it is asked for again. Behind
 * the lock screen on Android a request that failed waits for its next try on a JS timer,
 * which does not fire there, so its answer would not come until the phone was unlocked.
 */
export const ANSWER_MAX_MS = 20_000;
export const RETRY_MS = 3000;
export const RETRY_MAX_MS = 120_000;

/**
 * Milliseconds on a clock that only moves forward (performance.now(); Date.now() where there
 * is none): setting the phone's time neither cuts short nor stretches a pause or a wait.
 */
export function monotonicNow(): number {
  const perf = globalThis.performance;
  return perf && typeof perf.now === "function" ? perf.now() : Date.now();
}

/**
 * The prayer's key: which prayer it is, whatever language it is said in (`chosen` is left out, so a
 * change of the chips keeps it the same prayer for its page, Now praying and Magic Tap).
 */
export function targetKey(t: PrayAlongTarget): string {
  return [t.kind, t.slug ?? "", t.day ?? "", t.set ?? ""].join("|");
}

/** Pure and tested: why a playlist cannot be prayed now, or null when it can. */
export function playlistProblem(
  p: Playlist,
  localClip: (url: string) => string | null,
  offline: boolean,
): PlayerError | "notReady" | null {
  const clips = p.items.filter(
    (i): i is Extract<PlaylistItem, { type: "clip" }> => i.type === "clip",
  );
  if (!clips.length) return "unavailable";
  if (p.missing > 0 || clips.some((c) => c.missing)) return "missing";
  if (offline) return clips.every((c) => localClip(c.url)) ? null : "offline";
  if (clips.some((c) => !c.ready && !localClip(c.url))) return "notReady";
  return null;
}

/**
 * What the reader is told of the prayer's language (1.5): the language asked for is being prepared
 * and the prayer goes on in the one it is said in meanwhile (wait); it now goes on in it (now,
 * after a wait); it cannot be had (none); or offline, it is not on the phone (offline).
 */
export type LanguageNoteKind = "wait" | "now" | "none" | "offline";

export type LanguageNote = {
  /** Counts the notes: each is said once. */
  n: number;
  kind: LanguageNoteKind;
  /** The language asked for (la, el, …; null: the reader's own). */
  language: string | null;
  /** The language the prayer is said in meanwhile or instead (null: the reader's own). */
  current: string | null;
};

export type Snapshot = {
  key: string | null;
  title: string;
  state: PlayerState;
  error: PlayerError | null;
  index: number;
  count: number;
  rate: number;
  /** Playing, offline, in the voice it was downloaded in rather than the chosen one. */
  otherVoice: boolean;
  /** Preparing, and refused because too many ask at once: it asks again by itself. */
  busy: boolean;
  /** The prayer language it is asked in (la, el; null: the reader's own), as the chips stand. */
  chosen: string | null;
  /** The latest word about the prayer's language, or null (nothing to tell). */
  note: LanguageNote | null;
};

/** A clip tried again starts this much before where it stopped (the cut word is heard whole). */
export const RESUME_BACK_SEC = 1;

/** A moment the prayer waits for (a pause's end, the next try, the next poll) and what follows. */
type Due = { at: number; act: () => void; timer: unknown };

/**
 * Whose moment it is: the prayer's own (a pause, a retry, preparing's next question), or a change
 * of its language's (its next question, its answer's deadline), which waits while the prayer goes
 * on through its pauses.
 */
type Slot = "prayer" | "change";

type Lock = { title: string; album: string | null };

/** A prayer being prepared: what start() was asked for, and where its asking stands. */
type Prep = {
  target: PrayAlongTarget;
  title: string;
  /** When its two minutes of asking began (again at each resume). */
  since: number;
  /** Counts the questions asked: the answer to an earlier one does nothing. */
  asked: number;
  /** Gives up the question being asked (null: none is). */
  abort: AbortController | null;
  /** What the lock screen shows meanwhile (null: no answer has said the clips are being made). */
  lock: Lock | null;
  /** The silence of the wait plays. */
  silence: boolean;
  /** Ends start()'s promise. */
  done: () => void;
};

type Answer = { loaded: Loaded } | { error: unknown } | { late: true };

/**
 * A change of the prayer's language under way (follow): the prayer goes on in the words it is
 * saying until the new ones are ready, then in them from the part it has reached.
 */
type Change = {
  /** The language asked for (undefined: the reader's own). */
  chosen: string | undefined;
  target: PrayAlongTarget;
  /** When its two minutes of asking began. */
  since: number;
  /** Counts the questions asked: the answer to an earlier one does nothing. */
  asked: number;
  /** Gives up the question being asked (null: none is). */
  abort: AbortController | null;
  /** The reader has been told the new language is being prepared (once). */
  toldWait: boolean;
  /** The new words, ready: the prayer goes on in them at the end of the line being said. */
  ready: { playlist: Playlist; otherVoice: boolean } | null;
};

export class PrayAlongEngine {
  private snap: Snapshot = {
    key: null,
    title: "",
    state: "idle",
    error: null,
    index: 0,
    count: 0,
    rate: 1,
    otherVoice: false,
    busy: false,
    chosen: null,
    note: null,
  };
  private items: PlaylistItem[] = [];
  private album: string | null = null;
  /** The prayer being prayed, as start() was asked for it (null: none). */
  private target: PrayAlongTarget | null = null;
  /** The language its words are in, as asked for (undefined: the reader's own). */
  private itemsIn: string | undefined = undefined;
  /** The language its words are said in (the playlist's own), or null. */
  private itemsLang: string | null = null;
  /** A change of its language under way, or null. */
  private change: Change | null = null;
  /** Counts what the reader is told of the language (LanguageNote.n). */
  private notes = 0;
  private run = 0;
  /** The one moment the prayer waits for now, or null. */
  private due: Due | null = null;
  /** The one moment a change of its language waits for now, or null. */
  private changeDue: Due | null = null;
  private pauseLeft = 0;
  private pauseStarted = 0;
  private retryUntil = 0;
  /** Where the current clip is played from when it is tried again (seconds). */
  private resumeAt = 0;
  /** Paused after the current clip stopped loading: resuming plays it again. */
  private reload = false;
  /** The prayer being prepared (paused while preparing included), or null. */
  private prep: Prep | null = null;
  /** The title and album the lock screen was last given (null: nothing). */
  private shown: string | null = null;
  private listeners = new Set<(s: Snapshot) => void>();

  constructor(
    private readonly backend: AudioBackend,
    private readonly source: PlaylistSource,
    private readonly clock: Clock = {
      now: monotonicNow,
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
    },
  ) {
    backend.onEnded(() => this.next());
    backend.onError(() => this.clipFailed());
    backend.onRemote((playing) => this.remote(playing));
    backend.onTick(() => this.tick());
  }

  get state(): Snapshot {
    return this.snap;
  }

  subscribe(fn: (s: Snapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const fn of this.listeners) fn(this.snap);
  }

  /**
   * Waits `ms`, then runs `act`, once: on the JS timer (the app in front) or on the first
   * update from the native player after the moment (behind the lock screen, where Android
   * fires no JS timers), whichever comes first. Waiting for something else in the same slot
   * cancels it.
   */
  private after(ms: number, act: () => void, slot: Slot = "prayer"): Due {
    this.cancelDue(slot);
    const due: Due = { at: this.clock.now() + ms, act, timer: null };
    if (slot === "change") this.changeDue = due;
    else this.due = due;
    due.timer = this.clock.setTimeout(() => this.fire(due), ms);
    return due;
  }

  private fire(due: Due) {
    if (this.due === due) this.due = null;
    else if (this.changeDue === due) this.changeDue = null;
    else return;
    this.clock.clearTimeout(due.timer);
    due.act();
  }

  private cancelDue(slot: Slot = "prayer") {
    const due = slot === "change" ? this.changeDue : this.due;
    if (due) this.clock.clearTimeout(due.timer);
    if (slot === "change") this.changeDue = null;
    else this.due = null;
  }

  /** An update from the native player: a moment waited for may have passed. */
  private tick() {
    const due = this.due;
    if (due && this.clock.now() >= due.at) this.fire(due);
    const change = this.changeDue;
    if (change && this.clock.now() >= change.at) this.fire(change);
  }

  /**
   * Asks for `target`'s playlist: its answer, why there is none, or late once ANSWER_MAX_MS have
   * gone by without one (the wait ends behind the lock screen too, see after()).
   */
  private loadWithin(
    target: PrayAlongTarget,
    abort: AbortController | null,
    slot: Slot,
  ): Promise<Answer> {
    return new Promise<Answer>((resolve) => {
      let deadline: Due | null = null;
      let settled = false;
      const settle = (a: Answer) => {
        if (settled) return;
        settled = true;
        if (deadline && (slot === "change" ? this.changeDue : this.due) === deadline) {
          this.cancelDue(slot);
        }
        resolve(a);
      };
      deadline = this.after(ANSWER_MAX_MS, () => settle({ late: true }), slot);
      let loading: Promise<Loaded>;
      try {
        loading = this.source.load(target, abort?.signal);
      } catch (error) {
        loading = Promise.reject(error);
      }
      loading.then(
        (loaded) => settle({ loaded }),
        (error: unknown) => settle({ error }),
      );
    });
  }

  /** Tells the reader about the prayer's language (LanguageNote), once. */
  private tell(kind: LanguageNoteKind, language: string | null, current = this.itemsLang) {
    this.set({ note: { n: ++this.notes, kind, language, current } });
  }

  /**
   * A play or pause the app did not make: the lock screen, headphones, a call, another app's
   * sound. Its pause holds the prayer where it is, while preparing too (only Stop ends a
   * prayer), and leaves the player as it is, paused already: pausing it again would undo what
   * makes Android play it again by itself when a call ends, which brings the prayer back here.
   */
  private remote(playing: boolean) {
    const state = this.snap.state;
    if (playing) {
      if (state === "paused") this.resume();
      // Nothing is being prayed (headphones' play after it ended): the player stays quiet.
      else if (state === "finished" || state === "stopped" || state === "error") {
        this.backend.quit();
      }
    } else this.hold();
  }

  /** Sets what the lock screen shows (null: nothing), unless it shows that already. */
  private showLock(meta: Lock | null) {
    const key = meta && JSON.stringify([meta.title, meta.album]);
    if (key === this.shown) return;
    this.shown = key;
    this.backend.lockScreen(meta);
  }

  /**
   * Prepares and plays a prayer, in the language `target.chosen` asks for (none: the reader's
   * own); the promise ends when preparing does (begun, failed, stopped).
   */
  start(target: PrayAlongTarget, title: string, rate: number): Promise<void> {
    this.halt();
    this.target = target;
    return new Promise<void>((done) => {
      this.prep = {
        target,
        title,
        since: this.clock.now(),
        asked: 0,
        abort: null,
        lock: null,
        silence: false,
        done,
      };
      this.set({
        key: targetKey(target),
        title,
        state: "preparing",
        error: null,
        index: 0,
        count: 0,
        rate,
        otherVoice: false,
        busy: false,
        chosen: target.chosen ?? null,
        note: null,
      });
      void this.ask();
    });
  }

  /**
   * Asks for the playlist once and acts on the answer: begins, waits and asks again (clips are
   * being made, or too many ask), or says why it cannot. An answer not here after ANSWER_MAX_MS
   * is given up and asked for again, within the two minutes (the wait for it ends behind the
   * lock screen too, see after()), then the prayer is offline.
   */
  private async ask(): Promise<void> {
    const prep = this.prep;
    if (!prep || this.snap.state !== "preparing") return;
    const asked = ++prep.asked;
    const live = () =>
      this.prep === prep && prep.asked === asked && this.snap.state === "preparing";
    const abort = typeof AbortController === "function" ? new AbortController() : null;
    prep.abort = abort;
    const answer = await this.loadWithin(prep.target, abort, "prayer");
    if (!live()) return;
    prep.abort = null;
    if ("late" in answer) {
      abort?.abort();
      if (this.clock.now() - prep.since < POLL_MAX_MS) return this.ask();
      return this.cannot(prep, live, { code: "offline" });
    }
    if ("error" in answer) return this.cannot(prep, live, (answer.error ?? {}) as NoAnswer);
    const { playlist: p, why } = answer.loaded;
    const offline = this.source.isOffline() || why?.code === "offline";
    const problem = playlistProblem(p, (u) => this.source.localClip(u), offline);
    if (problem === null) return this.begin(p, prep.title, false, prep.target.chosen);
    if (problem === "offline" && (await this.playDownloaded(prep, live))) return;
    if (!live()) return;
    if (problem !== "notReady") return this.fail(problem);
    // Clips are being made.
    prep.lock = { title: p.title || prep.title, album: p.album };
    if (why?.code === "rate_limited") return this.refused(prep, why);
    if (!this.askIn(prep, POLL_MS, false)) this.fail("unavailable");
  }

  /**
   * Asks again in `ms`, unless the two minutes are over by then (false). The lock screen shows
   * the prayer and silence plays meanwhile, so a locked phone keeps the app awake, and asking
   * again (see after()). `busy`: what it waits for is its turn.
   */
  private askIn(prep: Prep, ms: number, busy: boolean): boolean {
    if (this.clock.now() - prep.since + ms > POLL_MAX_MS) return false;
    prep.lock ??= { title: prep.title, album: null };
    this.showLock(prep.lock);
    if (!prep.silence) {
      prep.silence = true;
      this.backend.playSilence();
    }
    if (this.snap.busy !== busy) this.set({ busy });
    this.after(ms, () => void this.ask());
    return true;
  }

  /** Too many ask at once: its turn comes by itself when that is soon, else the reader waits. */
  private refused(prep: Prep, why: NoAnswer) {
    const ms = againInMs(why);
    if (ms === null || !this.askIn(prep, ms, true)) this.fail("busy");
  }

  /** No playlist came: offline, a copy downloaded otherwise plays (playDownloaded); else why not. */
  private async cannot(prep: Prep, live: () => boolean, why: NoAnswer) {
    const { status, code } = why;
    if (code === "rate_limited") return this.refused(prep, why);
    if (code === "offline" && (await this.playDownloaded(prep, live))) return;
    if (!live()) return;
    this.fail(status === 404 ? "unavailable" : code === "offline" ? "offline" : "failed");
  }

  /** Preparing is over (begun, failed, stopped): its question is given up, start() returns. */
  private endPrep() {
    const prep = this.prep;
    if (!prep) return;
    this.prep = null;
    prep.abort?.abort();
    prep.done();
  }

  /** `itemsIn`: the language the playlist was asked in (undefined: the reader's own). */
  private begin(p: Playlist, title: string, otherVoice: boolean, itemsIn: string | undefined) {
    this.endPrep();
    this.items = p.items;
    this.itemsIn = itemsIn;
    this.itemsLang = p.lang || null;
    this.album = p.album;
    this.resumeAt = 0;
    this.set({
      title: p.title || title,
      count: p.items.length,
      index: 0,
      state: "playing",
      otherVoice,
      busy: false,
    });
    this.showLock({ title: p.title || title, album: p.album });
    this.play();
  }

  /**
   * Offline: plays a copy on the phone in place of the one asked for, when every clip of it is
   * there: in the other voice (downloaded before the voice was changed); then, asked in Latin or
   * Greek, in the reader's own language (downloaded before they were chosen), in this voice or the
   * other, and says so.
   */
  private async playDownloaded(prep: Prep, live: () => boolean): Promise<boolean> {
    const { target } = prep;
    const own = target.chosen ? withChosen(target, undefined) : null;
    const copies: { copy: () => Promise<Playlist | null> | undefined; otherVoice: boolean }[] = [
      { copy: () => this.source.otherVoice?.(target), otherVoice: true },
    ];
    if (own) {
      copies.push(
        { copy: () => this.source.saved?.(own), otherVoice: false },
        { copy: () => this.source.otherVoice?.(own), otherVoice: true },
      );
    }
    for (const [i, { copy, otherVoice }] of copies.entries()) {
      let p: Playlist | null = null;
      try {
        p = (await copy()) ?? null;
      } catch {
        p = null;
      }
      if (!live()) return false;
      if (!p || playlistProblem(p, (u) => this.source.localClip(u), true) !== null) continue;
      const inOwnLanguage = i > 0;
      this.begin(p, prep.title, otherVoice, inOwnLanguage ? undefined : target.chosen);
      if (inOwnLanguage) this.tell("offline", target.chosen ?? null);
      return true;
    }
    return false;
  }

  private fail(error: PlayerError) {
    this.endPrep();
    this.endChange();
    this.cancelDue();
    this.backend.stop();
    this.showLock(null);
    this.set({ state: "error", error, busy: false, note: null });
  }

  private play() {
    const item = this.items[this.snap.index];
    if (!item) {
      // The end: a change of its language still waited for has nothing left to change.
      this.endChange();
      this.backend.stop();
      this.showLock(null);
      this.set({ state: "finished", note: null });
      return;
    }
    if (item.type === "pause") {
      this.pauseLeft = item.ms;
      this.runPause();
      return;
    }
    const uri = this.source.localClip(item.url) ?? item.url;
    this.backend.playClip(uri, this.snap.rate, this.resumeAt);
  }

  private runPause() {
    this.backend.playSilence();
    this.pauseStarted = this.clock.now();
    const run = this.run;
    this.after(this.pauseLeft, () => {
      if (run !== this.run || this.snap.state !== "playing") return;
      this.pauseLeft = 0;
      this.next();
    });
  }

  private next() {
    if (this.snap.state !== "playing" && this.snap.state !== "waiting") return;
    const index = this.snap.index + 1;
    // The new language's words are ready: they begin with the next line, after the pause before
    // it (the prayer's end stays its end).
    if (this.change?.ready && this.items[index]?.type === "clip") return this.switchTo(index);
    this.cancelDue();
    this.retryUntil = 0;
    this.resumeAt = 0;
    this.set({ index, state: "playing" });
    this.play();
  }

  /** From where the clip stopped; a retry that never got further keeps the earlier place. */
  private keepPlace() {
    const at = this.backend.position();
    if (at > this.resumeAt + RESUME_BACK_SEC) this.resumeAt = at - RESUME_BACK_SEC;
  }

  private clipFailed() {
    const state = this.snap.state;
    if (state === "paused") {
      // It stopped loading while paused: resuming plays it again from where it stopped.
      // Silence takes its place in the player, not playing, so the lock screen's play has
      // something to play (a failed clip does not), and the prayer resumes with it.
      if (this.items[this.snap.index]?.type === "clip") {
        this.keepPlace();
        this.reload = true;
        this.backend.cueSilence();
      }
      return;
    }
    if (state !== "playing" && state !== "waiting") return;
    // The new language's words are ready: the line that could not load is said in them.
    if (this.change?.ready) return this.switchTo(this.snap.index);
    const now = this.clock.now();
    if (!this.retryUntil) this.retryUntil = now + RETRY_MAX_MS;
    if (now >= this.retryUntil) return this.fail("failed");
    this.keepPlace();
    this.set({ state: "waiting" });
    // Silence meanwhile: the lock screen goes on showing the prayer, and the player's
    // updates keep coming, so the next try happens behind the lock screen too.
    this.backend.playSilence();
    const run = this.run;
    this.after(RETRY_MS, () => {
      if (run !== this.run || this.snap.state !== "waiting") return;
      this.set({ state: "playing" });
      this.play();
    });
  }

  /**
   * Holds the prayer where it is (false: nothing is being prayed): a pause keeps its time
   * left, a clip that could not load is tried again on resume, and preparing gives up the
   * question being asked and asks anew on resume.
   */
  private hold(): boolean {
    const state = this.snap.state;
    const prep = this.prep;
    if (state === "preparing" && prep) {
      prep.asked++;
      prep.abort?.abort();
      prep.abort = null;
      prep.silence = false;
    } else if (state === "playing" || state === "waiting") {
      const item = this.items[this.snap.index];
      if (item?.type === "pause" && this.due) {
        this.pauseLeft = Math.max(0, this.pauseLeft - (this.clock.now() - this.pauseStarted));
      }
      // Waiting, its clip could not load: resuming tries it again.
      if (state === "waiting") this.reload = true;
    } else return false;
    this.cancelDue();
    this.set({ state: "paused" });
    // The new language's words were ready for the end of the line: Resume says them instead.
    if (this.change?.ready) this.switchTo(this.snap.index);
    return true;
  }

  /** The app's pause: the prayer holds where it is (preparing too) and the player pauses. */
  pause(): void {
    if (this.hold()) this.backend.pause();
  }

  resume(): void {
    if (this.snap.state !== "paused") return;
    const prep = this.prep;
    if (prep) {
      // Paused while preparing: it asks again now, for up to another two minutes, with the
      // silence of the wait playing again once an answer has said the clips are being made.
      prep.since = this.clock.now();
      this.set({ state: "preparing" });
      if (prep.lock) {
        this.showLock(prep.lock);
        prep.silence = true;
        this.backend.playSilence();
      }
      void this.ask();
      return;
    }
    this.set({ state: "playing" });
    const item = this.items[this.snap.index];
    if (item?.type === "pause") this.runPause();
    else if (this.reload) {
      // Its clip had stopped loading: tried again now, from where it stopped, for up to
      // another two minutes.
      this.reload = false;
      this.retryUntil = 0;
      this.play();
    } else this.backend.resume();
  }

  setRate(rate: number): void {
    this.set({ rate });
    this.backend.setRate(rate);
  }

  private halt() {
    this.run++;
    this.cancelDue();
    this.endPrep();
    this.endChange();
    this.items = [];
    this.target = null;
    this.itemsIn = undefined;
    this.itemsLang = null;
    this.retryUntil = 0;
    this.resumeAt = 0;
    this.reload = false;
    this.backend.stop();
  }

  stop(): void {
    if (this.snap.state === "idle") return;
    const wasActive = !["finished", "stopped", "error"].includes(this.snap.state);
    this.halt();
    this.showLock(null);
    if (wasActive) this.set({ state: "stopped", note: null });
  }

  /**
   * The reader's prayer language changed (the Latin and Greek chips, Profile settings; null: the
   * reader's own). Preparing, the prayer is asked for in it, its two minutes going on. Under way
   * (praying, waiting for a line, paused), it goes on in the words it is saying until the new
   * ones are ready, then in them from the start of the part it has reached (parts.ts): never in
   * silence, and never through preparing, finished or idle, so it stays one prayer for the
   * streak, Now praying, the lock screen and Magic Tap. Anything else is left alone: the next
   * prayer is asked in it. A language already asked for changes nothing.
   */
  follow(chosen: string | null): void {
    const want = chosen ?? undefined;
    const prep = this.prep;
    if (prep) {
      if (prep.target.chosen === want) return;
      prep.target = withChosen(prep.target, want);
      this.target = prep.target;
      this.set({ chosen: want ?? null });
      // Paused while preparing: Resume asks in it.
      if (this.snap.state !== "preparing") return;
      prep.asked++;
      prep.abort?.abort();
      prep.abort = null;
      void this.ask();
      return;
    }
    const state = this.snap.state;
    if (state !== "playing" && state !== "waiting" && state !== "paused") return;
    if ((this.snap.chosen ?? undefined) === want) return;
    this.endChange();
    // What was said of an earlier choice is no longer true.
    this.set({ chosen: want ?? null, note: null });
    // Back to the words it is saying (a change asked for a moment ago): nothing to change.
    if (want === this.itemsIn || !this.target) return;
    const change: Change = {
      chosen: want,
      target: withChosen(this.target, want),
      since: this.clock.now(),
      asked: 0,
      abort: null,
      toldWait: false,
      ready: null,
    };
    this.change = change;
    void this.askChange(change);
  }

  /** Asks for the prayer in the new language once, and acts on the answer. */
  private async askChange(change: Change): Promise<void> {
    if (this.change !== change) return;
    const asked = ++change.asked;
    const live = () => this.change === change && change.asked === asked;
    const abort = typeof AbortController === "function" ? new AbortController() : null;
    change.abort = abort;
    const answer = await this.loadWithin(change.target, abort, "change");
    if (!live()) return;
    change.abort = null;
    if ("late" in answer) {
      abort?.abort();
      if (this.clock.now() - change.since < POLL_MAX_MS) return this.askChange(change);
      return this.changeOffline(change, live);
    }
    if ("error" in answer) {
      const why = (answer.error ?? {}) as NoAnswer;
      if (why.code === "rate_limited") return this.changeLater(change, againInMs(why));
      if (why.code === "offline") return this.changeOffline(change, live);
      return this.giveUp(change, "none");
    }
    const { playlist: p, why } = answer.loaded;
    const offline = this.source.isOffline() || why?.code === "offline";
    // The prayer has no words of its own in that language (no Latin, say): nothing to change.
    if (scriptSignature(p.items) === scriptSignature(this.items)) {
      this.items = p.items;
      this.itemsIn = change.chosen;
      return this.endChange();
    }
    const at = followFrom(this.items, this.snap.index, p.items);
    // A line still to come in it can never be said: the prayer goes on in the words it is saying.
    if (!p.items.some((i) => i.type === "clip") || missingFrom(p.items, at)) {
      return this.giveUp(change, "none");
    }
    if (readyFrom(p.items, at, (u) => this.source.localClip(u), offline)) {
      return this.changeTo(change, p, false);
    }
    if (offline) return this.changeOffline(change, live);
    // Being made: the prayer goes on in the words it is saying meanwhile, and asks again.
    if (!change.toldWait) {
      change.toldWait = true;
      this.tell("wait", change.chosen ?? (p.lang || null));
    }
    this.changeLater(change, why?.code === "rate_limited" ? againInMs(why) : POLL_MS);
  }

  /** Asks again in `ms` (null: not by itself), within the change's two minutes; else gives up. */
  private changeLater(change: Change, ms: number | null): void {
    if (this.change !== change) return;
    if (ms === null || this.clock.now() - change.since + ms > POLL_MAX_MS) {
      return this.giveUp(change, "none");
    }
    this.after(ms, () => void this.askChange(change), "change");
  }

  /**
   * Offline, or no answer in two minutes: the new language's copy downloaded in the other voice,
   * when what is left of the prayer is all on the phone; else the prayer goes on as it is.
   */
  private async changeOffline(change: Change, live: () => boolean): Promise<void> {
    let p: Playlist | null = null;
    try {
      p = (await this.source.otherVoice?.(change.target)) ?? null;
    } catch {
      p = null;
    }
    if (!live()) return;
    if (p) {
      const at = followFrom(this.items, this.snap.index, p.items);
      const local = (u: string) => this.source.localClip(u);
      if (!missingFrom(p.items, at) && readyFrom(p.items, at, local, true)) {
        return this.changeTo(change, p, true);
      }
    }
    this.giveUp(change, "offline");
  }

  /**
   * The new language's words are ready. Praying, the line (or pause) being said goes on to its
   * end, and they begin with the next line (next()), so no word is cut and no pause is lost;
   * waiting for a line that could not load, or paused, they take its place now.
   */
  private changeTo(change: Change, p: Playlist, otherVoice: boolean): void {
    if (this.change !== change) return;
    change.ready = { playlist: p, otherVoice };
    this.cancelDue("change");
    if (this.snap.state === "playing") return;
    this.switchTo(this.snap.index);
  }

  /**
   * Goes on in the new language's words (the change is ready) from the start of the part that
   * item `from` belongs to in the old ones. Paused, it stays paused, and Resume says them; the
   * lock screen's play has silence to play meanwhile, not the old words (see clipFailed).
   */
  private switchTo(from: number): void {
    const change = this.change;
    const ready = change?.ready;
    if (!change || !ready) return;
    const { playlist: p, otherVoice } = ready;
    let at = followFrom(this.items, from, p.items);
    // From a pause between two parts: the new part keeps the pause before it.
    if (this.items[from]?.type === "pause" && p.items[at - 1]?.type === "pause") at--;
    const wasLine = this.items[this.snap.index]?.type === "clip";
    this.endChange();
    this.run++;
    this.cancelDue();
    this.retryUntil = 0;
    this.resumeAt = 0;
    this.items = p.items;
    this.itemsIn = change.chosen;
    this.itemsLang = p.lang || null;
    const paused = this.snap.state === "paused";
    this.set(
      paused
        ? { index: at, count: p.items.length, otherVoice }
        : { index: at, count: p.items.length, otherVoice, state: "playing" },
    );
    // Told it was being prepared: told it is here (at once, the chip and the voice say it).
    if (change.toldWait) this.tell("now", change.chosen ?? (p.lang || null));
    if (!paused) return this.play();
    const item = p.items[at];
    this.reload = item?.type === "clip";
    if (item?.type === "pause") this.pauseLeft = item.ms;
    if (wasLine) this.backend.cueSilence();
  }

  /** The new language cannot be had: the prayer goes on in the words it is saying, and says why. */
  private giveUp(change: Change, kind: "none" | "offline"): void {
    if (this.change !== change) return;
    this.endChange();
    this.tell(kind, change.chosen ?? null);
  }

  /** The change under way is over (made, given up, another asked for, or the prayer ended). */
  private endChange(): void {
    const change = this.change;
    if (!change) return;
    this.change = null;
    change.abort?.abort();
    change.abort = null;
    this.cancelDue("change");
    // It is no longer being prepared.
    if (this.snap.note?.kind === "wait") this.set({ note: null });
  }

  /** The album line for the lock screen (a novena's name on its days). */
  get albumTitle(): string | null {
    return this.album;
  }
}
