/**
 * The one pray-along player on a page.
 *
 * Every button shares it, so starting one prayer stops any other, and a prayer started
 * in another tab of the site pauses this one: only one prayer is ever heard. It plays
 * the playlist the server builds (/api/pray-along) through a single <audio> element:
 * the clips in order, and each pause as a short silent clip rather than a timer, so a
 * phone keeps praying with its screen locked (a backgrounded page's timers stop; its
 * audio does not). A clip the voice engine is still making is waited for, with
 * silence playing meanwhile, and asked for again every few seconds; time paused is not
 * counted as time waited. A line that can never be said (the playlist marks it
 * `missing`, see store.ts buildManifest) means the prayer cannot be prayed in full, so
 * nothing more plays and the reader is told at once, never after a silent wait.
 *
 * The audio follows the page: when the reader changes the prayer's language (the Latin /
 * Greek chips) while it is being prayed, the player asks for the playlist in that
 * language and goes on in it at the start of the part it was saying (each clip names its
 * part of the prayer, script.ts), or from the beginning when the two languages' parts do
 * not line up. A prayer whose button leaves the page stops.
 *
 * A prayer that cannot go on (a clip that will not load, a network that drops, a clip
 * still not made after two minutes) keeps its place: the next press of its button goes
 * on from the line that failed, not from the beginning.
 *
 * Nothing plays until a person presses a button (no autoplay). The lock screen and
 * headphone controls drive it through the Media Session API. Everything plays at the
 * reader's speed (rate-store.ts), pitch kept.
 *
 * Browser only.
 */

import { adoptAccountRate, getRate, rateChanges, subscribeRate } from "./rate-store";

export type PrayAlongKind = "prayer" | "novena" | "rosary" | "guide";

export interface PrayAlongTarget {
  kind: PrayAlongKind;
  slug?: string;
  /** 1-based novena day. */
  day?: number;
  /** Rosary mystery set. */
  set?: string;
}

export type PlayerStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "waiting"
  | "finished"
  | "stopped"
  | "unavailable"
  /** A line of the prayer can never be said, so it cannot be prayed in full. */
  | "missing"
  | "error";

export interface PlayerState {
  status: PlayerStatus;
  /** The button whose prayer this is (`targetIdOf`), or null when nothing was started. */
  targetId: string | null;
  /**
   * Set (only) when the prayer stopped on a failure ("error", "unavailable") and its
   * place is kept: the next press of its button goes on from there.
   */
  resumable?: true;
}

type ManifestItem =
  | { type: "clip"; url: string; ready: boolean; missing?: boolean; part?: number }
  | { type: "pause"; ms: number };

interface Manifest {
  title: string;
  items: ManifestItem[];
  /** The speed a signed-in member's account keeps (null when none, or signed out). */
  rate?: number | null;
  member?: boolean;
}

interface Session {
  token: number;
  target: PrayAlongTarget;
  targetId: string;
  /**
   * The prayer language the prayer is to be said in (the chips' choice, or null). While
   * a change of language asks for its playlist, the one in hand is still `itemsIn`'s.
   */
  chosen: string | null;
  /** The prayer language the playlist in hand (`items`) was asked in. */
  itemsIn: string | null;
  title: string;
  items: ManifestItem[];
  index: number;
  /**
   * When the current wait for an unmade clip began (ms), or null. A pause moves it on by
   * the time paused, so it always measures time spent waiting.
   */
  waitingSince: number | null;
  lastPoll: number;
  /** The last ask for the playlist while waiting got no answer (the network, not the engine). */
  pollFailed: boolean;
  pausedWhile: "playing" | "waiting" | null;
  /** When the reader paused (ms), or null while not paused. */
  pausedAt: number | null;
  /** A clip has played: a later wait is for "the next part", the first is "preparing". */
  started: boolean;
  /** Counts changes of language, so the answer for an earlier one is dropped. */
  switches: number;
  /** A change of language is asking for its playlist: a wait asks for none meanwhile. */
  switching: boolean;
  /** The language changed while paused: Resume starts the new language's part. */
  restartOnResume: boolean;
}

/** Where a prayer that could not go on stopped, so a press of its button goes on there. */
interface Place {
  targetId: string;
  chosen: string | null;
  index: number;
  /** The playlist it stopped in, to tell whether a new one is the same (scriptSignature). */
  signature: string;
  /** Its part of the prayer, and how many parts the prayer had in that language. */
  part: number | null;
  parts: number;
}

