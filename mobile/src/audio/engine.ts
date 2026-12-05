/**
 * Pray along (docs/api-v1.md §4.11): one player for the whole app.
 *
 * - Starting a prayer stops any other.
 * - Never a partial prayer: a playlist with a missing line does not play, and a playlist is
 *   started only once every clip is ready (polled every 2.5 s, at most 120 s), and, offline,
 *   only when every clip is on the phone. While it waits for clips being made, silence plays
 *   and the lock screen shows the prayer, so a locked phone keeps asking.
 * - Pauses are honoured exactly (the 3,000 ms intention pause included). During a pause a
 *   silent clip plays, so the phone keeps the app awake behind the lock screen.
 * - A clip that stops loading (network lost) is tried again every 3 s for up to 2 minutes,
 *   from where it stopped (a second before, so the cut word is heard whole), with silence
 *   playing meanwhile, then the prayer says it could not continue. Paused while it waits,
 *   it is tried again when resumed.
 * - Nothing waits on a JS timer alone. Android runs none while the app is not in front (the
 *   screen locked, or another app open): React Native fires them on screen frames. So every
 *   wait (a pause's end, the next try, the next poll) also ends at the first update from the
 *   native player after its moment, and whichever comes first acts, once. Those updates
 *   keep coming behind the lock screen while anything plays, which is why silence plays
 *   whenever the prayer waits; there a pause ends within one update (a tenth of a second
 *   on Android) of its exact length.
 * - Offline, a prayer downloaded in the other voice plays in that voice (and says so)
 *   rather than not at all.
 * - States are spoken: preparing, praying, paused, finished, stopped, error.
 */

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

export type PlayerError = "missing" | "unavailable" | "offline" | "failed";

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
  pause(): void;
  resume(): void;
  setRate(rate: number): void;
  stop(): void;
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
  /** The playlist for a target, or throws an ApiError-like `{ code, status }`. */
  load(target: PrayAlongTarget): Promise<{ playlist: Playlist; fromCache: boolean }>;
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
export const RETRY_MS = 3000;
export const RETRY_MAX_MS = 120_000;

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
};

/** A clip tried again starts this much before where it stopped (the cut word is heard whole). */
export const RESUME_BACK_SEC = 1;

/** A moment the prayer waits for (a pause's end, the next try, the next poll) and what follows. */
type Due = { at: number; act: () => void; timer: unknown };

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
  /** The title and album the lock screen was last given (null: nothing). */
  private shown: string | null = null;
  private listeners = new Set<(s: Snapshot) => void>();

  constructor(
    private readonly backend: AudioBackend,
    private readonly source: PlaylistSource,
    private readonly clock: Clock = {
      now: () => Date.now(),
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
  private after(ms: number, act: () => void) {
    this.cancelDue();
    const due: Due = { at: this.clock.now() + ms, act, timer: null };
    this.due = due;
    due.timer = this.clock.setTimeout(() => this.fire(due), ms);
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

  /** A play or pause the app did not make: the lock screen, headphones, a call. */
  private remote(playing: boolean) {
    const state = this.snap.state;
    if (playing) {
      if (state === "paused") this.resume();
      // Nothing is being prayed (headphones' play after it ended): the player stays quiet.
      else if (state === "finished" || state === "stopped" || state === "error") {
        this.backend.stop();
      }
    } else if (state === "playing" || state === "waiting" || state === "preparing") {
      // Preparing, only the silence of the wait plays: pausing it stops, like the app's button.
      this.pause();
    }
  }

  /** Sets what the lock screen shows (null: nothing), unless it shows that already. */
  private showLock(meta: { title: string; album: string | null } | null) {
    const key = meta && JSON.stringify([meta.title, meta.album]);
    if (key === this.shown) return;
    this.shown = key;
    this.backend.lockScreen(meta);
  }

  async start(target: PrayAlongTarget, title: string, rate: number): Promise<void> {
    this.halt();
    const run = ++this.run;
    this.set({
      key: targetKey(target),
      title,
      state: "preparing",
      error: null,
      index: 0,
      count: 0,
      rate,
      otherVoice: false,
    });
    const startedAt = this.clock.now();
    let silence = false;
    for (;;) {
      let loaded: { playlist: Playlist; fromCache: boolean };
      try {
        loaded = await this.source.load(target);
      } catch (e) {
        if (run !== this.run) return;
        const status = (e as { status?: number }).status;
        const code = (e as { code?: string }).code;
        if (code === "offline" && (await this.playOtherVoice(target, title, run))) return;
        if (run !== this.run) return;
        return this.fail(
          status === 404 ? "unavailable" : code === "offline" ? "offline" : "failed",
        );
      }
      if (run !== this.run) return;
      const p = loaded.playlist;
      const offline = this.source.isOffline() || loaded.fromCache;
      const problem = playlistProblem(p, (u) => this.source.localClip(u), offline);
      if (problem === null) return this.begin(p, title, false);
      if (problem === "offline" && (await this.playOtherVoice(target, title, run))) return;
      if (run !== this.run) return;
      if (problem !== "notReady") return this.fail(problem);
      if (this.clock.now() - startedAt + POLL_MS > POLL_MAX_MS) return this.fail("unavailable");
      // Clips are being made: the lock screen shows the prayer and silence plays meanwhile,
      // so a locked phone keeps the app awake, and asking again (see after()).
      this.showLock({ title: p.title || title, album: p.album });
      if (!silence) {
        silence = true;
        this.backend.playSilence();
      }
      await new Promise<void>((r) => this.after(POLL_MS, r));
      if (run !== this.run) return;
    }
  }

  private begin(p: Playlist, title: string, otherVoice: boolean) {
    this.items = p.items;
    this.album = p.album;
    this.resumeAt = 0;
    this.set({
      title: p.title || title,
      count: p.items.length,
      index: 0,
      state: "playing",
      otherVoice,
    });
    this.showLock({ title: p.title || title, album: p.album });
    this.play();
  }

  /** Offline: plays the copy downloaded in the other voice when every clip is on the phone. */
  private async playOtherVoice(target: PrayAlongTarget, title: string, run: number) {
    if (!this.source.otherVoice) return false;
    let p: Playlist | null = null;
    try {
      p = await this.source.otherVoice(target);
    } catch {
      p = null;
    }
    if (run !== this.run || !p) return false;
    if (playlistProblem(p, (u) => this.source.localClip(u), true) !== null) return false;
    this.begin(p, title, true);
    return true;
  }

  private fail(error: PlayerError) {
    this.cancelDue();
    this.backend.stop();
    this.showLock(null);
    this.set({ state: "error", error });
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
      if (this.items[this.snap.index]?.type === "clip") {
        this.keepPlace();
        this.reload = true;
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

  pause(): void {
    // Nothing is playing yet while preparing: a pause then stops it (and says so).
    if (this.snap.state === "preparing") return this.stop();
    if (this.snap.state !== "playing" && this.snap.state !== "waiting") return;
    const item = this.items[this.snap.index];
    if (item?.type === "pause" && this.due) {
      this.pauseLeft = Math.max(0, this.pauseLeft - (this.clock.now() - this.pauseStarted));
    }
    // Waiting, its clip could not load: resuming tries it again.
    if (this.snap.state === "waiting") this.reload = true;
    this.cancelDue();
    this.backend.pause();
    this.set({ state: "paused" });
  }

  resume(): void {
    if (this.snap.state !== "paused") return;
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
