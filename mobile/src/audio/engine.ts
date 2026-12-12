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
 *   rather than not at all.
 * - States are spoken: preparing, praying, paused, finished, stopped, error.
 */
import { againInMs } from "@/api/again";
import type { ApiError } from "@/api/errors";

export type PlaylistItem =
  | { type: "clip"; url: string; ready: boolean; missing?: boolean }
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

export function targetKey(t: PrayAlongTarget): string {
  return [t.kind, t.slug ?? "", t.day ?? "", t.set ?? "", t.chosen ?? ""].join("|");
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
};

/** A clip tried again starts this much before where it stopped (the cut word is heard whole). */
export const RESUME_BACK_SEC = 1;

/** A moment the prayer waits for (a pause's end, the next try, the next poll) and what follows. */
type Due = { at: number; act: () => void; timer: unknown };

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
  };
  private items: PlaylistItem[] = [];
  private album: string | null = null;
  private run = 0;
  /** The one moment waited for now, or null. */
  private due: Due | null = null;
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
   * fires no JS timers), whichever comes first. Waiting for something else cancels it.
   */
  private after(ms: number, act: () => void): Due {
    this.cancelDue();
    const due: Due = { at: this.clock.now() + ms, act, timer: null };
    this.due = due;
    due.timer = this.clock.setTimeout(() => this.fire(due), ms);
    return due;
  }

  private fire(due: Due) {
    if (this.due !== due) return;
    this.due = null;
    this.clock.clearTimeout(due.timer);
    due.act();
  }

  private cancelDue() {
    if (this.due) this.clock.clearTimeout(this.due.timer);
    this.due = null;
  }

  /** An update from the native player: the moment waited for may have passed. */
  private tick() {
    const due = this.due;
    if (due && this.clock.now() >= due.at) this.fire(due);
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

  /** Prepares and plays a prayer; the promise ends when preparing does (begun, failed, stopped). */
  start(target: PrayAlongTarget, title: string, rate: number): Promise<void> {
    this.halt();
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
    const answer = await new Promise<Answer>((resolve) => {
      let deadline: Due | null = null;
      let settled = false;
      const settle = (a: Answer) => {
        if (settled) return;
        settled = true;
        if (deadline && this.due === deadline) this.cancelDue();
        resolve(a);
      };
      deadline = this.after(ANSWER_MAX_MS, () => settle({ late: true }));
      let loading: Promise<Loaded>;
      try {
        loading = this.source.load(prep.target, abort?.signal);
      } catch (error) {
        loading = Promise.reject(error);
      }
      loading.then(
        (loaded) => settle({ loaded }),
        (error: unknown) => settle({ error }),
      );
    });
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
    if (problem === null) return this.begin(p, prep.title, false);
    if (problem === "offline" && (await this.playOtherVoice(prep, live))) return;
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

  /** No playlist came: offline, the copy downloaded in the other voice plays; else why not. */
  private async cannot(prep: Prep, live: () => boolean, why: NoAnswer) {
    const { status, code } = why;
    if (code === "rate_limited") return this.refused(prep, why);
    if (code === "offline" && (await this.playOtherVoice(prep, live))) return;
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

  private begin(p: Playlist, title: string, otherVoice: boolean) {
    this.endPrep();
    this.items = p.items;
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

  /** Offline: plays the copy downloaded in the other voice when every clip is on the phone. */
  private async playOtherVoice(prep: Prep, live: () => boolean) {
    if (!this.source.otherVoice) return false;
    let p: Playlist | null = null;
    try {
      p = await this.source.otherVoice(prep.target);
    } catch {
      p = null;
    }
    if (!live() || !p) return false;
    if (playlistProblem(p, (u) => this.source.localClip(u), true) !== null) return false;
    this.begin(p, prep.title, true);
    return true;
  }

  private fail(error: PlayerError) {
    this.endPrep();
    this.cancelDue();
    this.backend.stop();
    this.showLock(null);
    this.set({ state: "error", error, busy: false });
  }

  private play() {
    const item = this.items[this.snap.index];
    if (!item) {
      this.backend.stop();
      this.showLock(null);
      this.set({ state: "finished" });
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
    this.cancelDue();
    this.retryUntil = 0;
    this.resumeAt = 0;
    this.set({ index: this.snap.index + 1, state: "playing" });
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
    this.items = [];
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
    if (wasActive) this.set({ state: "stopped" });
  }

  /** The album line for the lock screen (a novena's name on its days). */
  get albumTitle(): string | null {
    return this.album;
  }
}