/** How long to wait for a clip the engine has not made before saying it is not ready. */
const MAX_WAIT_MS = 120_000;
/** How often to ask again while waiting. */
const POLL_MS = 2_500;

const SILENCES = [300, 700, 1100, 1300, 1800] as const;

function silenceUrl(ms: number): string {
  const nearest = SILENCES.reduce((best, s) => (Math.abs(s - ms) < Math.abs(best - ms) ? s : best));
  return `/audio/silence-${nearest}.m4a`;
}

export function targetIdOf(target: PrayAlongTarget): string {
  return [target.kind, target.slug ?? "", target.day ?? "", target.set ?? ""].join(":");
}

let state: PlayerState = { status: "idle", targetId: null };
const listeners = new Set<(s: PlayerState) => void>();
let audio: HTMLAudioElement | null = null;
let session: Session | null = null;
let tokens = 0;
/** What the element is playing now: a clip, a pause, or the silence of a wait. */
let playing: "clip" | "pause" | "wait" | null = null;
/**
 * Load errors in a row: a file that will not load is given up on, never retried in a spin.
 * Only a clip or pause played to its end clears it, not the silence of a wait, so a clip
 * the playlist calls ready that will not load (waited for, asked for again, and tried
 * again) also ends the prayer with a message, instead of a silence without end.
 */
let errorsInARow = 0;
const MAX_ERRORS_IN_A_ROW = 3;
/** A press whose playlist is on its way, and the language it is now wanted in. */
let wanted: { targetId: string; chosen: string | null } | null = null;
/** The place of the prayer that last stopped on a failure (see Place). */
let kept: Place | null = null;

function setState(next: PlayerState): void {
  state = next;
  for (const listener of listeners) listener(state);
}

export function getPlayerState(): PlayerState {
  return state;
}

export function subscribePlayer(listener: (s: PlayerState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Sets the element's speed; a new source starts at the default rate, so both are set. */
function applyRate(el: HTMLAudioElement): void {
  const rate = getRate();
  el.defaultPlaybackRate = rate;
  el.playbackRate = rate;
}

function element(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = "auto";
  // A faster prayer keeps its voice: the pitch stays where it was.
  audio.preservesPitch = true;
  audio.addEventListener("ended", onEnded);
  audio.addEventListener("error", onError);
  audio.addEventListener("pause", onPausedByDevice);
  applyRate(audio);
  // A new speed takes hold at once, in the middle of a clip too.
  subscribeRate(() => {
    if (audio) applyRate(audio);
  });
  return audio;
}

/* -------------------------------------------------------------------------- */
/* One prayer at a time, across the site's tabs                               */
/* -------------------------------------------------------------------------- */

/** This tab, among the site's tabs. */
const TAB = Math.random().toString(36).slice(2);
let channel: BroadcastChannel | null = null;

/**
 * The channel the site's tabs tell each other on: a tab that starts praying says so, and
 * any other tab praying pauses (its button then offers to resume, where it was).
 */
function tabs(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel === "undefined") return channel;
  try {
    channel = new BroadcastChannel("vf-pray-along");
    channel.onmessage = (event: MessageEvent) => {
      const said = event.data as { type?: unknown; tab?: unknown } | null;
      if (said?.type !== "praying" || said.tab === TAB) return;
      if (state.status === "playing" || state.status === "waiting") pausePrayAlong();
      else if (state.status === "loading") stopPrayAlong();
    };
    // An open channel keeps some browsers (Firefox, older Chrome) from keeping the page
    // for Back and Forward: it is closed as the page is left, and opened again when this
    // tab next prays.
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", closeTabs, { once: true });
    }
  } catch {
    channel = null;
  }
  return channel;
}

function closeTabs(): void {
  try {
    channel?.close();
  } catch {
    // Closed already.
  }
  channel = null;
}

/** Tells the site's other tabs that this one is praying, so they fall silent. */
function silenceOtherTabs(): void {
  try {
    tabs()?.postMessage({ type: "praying", tab: TAB });
  } catch {
    // A tab that cannot say so still prays.
  }
}

/* -------------------------------------------------------------------------- */
/* The playlist                                                               */
/* -------------------------------------------------------------------------- */

function params(target: PrayAlongTarget, chosen: string | null): string {
  const p = new URLSearchParams({ kind: target.kind });
  if (target.slug) p.set("slug", target.slug);
  if (target.day != null) p.set("day", String(target.day));
  if (target.set) p.set("set", target.set);
  if (chosen) p.set("chosen", chosen);
  return p.toString();
}

/**
 * How long an ask for the playlist may go unanswered before it counts as failed. A
 * request that never answered left a prayer silent without end: while a change of
 * language waits for its playlist, a wait asks for nothing else and its two-minute limit
 * is not looked at.
 */
export const PLAYLIST_TIMEOUT_MS = 30_000;

async function fetchManifest(
  target: PrayAlongTarget,
  chosen: string | null,
): Promise<Manifest | "unavailable" | "error"> {
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  const giveUp = controller ? setTimeout(() => controller.abort(), PLAYLIST_TIMEOUT_MS) : null;
  try {
    const res = await fetch(`/api/pray-along?${params(target, chosen)}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (res.status === 404) return "unavailable";
    if (!res.ok) return "error";
    const body = (await res.json()) as Manifest;
    return Array.isArray(body.items) ? body : "error";
  } catch {
    return "error";
  } finally {
    if (giveUp !== null) clearTimeout(giveUp);
  }
}

/** The part of the prayer at `index`: the next clip's, or the last clip's at the end. */
function partAt(items: readonly ManifestItem[], index: number): number | null {
  let last: number | null = null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (item.type !== "clip" || typeof item.part !== "number") continue;
    if (i >= index) return item.part;
    last = item.part;
  }
  return last;
}

/** How many parts a playlist's prayer has (0 when its clips name none). */
function partCount(items: readonly ManifestItem[]): number {
  let max = -1;
  for (const item of items) {
    if (item.type === "clip" && typeof item.part === "number") max = Math.max(max, item.part);
  }
  return max + 1;
}

/** Where `part` starts in a playlist with `parts` parts; the beginning when they differ. */
function startOfPart(items: readonly ManifestItem[], part: number | null, parts: number): number {
  if (part === null || parts === 0 || partCount(items) !== parts) return 0;
  const at = items.findIndex((item) => item.type === "clip" && item.part === part);
  return at < 0 ? 0 : at;
}

/** The words and pauses a playlist says, without readiness or versions. */
function scriptSignature(items: readonly ManifestItem[]): string {
  return items
    .map((item) => (item.type === "clip" ? item.url.split("?")[0] : `~${item.ms}`))
    .join("|");
}

function placeOf(s: Session): Place {
  return {
    targetId: s.targetId,
    chosen: s.chosen,
    index: Math.max(0, s.index),
    signature: scriptSignature(s.items),
    part: partAt(s.items, Math.max(0, s.index)),
    parts: partCount(s.items),
  };
}

/** Where a press goes on from a kept place, in the playlist it now has. */
function resumeAt(place: Place, items: readonly ManifestItem[]): number {
  if (scriptSignature(items) === place.signature) return Math.min(place.index, items.length - 1);
  return startOfPart(items, place.part, place.parts);
}

function setMediaSession(title: string | null): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (!title) {
      ms.metadata = null;
      ms.playbackState = "none";
      return;
    }
    ms.metadata = new MediaMetadata({ title, artist: "Via Fidei" });
    ms.setActionHandler("play", () => resumePrayAlong());
    ms.setActionHandler("pause", () => pausePrayAlong());
    ms.setActionHandler("stop", () => stopPrayAlong());
  } catch {
    // An older browser without the full API still plays.
  }
}

function setPlaybackState(value: "playing" | "paused" | "none"): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.playbackState = value;
  } catch {
    // ignore
  }
}

function play(url: string, what: "clip" | "pause" | "wait"): void {
  const el = element();
  playing = what;
  el.src = url;
  applyRate(el);
  void el.play().catch((e: unknown) => {
    if (interrupted(e)) return;
    // A refused play (a browser that lost the press that allowed it) stops cleanly.
    if (session) finish("error");
  });
}

/**
 * True for a play() the player itself cut short: a pause, or the next file, while it was
 * still starting (the browser rejects it with an AbortError). Pressing Pause just as the
 * wait's silence starts again, or before a clip has loaded, is not a failure.
 */
function interrupted(e: unknown): boolean {
  return (e as { name?: unknown } | null)?.name === "AbortError";
}

/** Warms the browser's cache with the next clips, so one follows another without a gap. */
function prefetchAhead(s: Session): void {
  let warmed = 0;
  for (let i = s.index + 1; i < s.items.length && warmed < 2; i++) {
    const item = s.items[i]!;
    if (item.type !== "clip") continue;
    if (!item.ready) break;
    warmed += 1;
    void fetch(item.url, { cache: "force-cache" }).catch(() => undefined);
  }
}

/** True when a line from `from` on can never be said: the prayer cannot be prayed in full. */
function missingFrom(items: readonly ManifestItem[], from: number): boolean {
  for (let i = Math.max(0, from); i < items.length; i++) {
    const item = items[i]!;
    if (item.type === "clip" && item.missing === true) return true;
  }
  return false;
}

function advance(): void {
  const s = session;
  if (!s) return;
  if (s.index >= s.items.length) {
    finish("finished");
    return;
  }
  const item = s.items[s.index]!;
  if (item.type === "pause") {
    play(silenceUrl(item.ms), "pause");
    return;
  }
  if (item.missing === true) {
    finish("missing");
    return;
  }
  if (!item.ready) {
    if (s.waitingSince == null) s.waitingSince = Date.now();
    const waiting = s.started ? "waiting" : "loading";
    if (state.status !== waiting) setState({ status: waiting, targetId: s.targetId });
    void poll(s);
    play(silenceUrl(1100), "wait");
    return;
  }
  s.waitingSince = null;
  s.started = true;
  if (state.status !== "playing") setState({ status: "playing", targetId: s.targetId });
  play(item.url, "clip");
  prefetchAhead(s);
}

/** Asks for the playlist again while a clip is being made; gives up after a while. */
async function poll(s: Session): Promise<void> {
  if (s.switching || Date.now() - s.lastPoll < POLL_MS) return;
  s.lastPoll = Date.now();
  if (s.waitingSince != null && Date.now() - s.waitingSince > MAX_WAIT_MS) {
    // Two minutes without an answer is the network; with answers, the engine.
    finish(s.pollFailed ? "error" : "unavailable");
    return;
  }
  const asked = s.chosen;
  const next = await fetchManifest(s.target, asked);
  // An answer in a language the reader has since left is not this prayer's any more.
  if (session !== s || s.chosen !== asked) return;
  if (typeof next === "string") {
    s.pollFailed = next === "error";
    return;
  }
  s.pollFailed = false;
  // Same script, fresher readiness: keep our place.
  if (next.items.length !== s.items.length) return;
  s.items = next.items;
  // A line still to come that can now never be said: say so now, not after the wait.
  if (missingFrom(s.items, s.index)) finish("missing");
}

function onEnded(): void {
  const s = session;
  if (!s) return;
  if (playing === "wait") {
    // Still waiting: play the silence again, or go on if the clip is now made.
    advance();
    return;
  }
  errorsInARow = 0;
  s.index += 1;
  advance();
}

/**
 * How long after a "pause" event the player looks again before taking it for the
 * device's: a file that plays to its end fires "pause" just before "ended", and Chromium
 * may not count it ended yet when that "pause" is handled.
 */
const DEVICE_PAUSE_SETTLE_MS = 300;

/**
 * The device paused the audio itself (a phone call, Siri, headphones taken out): the
 * prayer is paused, and says so, so its button offers to resume and the lock screen's
 * Play works. The player's own pauses are not this: pausePrayAlong has already said
 * "paused", finish has ended the session, and a file that played to its end has ended,
 * or the next file is playing, by the time the player looks again.
 */
function onPausedByDevice(): void {
  const s = session;
  const el = audio;
  if (!s || !el || state.status === "paused") return;
  const src = el.src;
  setTimeout(() => {
    if (session !== s || audio !== el || el.src !== src || !el.paused || el.ended) return;
    if (state.status !== "playing" && state.status !== "waiting") return;
    pausePrayAlong();
  }, DEVICE_PAUSE_SETTLE_MS);
}

function onError(): void {
  const s = session;
  if (!s) return;
  errorsInARow += 1;
  if (errorsInARow >= MAX_ERRORS_IN_A_ROW) {
    errorsInARow = 0;
    finish("error");
    return;
  }
  if (playing === "clip") {
    // The clip could not be fetched: treat it as not made yet and wait for it.
    const item = s.items[s.index];
    if (item && item.type === "clip") item.ready = false;
    advance();
  } else {
    s.index += playing === "pause" ? 1 : 0;
    advance();
  }
}

/**
 * Ends the prayer. A failure ("error", "unavailable") of a prayer that had begun keeps
 * its place, so the next press of its button goes on from the line it stopped at:
 * `keep` names that place when there is no session to take it from (a press that was
 * to go on from one).
 */
function finish(
  status: "finished" | "stopped" | "unavailable" | "missing" | "error",
  keep?: Place | null,
): void {
  const el = audio;
  const s = session;
  const failed = status === "error" || status === "unavailable";
  // A prayer that had not begun has no place to keep: the next press simply starts it.
  kept = !failed ? null : keep !== undefined ? keep : s && s.started ? placeOf(s) : null;
  session = null;
  playing = null;
  wanted = null;
  if (el) {
    el.pause();
    el.removeAttribute("src");
    el.load();
  }
  setMediaSession(null);
  const targetId = s?.targetId ?? state.targetId;
  setState({
    status,
    targetId,
    ...(kept && kept.targetId === targetId ? { resumable: true as const } : {}),
  });
}

/* -------------------------------------------------------------------------- */
/* What the buttons call                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Starts praying `target` (stopping whatever else was playing). Call from a press. A
 * prayer that stopped on a failure goes on from where it stopped.
 */
export async function startPrayAlong(
  target: PrayAlongTarget,
  opts: { chosen: string | null; title: string },
): Promise<void> {
  const targetId = targetIdOf(target);
  // A kept place is this prayer's only, and is used once.
  const place = kept && kept.targetId === targetId ? kept : null;
  kept = null;
  if (session) finish("stopped");
  errorsInARow = 0;
  const token = ++tokens;
  const el = element();
  // Begin inside the press: browsers allow sound only from one, and a short silence
  // now lets the prayer itself start once its playlist arrives.
  playing = "pause";
  el.src = silenceUrl(300);
  applyRate(el);
  void el.play().catch(() => undefined);
  setState({ status: "loading", targetId });
  silenceOtherTabs();
  const changesAtRequest = rateChanges();
  const want = { targetId, chosen: opts.chosen };
  wanted = want;
  let chosen = want.chosen;
  let manifest = await fetchManifest(target, chosen);
  // The reader changed the prayer's language while its playlist was on its way: the
  // playlist is asked for again, in the language the page now shows.
  while (token === tokens && want.chosen !== chosen) {
    chosen = want.chosen;
    manifest = await fetchManifest(target, chosen);
  }
  if (token !== tokens) return;
  wanted = null;
  if (typeof manifest === "string") {
    // A press that was to go on from a kept place keeps it for the next press.
    finish(manifest, place);
    return;
  }
  // A member's saved speed follows them to this browser.
  adoptAccountRate(
    { member: manifest.member === true, rate: manifest.rate ?? null },
    changesAtRequest,
  );
  // A line that can never be said: the prayer cannot be prayed in full, so none of it
  // is played, and the reader hears why at once.
  if (missingFrom(manifest.items, 0)) {
    finish("missing");
    return;
  }
  const from = place ? resumeAt(place, manifest.items) : 0;
  const s: Session = {
    token,
    target,
    targetId,
    chosen,
    itemsIn: chosen,
    title: manifest.title || opts.title,
    items: manifest.items,
    index: from,
    waitingSince: null,
    lastPoll: Date.now(),
    pollFailed: false,
    pausedWhile: null,
    pausedAt: null,
    started: from > 0,
    switches: 0,
    switching: false,
    restartOnResume: false,
  };
  session = s;
  setMediaSession(s.title);
  setPlaybackState("playing");
  // The short silence may still be playing: its end advances to the first item.
  // Or it already ended, or would not load (its error came before there was a session).
  if (el.ended || el.paused || el.error) advance();
  else {
    playing = "pause";
    s.index = from - 1;
  }
}

/**
 * The reader changed the prayer language (the Latin / Greek chips) on the page whose
 * button is `targetId`. A prayer of that button under way goes on in the new language
 * at the start of the part it was saying; a press still waiting for its playlist asks
 * for it in the new language. Anything else is left alone: the next press asks in it.
 */
export function followPrayAlongLanguage(targetId: string, chosen: string | null): void {
  if (wanted && wanted.targetId === targetId) {
    wanted.chosen = chosen;
    return;
  }
  const s = session;
  if (s && s.targetId === targetId && s.chosen !== chosen) void switchLanguage(s, chosen);
}

async function switchLanguage(s: Session, chosen: string | null): Promise<void> {
  const switchNo = ++s.switches;
  s.chosen = chosen;
  // The prayer goes on in the old words while the new ones are asked for (a wait asks
  // for no playlist meanwhile, and one it asked for before is dropped: see poll).
  s.switching = true;
  const next = await fetchManifest(s.target, chosen);
  if (session !== s || s.switches !== switchNo) return;
  s.switching = false;
  // Where it has got to by now, in the old words.
  const part = partAt(s.items, Math.max(0, s.index));
  const parts = partCount(s.items);
  const before = scriptSignature(s.items);
  if (typeof next === "string") {
    // Not had in the new language: stop, keeping the place, so a press goes on there.
    finish("error", { ...placeOf(s), chosen, signature: before, part, parts });
    return;
  }
  // The prayer has no words of its own in that language (no Latin, say): nothing to change.
  if (scriptSignature(next.items) === before) {
    s.items = next.items;
    s.itemsIn = chosen;
    return;
  }
  const from = startOfPart(next.items, part, parts);
  // A line still to come in the new language can never be said: the prayer goes on in
  // the words it was saying, as a change of the chips always let it, rather than end
  // and lose its place. Lines already said in the new language do not count.
  if (missingFrom(next.items, from)) {
    s.chosen = s.itemsIn;
    return;
  }
  s.items = next.items;
  s.itemsIn = chosen;
  s.index = from;
  s.waitingSince = null;
  s.lastPoll = Date.now();
  s.pollFailed = false;
  errorsInARow = 0;
  if (state.status === "paused") {
    // Paused: it stays paused, and Resume says the part in the new language.
    s.restartOnResume = true;
    return;
  }
  advance();
}

export function pausePrayAlong(): void {
  const s = session;
  if (!s || (state.status !== "playing" && state.status !== "waiting")) return;
  s.pausedWhile = state.status === "waiting" ? "waiting" : "playing";
  s.pausedAt = Date.now();
  // Said first, so the element's own "pause" event finds the prayer paused already.
  setState({ status: "paused", targetId: s.targetId });
  element().pause();
  setPlaybackState("paused");
}

export function resumePrayAlong(): void {
  const s = session;
  if (!s || state.status !== "paused") return;
  const back = s.pausedWhile === "waiting" ? "waiting" : "playing";
  s.pausedWhile = null;
  // Time paused is not time waited: a wait for a clip still being made goes on from
  // where it stood, so a long pause does not end the prayer as "not ready".
  if (s.pausedAt != null && s.waitingSince != null) {
    s.waitingSince += Math.max(0, Date.now() - s.pausedAt);
  }
  s.pausedAt = null;
  setPlaybackState("playing");
  silenceOtherTabs();
  if (s.restartOnResume) {
    // The language changed while paused: the part starts again in the new language.
    s.restartOnResume = false;
    setState({ status: back, targetId: s.targetId });
    advance();
    return;
  }
  setState({ status: back, targetId: s.targetId });
  void element()
    .play()
    .catch((e: unknown) => {
      // Paused again before it started: not a failure.
      if (!interrupted(e) && session === s) finish("error");
    });
}

export function stopPrayAlong(): void {
  if (!session && state.status !== "loading") return;
  tokens += 1;
  finish("stopped");
}

/**
 * The buttons on the page, by target. A prayer whose button has gone (the reader left
 * the page, or folded its novena day away) stops, rather than praying on with nothing
 * on the page to pause or stop it; a place kept for it is forgotten.
 */
const mounted = new Map<string, number>();

export function registerPrayAlongButton(targetId: string): () => void {
  mounted.set(targetId, (mounted.get(targetId) ?? 0) + 1);
  return () => {
    const left = (mounted.get(targetId) ?? 1) - 1;
    if (left > 0) mounted.set(targetId, left);
    else mounted.delete(targetId);
    // After a moment, so a button that is only re-rendered is not taken for gone.
    setTimeout(() => {
      if (mounted.has(targetId)) return;
      if (kept?.targetId === targetId) {
        kept = null;
        if (state.targetId === targetId && state.resumable) {
          setState({ status: state.status, targetId });
        }
      }
      if (state.targetId === targetId && (session || state.status === "loading")) {
        stopPrayAlong();
      }
    }, 400);
  };
}
