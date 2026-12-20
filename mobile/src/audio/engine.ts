/**
 * Pray along (docs/api-v1.md §4.11): one player for the whole app.
 *
 * - Starting a prayer stops any other.
 * - Never a partial prayer: a playlist with a missing line does not play, and a playlist is
 *   started only once every clip is ready (polled every 2.5 s, at most 120 s), and, offline,
 *   only when every clip is on the phone. While it waits for clips being made, silence plays
 *   and the lock screen shows the prayer, so a locked phone keeps asking. An answer that has
 *   not come after 20 s is asked for again within those two minutes (behind the lock screen a
 *   request that failed waits for its next try on a JS timer, which never fires there); then a
 *   copy on the phone with every clip is prayed (see below), or the prayer says it is offline
 *   when the phone is, and otherwise that no answer came (1.5: never "offline" while the phone
 *   is online).
 * - Downloaded as it is asked for (that language, that voice, every clip on the phone), a prayer
 *   is not held by a website that does not answer: with no answer after a page's patience
 *   (PAGE_WAITS_MS, src/api/again.ts, as a page shows the phone's copy) it is prayed from the
 *   phone, with nothing more said; an answer that comes after that does nothing (1.5, round 4).
 *   An answer that says its clips are still being made (a newer text) is no answer to wait for:
 *   the download is prayed at once (in the reader's own language any download of the prayer, one
 *   made before the prayer gained a text in that language too; in Latin or Greek one in the
 *   language being made, 1.5 round 5). Meanwhile silence plays and the lock screen shows the
 *   prayer, so on a phone locked right after the press that patience ends there too. Offline, the
 *   download is prayed whatever answer the phone kept since in its place. A change of its language
 *   goes on in the download of that language the same way, unless that download holds only the
 *   words being said or the reader's own words (made before the prayer had that language). The
 *   two minutes stand only where no download matches what was asked for (Latin asked, only English
 *   downloaded; a Latin download of the prayer's own words while the website makes its Latin,
 *   told by its `lang`, or for a novena day answered "la" in the reader's own words, by its words,
 *   unless the reader's own words are the Latin, as on the Latin site):
 *   the website may be making it. A Latin or Greek still being made after them gives way to the
 *   reader's own language, prayed whole with why, as one that cannot be had (round 5). Asked at
 *   the press in Latin or Greek, a download known to hold only the reader's own words (its `lang`
 *   not the one asked, or the same words as they were downloaded or said) is prayed as what it
 *   is, their own language, with why (no answer came about the Latin), and the Latin is asked for
 *   again later by itself.
 * - Pauses are honoured exactly (the 3,000 ms intention pause included). During a pause a
 *   silent clip plays, so the phone keeps the app awake behind the lock screen.
 * - Refused because too many ask at once (a parish hall that prays together), it asks again by
 *   itself as soon as it may (src/api/again.ts), within the two minutes too, and says so. The
 *   phone's copy of the playlist, when every clip of it is made, is prayed at once instead.
 *   Nothing else of that prayer is asked before then either: a change of its language, Resume.
 *   A prayer pressed anew is asked for at once (the phone's copy of it may begin it), and a
 *   refusal of an earlier prayer holds nothing of it: only its own refusal makes it wait.
 * - A clip that stops loading (network lost) is tried again every 3 s for up to 2 minutes,
 *   from where it stopped (a second before, so the cut word is heard whole), with silence
 *   playing meanwhile, then the prayer says it could not continue. A clip paused while it
 *   waits, or one that stops loading while paused, is tried again when resumed, from the
 *   lock screen too.
 * - A pause the app did not make (the lock screen, headphones, a call, another app's sound)
 *   holds the prayer where it is, while preparing too; only Stop ends a prayer. The player,
 *   paused already, is left as it is: Android plays it again by itself when a call ends, and
 *   the prayer goes on with it.
 * - Nothing waits on a JS timer alone once anything plays. Android runs none while the app is
 *   not in front (the screen locked, or another app open): React Native fires them on screen
 *   frames. So every wait (a pause's end, the next try, the next poll, an answer) also ends at
 *   the first update from the native player after its moment, and whichever comes first acts,
 *   once. Those updates keep coming behind the lock screen while anything plays, which is why
 *   silence plays whenever the prayer waits; there a pause ends within one update (a tenth
 *   of a second on Android) of its exact length. Only the first question of a prayer that is
 *   not downloaded as asked waits with nothing playing yet: its answer, when it comes, is acted
 *   on behind the lock screen too, but its deadline waits for the phone to wake. Time is read
 *   from a clock that only moves forward, so setting the phone's time changes no pause.
 * - Asked in Latin or Greek, the reader's own download whose words the website says are in that
 *   language (the Latin site's Latin, a prayer whose only text is Latin) is that language's
 *   download where none was kept as such (savedAsAsked, 1.5 round 7).
 * - Offline, a prayer downloaded while its audio was being made (none of it on the phone) says at
 *   once, with nothing asked and no "Preparing" first, that its audio comes by itself once the
 *   phone is online (audioLater, PlaylistSource.audioToFollow; 1.5 round 7).
 * - Offline, a prayer downloaded in the other voice plays in that voice (and says so)
 *   rather than not at all; one downloaded only in the reader's own language, not in the Latin or
 *   Greek asked for, plays in that language (and says so). Online with no answer in two minutes,
 *   the prayer as it was downloaded plays (one downloaded meanwhile: one there from the start
 *   plays long before, see above), or else its download in the reader's own language (and says
 *   that no answer came); never one in the other voice, which would be said to be offline.
 * - The prayer language (1.5, follow): the reader's Latin or Greek is asked for with the prayer
 *   (`chosen`). Changed while it is prayed (the chips), the prayer goes on in the new language at
 *   the same part (parts.ts), and until that is ready it goes on in the words it was saying:
 *   never in silence, never through preparing, finished or idle (the streak watches those), and
 *   with the same title, lock screen and controls. Its two minutes stand still while paused.
 *   Prayers are always prayed whole: a Latin or Greek with a line that cannot be said is not
 *   begun, the reader's own language is prayed instead and the reader is told so. A language
 *   given up on is asked for again by itself, quietly, at a line's start or at Resume
 *   (LANGUAGE_RETRY_MS): one question each time, never polled, and the prayer goes on in it once
 *   it is ready. Only a change the reader made asks again every 2.5 s for its two minutes.
 * - States are spoken: preparing, praying, paused, finished, stopped, error.
 */
import { againInMs, PAGE_WAITS_MS } from "@/api/again";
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

/**
 * Why a prayer cannot be prayed. `noAnswer` (1.5 polish): online, no answer about it came in two
 * minutes, or (round 4) none came at all; `offline` only when the phone is offline. `audioLater`
 * (1.5 round 7): offline, and the prayer is downloaded without its audio, which was being made
 * then and downloads by itself once the phone is online (PlaylistSource.audioToFollow).
 */
export type PlayerError =
  "missing" | "unavailable" | "offline" | "audioLater" | "noAnswer" | "busy" | "failed";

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
   * The playlist downloaded in the chosen voice, or null. Asked for the prayer itself with each of
   * its questions, and for its new language with each question of a change (with every clip on the
   * phone, it is prayed when the website has not answered within a page's patience, or has answered
   * that its clips are being made, 1.5 round 4), offline, and when no answer came in two minutes;
   * and for the reader's own language, offline or then, when the Latin or Greek asked for was not
   * downloaded (1.5). The download as it was, never a website's answer kept since under the same
   * cache key (src/offline/asDownloaded.ts); asked as each question is asked all the same, before
   * its answer can be kept where the download was read until then (src/api/client.ts).
   */
  saved?(target: PrayAlongTarget): Promise<Playlist | null>;
  /**
   * The prayer is downloaded, and no copy of it that could be prayed from the phone has every clip
   * there (this voice or the other, as asked or in the reader's own language): its audio was being
   * made when it was downloaded, and the download finishes by itself once the phone is online
   * (src/offline/downloads.ts). Read at once, with nothing asked (1.5 round 7).
   */
  audioToFollow?(target: PrayAlongTarget): boolean;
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
 * A prayer language given up on (follow) is asked for again by itself at the first line to begin
 * this long after, and after each time it is given up on again twice as long, up to
 * LANGUAGE_RETRY_MAX_MS; at Resume at once. Given up on because the phone was offline, it is asked
 * for again at the first line once the phone is online. Never while the phone is offline, nor
 * before the turn of a refusal of this prayer. Each time is one question, never a poll: every
 * question for clips not made yet files a demand with the website (1.5 polish).
 */
export const LANGUAGE_RETRY_MS = 30_000;
export const LANGUAGE_RETRY_MAX_MS = 300_000;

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
 * Pure and tested: some clip of the playlist is still being made by the website (not ready, and not
 * on the phone), and nothing else keeps it from being prayed once it is: no line that cannot be
 * said (missing), and clips to say (1.5 round 7 repair). Such audio comes by itself; a line that
 * cannot be said never does.
 */
export function audioBeingMade(p: Playlist, localClip: (url: string) => string | null): boolean {
  const clips = p.items.filter(
    (i): i is Extract<PlaylistItem, { type: "clip" }> => i.type === "clip",
  );
  if (!clips.length || p.missing > 0 || clips.some((c) => c.missing)) return false;
  return clips.some((c) => !c.ready && !localClip(c.url));
}

/**
 * Pure: two playlists say their words in the same language (the website's `lang`). A Latin or
 * Greek asked for before the prayer had it was answered in the prayer's own words, in the reader's
 * own language (1.5).
 */
function sameLanguage(a: Playlist, b: Playlist): boolean {
  return (a.lang || null) === (b.lang || null);
}

/**
 * Pure: the prayer's name while it is prayed (Now praying, the voice): the page's, as it was
 * pressed, when that names more than the website's title (a Rosary guide's set: "How to Pray the
 * Holy Rosary, Joyful Mysteries"), else the website's. So the name is the same while it is
 * prepared and once it is prayed, whatever language it was asked in at the press or after
 * (1.5 round 5, iPhone F9).
 */
export function nameOf(p: Pick<Playlist, "title">, pressed: string): string {
  const site = (p.title || "").trim();
  if (!site) return pressed;
  return pressed.length > site.length && pressed.startsWith(site) ? pressed : site;
}

/**
 * What the reader is told of the prayer's language (1.5): the language asked for is being prepared
 * and the prayer goes on in the one it is said in meanwhile (wait); it now goes on in it (now,
 * after a wait, or once a language given up on is had after all); it cannot be had (none);
 * offline, it is not on the phone (offline); or online, no answer about it came in two minutes
 * (noAnswer).
 */
export type LanguageNoteKind = "wait" | "now" | "none" | "offline" | "noAnswer";

/** What a language note says: its kind and its two languages. */
export type LanguageNoteWords = {
  kind: LanguageNoteKind;
  /** The language asked for (la, el, …; null: the reader's own). */
  language: string | null;
  /** The language the prayer is said in meanwhile or instead (null: the reader's own). */
  current: string | null;
};

export type LanguageNote = LanguageNoteWords & {
  /**
   * Counts the notes: each is said once. A note put right by a language asked for again by itself
   * keeps its number (its words change where they stand, and are not said again).
   */
  n: number;
  /**
   * What the screen reader's elements name meanwhile (the Now praying bar, the note under the
   * boxes), when it is not the note itself: a note put right while the prayer plays keeps, for the
   * screen reader, the words it was told in, until the prayer pauses or ends or a new note is told.
   * TalkBack says a focused element's new name at once, over the prayer; the eye reads the words
   * put right (1.5 round 6). Absent: the note itself.
   */
  named?: LanguageNoteWords;
};

/** The words the screen reader's elements name for `note` (LanguageNote.named), or null. */
export function namedNote(note: LanguageNote | null): LanguageNoteWords | null {
  return note ? (note.named ?? note) : null;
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
  /** The prayer language it is asked in (la, el; null: the reader's own), as the chips stand. */
  chosen: string | null;
  /** The latest word about the prayer's language, or null (nothing to tell). */
  note: LanguageNote | null;
  /**
   * A press answered at once, with nothing prepared (offline, its audio to follow): numbered, so
   * each press is a new word for the screen reader, the same sentence as the one before included
   * (1.5 round 7 repair). Unset otherwise.
   */
  press?: number;
  /**
   * 1.5.1 (iPhone r7 nit 5): preparing with the phone offline as it was pressed. Nothing can be
   * fetched: what is on the phone is prayed, or it says why it cannot, and nothing says
   * "Preparing" first (PrayAlongVoice). Only while preparing; unset otherwise.
   */
  fromPhone?: true;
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
  /**
   * What the lock screen shows meanwhile (null: nothing yet: no answer has said the clips are being
   * made, and the prayer was not found downloaded as it is asked for).
   */
  lock: Lock | null;
  /** The silence of the wait plays. */
  silence: boolean;
  /**
   * The Latin or Greek asked for, when it cannot be had whole: the prayer is asked for in the
   * reader's own language instead, and the reader is told so as it begins (null: as asked).
   */
  fallback: string | null;
  /** Ends start()'s promise. */
  done: () => void;
};

type Answer = { loaded: Loaded } | { error: unknown } | { late: true };
/**
 * No answer within a page's patience, and what was asked for is on the phone as it is asked for
 * (the prayer, or its new language): its download stands in (loadWithin).
 */
type Downloaded = { downloaded: Playlist };

/**
 * A change of the prayer's language under way (follow): the prayer goes on in the words it is
 * saying until the new ones are ready, then in them from the part it has reached.
 */
type Change = {
  /** The language asked for (undefined: the reader's own). */
  chosen: string | undefined;
  target: PrayAlongTarget;
  /**
   * Its two minutes of asking, which count only while the prayer goes on: the time they had run
   * before `since`, and when they last went on (null: paused, they stand still).
   */
  spent: number;
  since: number | null;
  /**
   * When the pause began (null: not paused). Paused, it goes on asking for up to two minutes, then
   * waits for Resume; it never gives up while paused.
   */
  pausedAt: number | null;
  /** It waits for Resume to ask again. */
  askOnResume: boolean;
  /** Counts the questions asked: the answer to an earlier one does nothing. */
  asked: number;
  /** Gives up the question being asked (null: none is). */
  abort: AbortController | null;
  /** The reader has been told the new language is being prepared (once). */
  toldWait: boolean;
  /**
   * Asked for again by itself, after the language was given up on: the wait it came after (null:
   * the reader's own change). It asks one question, never a poll; not ready, it is asked again
   * after twice the wait (askAgain). It tells only what is new: the words of the note standing are
   * put right where they stand (never back to "being prepared": still being made is nothing new,
   * round 5), and the prayer going on in the language is said.
   */
  retried: number | null;
  /** The new words, ready: the prayer goes on in them at the end of the line being said. */
  ready: { playlist: Playlist; otherVoice: boolean } | null;
};

/** A prayer language given up on, asked for again by itself (askAgain): from when, and the wait. */
type Retry = { chosen: string | undefined; at: number; gap: number };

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
  /**
   * The reader's own words of the prayer being prayed, as said in them (scriptSignature), or null
   * (not said in them yet): a Latin or Greek copy with these words holds no Latin or Greek
   * (ownWordsIn, 1.5 round 5).
   */
  private ownSig: string | null = null;
  /**
   * The language those own words are in (their playlist's `lang`; null: not known). When it is the
   * Latin or Greek asked for (the Latin site's reader, whose own words are the Latin), a copy with
   * the own words is that language itself (ownWordsAre, 1.5 round 6 repair).
   */
  private ownLang: string | null = null;
  /** A change of its language under way, or null. */
  private change: Change | null = null;
  /** A language given up on, to be asked for again by itself (askAgain), or null. */
  private retry: Retry | null = null;
  /**
   * Refused because too many ask at once: nothing is asked for before this moment (the answer's
   * Retry-After; 0: nothing waits). Each refusal sets it (turnIn): to its own turn, or to 0 when
   * it names none to wait for (no Retry-After, or one too long: againInMs), so an earlier one's
   * turn never stands for it. Kept from one prayer to the next; a real answer ends it. It holds
   * only the prayer that was refused (refusedThis, turnLeft).
   */
  private refusedUntil = 0;
  /**
   * The prayer being prepared or prayed was itself refused (a 429 came for it or its language).
   * A refusal of an earlier prayer holds nothing of this one: it asks at once, as start() does.
   */
  private refusedThis = false;
  /** The presses answered at once (Snapshot.press). */
  private presses = 0;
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
    const next = { ...this.snap, ...patch };
    // Offline as it was pressed: told only while that press prepares (Snapshot.fromPhone). Unset
    // as undefined, not deleted: usePlayer merges each snapshot into what it had.
    if (next.fromPhone && next.state !== "preparing") next.fromPhone = undefined;
    // The words a note put right kept for the screen reader while the prayer played (tell) are put
    // right too once it no longer plays (paused): nothing is prayed over then (1.5 round 6).
    const note = next.note;
    if (note?.named && next.state !== "playing" && next.state !== "waiting") {
      const { named: _kept, ...own } = note;
      next.note = own;
    }
    this.snap = next;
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
   * gone by without one (behind the lock screen the wait ends there too while anything plays, see
   * after()). `downloaded`: the download of what is asked, looked for as the question is asked
   * (downloadedAsAsked). There as it is asked for, it stands in once a page's patience
   * (PAGE_WAITS_MS) has gone by from the question without an answer, as a page shows the phone's
   * copy then, or at the moment it is found when that is later (1.5, round 4); `meanwhile` is told
   * when it is found with that patience still to run.
   */
  private loadWithin(
    target: PrayAlongTarget,
    abort: AbortController | null,
    slot: Slot,
    downloaded: Promise<Playlist | null>,
    meanwhile?: (p: Playlist) => void,
  ): Promise<Answer | Downloaded> {
    return new Promise<Answer | Downloaded>((resolve) => {
      const askedAt = this.clock.now();
      let deadline: Due | null = null;
      let settled = false;
      /** The question's wait is the one waited for in its slot (not given up: paused, stopped). */
      const waited = () => (slot === "change" ? this.changeDue : this.due) === deadline;
      const settle = (a: Answer | Downloaded) => {
        if (settled) return;
        settled = true;
        if (deadline && waited()) this.cancelDue(slot);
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
      void downloaded.then((p) => {
        // Still no answer, and still waited for: the download's moment comes before the deadline.
        // (A question given up meanwhile, paused or followed by another, no longer holds its slot:
        // its download neither stands in nor takes the place of what that slot waits for now.)
        if (!p || settled || !waited()) return;
        const wait = askedAt + PAGE_WAITS_MS - this.clock.now();
        if (wait <= 0) return settle({ downloaded: p });
        deadline = this.after(wait, () => settle({ downloaded: p }), slot);
        meanwhile?.(p);
      });
    });
  }

  /**
   * Tells the reader about the prayer's language (LanguageNote), once, in place of what was told
   * before (the words change where they stand). `quiet` (a language asked for again by itself):
   * the note standing only has its words put right, and is not said again. While the prayer plays
   * the screen reader's elements keep naming it as it was told (LanguageNote.named; set() puts them
   * right once it no longer plays): a focused element's new name would be said over the prayer.
   */
  private tell(
    kind: LanguageNoteKind,
    language: string | null,
    current = this.itemsLang,
    quiet = false,
  ) {
    const was = this.snap.note;
    if (quiet && was) {
      if (was.kind === kind && was.language === language && was.current === current) return;
      const plays = this.snap.state === "playing" || this.snap.state === "waiting";
      const told = was.named ?? { kind: was.kind, language: was.language, current: was.current };
      const same = told.kind === kind && told.language === language && told.current === current;
      const named = plays && !same ? { named: told } : {};
      this.set({ note: { n: was.n, kind, language, current, ...named } });
      return;
    }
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
    // A new prayer: not refused (yet). A refusal of the one before holds nothing of it.
    this.refusedThis = false;
    // Offline, downloaded without its audio (being made when it was downloaded): nothing on the
    // phone can be prayed, and nothing is asked. It says so at once, in one sentence the reader can
    // act on (the audio comes by itself once online), never "Preparing" first (1.5 round 7, F3).
    if (this.source.isOffline() && this.source.audioToFollow?.(target)) {
      this.showLock(null);
      this.set({
        key: targetKey(target),
        title,
        state: "error",
        error: "audioLater",
        index: 0,
        count: 0,
        rate,
        otherVoice: false,
        busy: false,
        chosen: target.chosen ?? null,
        note: null,
        press: ++this.presses,
      });
      return Promise.resolve();
    }
    return new Promise<void>((done) => {
      const prep: Prep = {
        target,
        title,
        since: this.clock.now(),
        asked: 0,
        abort: null,
        lock: null,
        silence: false,
        fallback: null,
        done,
      };
      this.prep = prep;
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
        press: undefined,
        // Offline: no "Preparing" is said, the phone's copy or why it cannot comes next (1.5.1).
        fromPhone: this.source.isOffline() ? true : undefined,
      });
      // Pressed anew: asked for at once, refused a moment ago or not (the phone's copy of it is
      // prayed at once then, see ask()).
      void this.ask();
    });
  }

  /**
   * Asks for the playlist once and acts on the answer: begins, waits and asks again (clips are
   * being made, or too many ask), or says why it cannot. Downloaded as it is asked for, the prayer
   * is prayed from the phone when no answer has come within a page's patience (loadWithin), with
   * silence playing and the lock screen showing it meanwhile (hush), at once when the answer says
   * its clips are being made in the download's language, and offline whatever copy of the answer
   * the phone kept (playDownloaded). An answer not here after ANSWER_MAX_MS is given up and asked
   * for again, within the two minutes (the wait for it ends behind the lock screen too while
   * anything plays, see after()); then a copy on the phone with every clip is prayed, or the prayer
   * is offline when the phone is, and otherwise says that no answer came (never "offline" while the
   * phone is online).
   */
  private async ask(): Promise<void> {
    const prep = this.prep;
    if (!prep || this.snap.state !== "preparing") return;
    const asked = ++prep.asked;
    const live = () =>
      this.prep === prep && prep.asked === asked && this.snap.state === "preparing";
    const abort = typeof AbortController === "function" ? new AbortController() : null;
    prep.abort = abort;
    const { target } = prep;
    // Looked for first, before the answer can be kept in its place (src/api/client.ts).
    const download = this.downloadedAsAsked(target);
    // A Latin or Greek downloaded before the prayer had it holds the reader's own words.
    const ownWords = download.then((p) => (p ? this.ownWordsIn(target, p) : false));
    const answer = await this.loadWithin(target, abort, "prayer", download, (p) =>
      this.hush(prep, p),
    );
    if (!live()) return;
    prep.abort = null;
    if ("downloaded" in answer) {
      // No answer within a page's patience, and the prayer is on the phone as it was asked for: it
      // is prayed from there, and nothing more is said (it is the prayer asked for). Its question
      // is given up: an answer that comes after all does nothing (live()). A Latin or Greek copy
      // that holds only the reader's own words is prayed as what it is, the reader's own language,
      // with why (no answer came about the Latin), and the Latin is asked for again later by
      // itself (1.5 round 5).
      abort?.abort();
      const own = await ownWords;
      if (!live()) return;
      if (own && prep.target.chosen) {
        const p = await this.asOwn(prep.target, answer.downloaded);
        if (!live()) return;
        this.begin(p, prep.title, false, undefined);
        return this.insteadOf("noAnswer", prep.target.chosen);
      }
      return this.beginAsked(prep, answer.downloaded);
    }
    if ("late" in answer) {
      abort?.abort();
      if (this.clock.now() - prep.since < POLL_MAX_MS) return this.ask();
      // Two minutes and no answer: a copy on the phone is prayed when it has every clip, first the
      // prayer itself as it was downloaded (playDownloaded), else it says why. Offline only when
      // the phone is; online, that no answer came, and never a copy said to be prayed "offline"
      // (in another voice: prayAlong.otherVoiceOffline).
      const kind = this.source.isOffline() ? "offline" : "noAnswer";
      if (await this.playDownloaded(prep, live, kind)) return;
      if (!live()) return;
      return this.fail(kind);
    }
    if ("error" in answer) return this.cannot(prep, live, (answer.error ?? {}) as NoAnswer);
    const { playlist: p, why } = answer.loaded;
    // The website answered (not the phone's copy): its turn has come.
    if (!why) this.refusedUntil = 0;
    const turn = why?.code === "rate_limited" ? this.turnIn(why) : undefined;
    const offline = this.source.isOffline() || why?.code === "offline";
    const problem = playlistProblem(p, (u) => this.source.localClip(u), offline);
    if (problem === null) return this.beginAsked(prep, p);
    // Round 4: the phone's copy came for want of an answer, without every clip: offline only when
    // the phone is; online, no answer came (never a copy said to be prayed "offline" either).
    const silent = this.silence();
    if (problem === "offline" && (await this.playDownloaded(prep, live, silent))) return;
    if (!live()) return;
    // The Latin or Greek asked for has a line that can never be said: never a partial prayer, the
    // reader's own language is asked for and prayed whole instead (as once under way).
    if ((problem === "missing" || problem === "unavailable") && prep.target.chosen) {
      return this.fallBack(prep);
    }
    if (problem !== "notReady") return this.fail(problem === "offline" ? silent : problem);
    // Clips are being made (a newer text than the one downloaded, when there is a download). On the
    // phone as it was asked for, the prayer is prayed from there at once: an answer that says the
    // clips are being made is no answer to wait for (1.5, round 4). Its download as it was when the
    // question was asked: this answer is kept in its place now. In the reader's own language, any
    // such download (one made before the prayer gained a text in the reader's language is still the
    // prayer, round 5). Asked in Latin or Greek, only one in the language being made (the website's
    // `lang`): a plain prayer asked in Latin before it had Latin was answered in the language its
    // text is shown in, `lang` and all, and the website is making its Latin now (asked again, as
    // before). A prayer that has no Latin is answered in its own words, `lang` and all: its download
    // is prayed at once. A novena, guide, Rosary, plan or sequence asked in Latin always answers
    // `lang` "la" (src/lib/pray-along/script.ts signLang), and its Sign of the Cross is added in
    // Latin, except where its own text already opens or closes with it: a novena day's text that
    // writes the Sign of the Cross out at both ends in English is kept as it is (wrapInSign:
    // opensWithSignOfTheCross and closesWithSignOfTheCross take the English words too). So such a
    // day with no Latin text is answered `lang` "la" in the reader's own words, word for word: a
    // download of it that holds exactly the reader's own words is not the prayer in Latin, and
    // waits for the Latin being made as any prayer without a Latin download does (round 6). Not
    // when the reader's own words are themselves the Latin (the Latin site: server.ts asks with
    // readerLanguage = liturgicalReaderLanguage(pageLang), so every prayer that has Latin answers
    // "la" in exactly their own words, with or without `chosen`): that download is the Latin, and is
    // prayed at once (ownWordsAsAsked, round 6 repair).
    const local = await download;
    if (!live()) return;
    const ownAsAsked = local !== null && (await this.ownWordsAsAsked(prep.target, local));
    if (!live()) return;
    if (local && (!prep.target.chosen || (sameLanguage(local, p) && !ownAsAsked))) {
      return this.beginAsked(prep, local);
    }
    prep.lock = { title: p.title || prep.title, album: p.album };
    if (turn !== undefined) return this.refused(prep, turn);
    if (this.askIn(prep, POLL_MS, false)) return;
    // Two minutes and the Latin or Greek still being made: the reader's own language is asked for
    // and prayed whole in its place, with why, as for one that cannot be had (fallBack; its own
    // download stands in for its clips being made too); the Latin is asked for again later.
    if (prep.target.chosen) return this.fallBack(prep);
    this.fail("unavailable");
  }

  /**
   * Begins the prayer asked for with `p`: the website's answer, or the prayer as it was downloaded
   * in its place. Nothing more is said (it is the prayer asked for), only why the reader's own
   * language stands in for a Latin or Greek that cannot be had whole (fallBack).
   */
  private beginAsked(prep: Prep, p: Playlist): void {
    this.begin(p, prep.title, false, prep.target.chosen);
    if (prep.fallback) this.insteadOf("none", prep.fallback);
  }

  /**
   * The prayer was found downloaded as it is asked for, and waits a page's patience for the
   * website's answer: meanwhile the lock screen shows it and silence plays, as while clips are
   * being made (askIn). So on a phone locked right after the press the player's updates end that
   * wait (Android fires no JS timers there), and the lock screen's controls are set while the app
   * is still in front.
   */
  private hush(prep: Prep, p: Playlist): void {
    prep.lock ??= { title: p.title || prep.title, album: p.album };
    this.showLock(prep.lock);
    if (!prep.silence) {
      prep.silence = true;
      this.backend.playSilence();
    }
  }

  /**
   * Asks now, or when its turn comes (this prayer refused: too many ask at once), silence playing
   * meanwhile. A refusal of an earlier prayer does not hold it (turnLeft).
   */
  private askPrep(prep: Prep): void {
    const wait = this.turnLeft();
    if (wait <= 0) return void this.ask();
    if (!this.askIn(prep, wait, true)) this.fail("busy");
  }

  /**
   * How long until this prayer may ask again (0: now): the turn of a refusal of this prayer, or of
   * a change of its language. A refusal that came for an earlier prayer holds nothing of this one
   * (pressed anew, it was asked for at once too: start()).
   */
  private turnLeft(): number {
    return this.refusedThis ? Math.max(0, this.refusedUntil - this.clock.now()) : 0;
  }

  /**
   * Prays the reader's own language in place of the Latin or Greek asked for, which cannot be had
   * whole: asks for it (its two minutes going on), and says so as it begins.
   */
  private fallBack(prep: Prep): void {
    prep.fallback = prep.target.chosen ?? null;
    prep.target = withChosen(prep.target, undefined);
    this.target = prep.target;
    this.askPrep(prep);
  }

  /**
   * The prayer begun in the reader's own language in place of the `chosen` Latin or Greek asked
   * for: says why (none; offline; online, no answer about it came), and asks for it again later by
   * itself (askAgain).
   */
  private insteadOf(kind: "none" | "offline" | "noAnswer", chosen: string) {
    this.tell(kind, chosen);
    const at = kind === "offline" ? 0 : this.clock.now() + LANGUAGE_RETRY_MS;
    this.retry = { chosen, at, gap: LANGUAGE_RETRY_MS };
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

  /**
   * Too many ask at once: its turn comes by itself in `ms` (turnIn) when that is soon (null: not
   * by itself), else the reader waits.
   */
  private refused(prep: Prep, ms: number | null) {
    if (ms === null || !this.askIn(prep, ms, true)) this.fail("busy");
  }

  /**
   * Refused because too many ask at once: how long until its turn (src/api/again.ts; null: not by
   * itself). Nothing more of this prayer is asked for before then: not by the prayer, a change of
   * its language, a language asked for again by itself or Resume (a prayer pressed anew is: the
   * phone's copy of it may begin it). A refusal that names no turn (null) leaves nothing to wait
   * for: an earlier refusal's turn, of another prayer, does not hold this one either (1.5, round 4).
   */
  private turnIn(why: NoAnswer): number | null {
    this.refusedThis = true;
    const ms = againInMs(why);
    this.refusedUntil = ms === null ? 0 : this.clock.now() + ms;
    return ms;
  }

  /**
   * No playlist came: with no answer, a copy downloaded otherwise plays (playDownloaded); else why
   * not. Round 4: no answer (the client's "offline") is offline only when the phone is; online,
   * the website did not answer, and that is what is said (silence).
   */
  private async cannot(prep: Prep, live: () => boolean, why: NoAnswer) {
    const { status, code } = why;
    if (code === "rate_limited") return this.refused(prep, this.turnIn(why));
    const silent = code === "offline" ? this.silence() : null;
    if (silent && (await this.playDownloaded(prep, live, silent))) return;
    if (!live()) return;
    this.fail(status === 404 ? "unavailable" : (silent ?? "failed"));
  }

  /**
   * Round 4: why no answer came, as it is said: "offline" only while the phone is offline (the
   * source's isOffline); otherwise the website did not answer ("noAnswer"), and the phone is
   * never said to be offline. The client's ApiError "offline" means only that no answer came.
   */
  private silence(): "offline" | "noAnswer" {
    return this.source.isOffline() ? "offline" : "noAnswer";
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
    if (itemsIn === undefined) this.keepOwn(p);
    this.album = p.album;
    this.resumeAt = 0;
    this.set({
      title: nameOf(p, title),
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
   * The prayer as it was downloaded, in the language and voice asked for, when every clip of it is
   * on the phone (null: it is not, or its copy cannot be read).
   */
  private async downloadedAsAsked(target: PrayAlongTarget): Promise<Playlist | null> {
    try {
      const p = await this.savedAsAsked(target);
      return p && playlistProblem(p, (u) => this.source.localClip(u), true) === null ? p : null;
    } catch {
      return null;
    }
  }

  /**
   * The prayer as it was downloaded in the language and voice asked for (saved), or null. Asked in
   * Latin or Greek with no copy of it whole on the phone, the reader's own download when the
   * website says its words are in that language (its `lang`): on the Latin site a prayer that has
   * Latin answers the reader in exactly the Latin, with or without `chosen` (server.ts
   * readerLanguage), and a prayer whose only text is Latin answers in it on any site. That copy is
   * the Latin itself. So the Latin is found while the phone has only the reader's own download of
   * it: the download refreshed in Greek forgot its Latin playlist, whose clips stay on the phone as
   * the own download's, and the Latin chosen again is downloaded again only seconds later (1.5
   * round 7, iPhone F2).
   */
  private async savedAsAsked(target: PrayAlongTarget): Promise<Playlist | null> {
    const whole = (p: Playlist | null) =>
      p !== null && playlistProblem(p, (u) => this.source.localClip(u), true) === null;
    const p = (await this.source.saved?.(target)) ?? null;
    if (!target.chosen || whole(p)) return p;
    const own = (await this.source.saved?.(withChosen(target, undefined))) ?? null;
    return own && (own.lang || null) === target.chosen && whole(own) ? own : p;
  }

  /** Keeps `p`, prayed in the reader's own language, as their own words (ownSig, ownLang). */
  private keepOwn(p: Playlist): void {
    this.ownSig = scriptSignature(p.items);
    this.ownLang = p.lang || null;
  }

  /**
   * `p`, a copy of `target` asked in Latin or Greek and known to hold only the reader's own words
   * (ownWordsIn), as what it is: their own language. One answered in the language asked, word for
   * word their own words (a novena day, ownWordsAsAsked), is named by the language of their own
   * words ("": not known), so the note says the prayer goes on in their language, not in the one
   * asked, and their own words are kept in their own language (1.5 round 6 repair).
   */
  private async asOwn(target: PrayAlongTarget, p: Playlist): Promise<Playlist> {
    if (!target.chosen || p.lang !== target.chosen) return p;
    const own = await this.ownWordsOf(target);
    return { ...p, lang: own?.lang ?? "" };
  }

  /**
   * The reader's own words of the prayer (scriptSignature) and the language they are in (null: not
   * known): as they were said in this prayer, else as they were downloaded (null: not known).
   */
  private async ownWordsOf(
    target: PrayAlongTarget,
  ): Promise<{ sig: string; lang: string | null } | null> {
    if (this.ownSig !== null && this.target && targetKey(this.target) === targetKey(target)) {
      return { sig: this.ownSig, lang: this.ownLang };
    }
    try {
      const p = (await this.source.saved?.(withChosen(target, undefined))) ?? null;
      return p ? { sig: scriptSignature(p.items), lang: p.lang || null } : null;
    } catch {
      return null;
    }
  }

  /**
   * `p`, a copy of `target` asked in Latin or Greek, holds word for word the reader's own words as
   * they were said in this prayer or downloaded, and those are not words of that language: the own
   * words' `lang` is not the one asked (or not known). False when the own words are not known, or
   * are in the language asked for: the Latin site's reader, whose own words are the Latin (the
   * website's server.ts asks with readerLanguage = liturgicalReaderLanguage(pageLang), and
   * resolvePrayerLanguage gives that reader the received Latin text with or without `chosen`), has
   * a Latin download with the own words that is the Latin itself (1.5 round 6 repair).
   */
  private async ownWordsAre(target: PrayAlongTarget, p: Playlist): Promise<boolean> {
    if (!target.chosen) return false;
    const own = await this.ownWordsOf(target);
    return own !== null && own.lang !== target.chosen && own.sig === scriptSignature(p.items);
  }

  /**
   * As far as the phone knows (1.5 round 5): `p`, a copy of `target` asked in Latin or Greek,
   * holds only the reader's own words: it was downloaded before the prayer had that language, so it
   * is no copy of that language, and the website may have it now. Known by its `lang`: a plain
   * prayer asked in Latin that has no Latin text answers in the language its text is shown in (the
   * website's prayerScript, shown.lang), while whatever has Latin, and every novena, guide, Rosary,
   * plan and sequence asked in Latin, answers "la" (signLang). Or known by its words: the reader's
   * own words as they were said in this prayer or downloaded, when those are not in that language
   * (ownWordsAre: a copy without a `lang`, or one answered "la" in the reader's own words, as a
   * novena day can be: ownWordsAsAsked).
   */
  private async ownWordsIn(target: PrayAlongTarget, p: Playlist): Promise<boolean> {
    if (!target.chosen) return false;
    if (p.lang && p.lang !== target.chosen) return true;
    return this.ownWordsAre(target, p);
  }

  /**
   * As far as the phone knows (1.5 round 6): `p`, a copy of `target` asked in Latin or Greek and
   * answered in that language (`lang`), holds word for word the reader's own words, and those are
   * in another language (ownWordsAre). A novena day with no text in that language whose own text
   * writes the Sign of the Cross out at both ends in English is answered so (src/lib/pray-along/
   * script.ts novenaDayScript, wrapInSign): it is no copy of that language, so while the website
   * makes that language it does not stand in for it. Not for the Latin site's reader, whose own
   * words are the Latin: every prayer that has Latin answers them "la" in exactly their own words,
   * and that copy is the Latin (round 6 repair). False when the own words are not known (nothing
   * said or downloaded in them).
   */
  private async ownWordsAsAsked(target: PrayAlongTarget, p: Playlist): Promise<boolean> {
    if (!target.chosen || (p.lang || null) !== target.chosen) return false;
    return this.ownWordsAre(target, p);
  }

  /**
   * Plays a copy on the phone in place of the website's answer, when every clip of it is there.
   * `why`: the phone is offline, or online no answer came in two minutes (noAnswer). First the
   * prayer itself as it was downloaded, whenever the website's answer could not be had: the copy
   * the client gives in its place is the last answer it kept under the download's key, perhaps one
   * that said the clips were being made, none of them on the phone (src/api/client.ts), so the
   * download as it was is looked for apart from it (asDownloaded.ts, 1.5 round 4); after two
   * minutes, one downloaded meanwhile (one there from the start was prayed after a page's
   * patience, ask()). Then, offline only, in the other voice (downloaded before the voice was
   * changed: the player says it is prayed offline); then, asked in Latin or Greek, in the reader's
   * own language (downloaded before they were chosen), in this voice, and offline in the other.
   * The reader's own language in place of the one asked for says why (offline, or that no answer
   * came: never "offline" while the phone is online, 1.5 polish).
   */
  private async playDownloaded(
    prep: Prep,
    live: () => boolean,
    why: "offline" | "noAnswer",
  ): Promise<boolean> {
    const { target } = prep;
    const offline = why === "offline";
    const own = target.chosen ? withChosen(target, undefined) : null;
    // In order: a copy of which prayer (null: none to try), in the other voice or not, and whether
    // it is tried.
    const copies: { copyOf: PrayAlongTarget | null; otherVoice: boolean; tried: boolean }[] = [
      { copyOf: target, otherVoice: false, tried: true },
      { copyOf: target, otherVoice: true, tried: offline },
      { copyOf: own, otherVoice: false, tried: true },
      { copyOf: own, otherVoice: true, tried: offline },
    ];
    for (const { copyOf, otherVoice, tried } of copies) {
      if (!copyOf || !tried) continue;
      let p: Playlist | null = null;
      try {
        // The prayer itself as it is asked for: its own download where that is the Latin (round 7).
        const copy = otherVoice
          ? this.source.otherVoice?.(copyOf)
          : copyOf === target
            ? this.savedAsAsked(copyOf)
            : this.source.saved?.(copyOf);
        p = (await copy) ?? null;
      } catch {
        p = null;
      }
      if (!live()) return false;
      if (!p || playlistProblem(p, (u) => this.source.localClip(u), true) !== null) continue;
      // A Latin or Greek copy of the reader's own words is prayed as their own language (round 5).
      const ownWords = copyOf === target && (await this.ownWordsIn(target, p));
      if (!live()) return false;
      const inOwnLanguage = copyOf === own || ownWords;
      if (ownWords) p = await this.asOwn(target, p);
      if (!live()) return false;
      this.begin(p, prep.title, otherVoice, inOwnLanguage ? undefined : target.chosen);
      if (inOwnLanguage && target.chosen) this.insteadOf(why, target.chosen);
      else if (prep.fallback) this.insteadOf("none", prep.fallback);
      return true;
    }
    return false;
  }

  private fail(error: PlayerError) {
    // Offline, and downloaded without its audio (found offline only once asked): the sentence that
    // says it comes by itself, not the one that asks the reader to download it (round 7, F3).
    const target = this.prep?.target ?? this.target;
    if (error === "offline" && target && this.source.audioToFollow?.(target)) error = "audioLater";
    this.endPrep();
    this.endChange();
    this.retry = null;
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
      this.retry = null;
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
    const line = this.items[index]?.type === "clip";
    // The new language's words are ready: they begin with the next line, after the pause before
    // it (the prayer's end stays its end).
    if (this.change?.ready && line) return this.switchTo(index);
    this.cancelDue();
    this.retryUntil = 0;
    this.resumeAt = 0;
    this.set({ index, state: "playing" });
    this.play();
    // A line begins: a language given up on is asked for again, once its moment has come.
    if (line) this.askAgain(false);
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
    // A change of its language under way: its two minutes stand still while paused.
    const change = this.change;
    if (change && change.since !== null) {
      const now = this.clock.now();
      change.spent += now - change.since;
      change.since = null;
      change.pausedAt = now;
    }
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
      // Paused while preparing: it asks again now (or when its turn comes, refused), for up to
      // another two minutes, with the silence of the wait playing again once an answer has said
      // the clips are being made or the prayer was found downloaded as it is asked for (hush).
      prep.since = this.clock.now();
      this.set({ state: "preparing" });
      if (prep.lock) {
        this.showLock(prep.lock);
        prep.silence = true;
        this.backend.playSilence();
      }
      this.askPrep(prep);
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
    // A change of its language goes on, its two minutes too, and asks again if it waited for
    // Resume; a language given up on is asked for again now.
    const change = this.change;
    if (!change) return this.askAgain(true);
    change.since = this.clock.now();
    change.pausedAt = null;
    if (change.askOnResume) {
      change.askOnResume = false;
      void this.askChange(change);
    }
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
    this.retry = null;
    this.items = [];
    this.target = null;
    this.itemsIn = undefined;
    this.itemsLang = null;
    this.ownSig = null;
    this.ownLang = null;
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
   * reader's own). Preparing, the prayer is asked for in it at once, its two minutes going on (this
   * prayer refused: when its turn comes). Under way (praying, waiting for a line, paused), it goes
   * on in the words it is saying until the new ones are ready, then in them from the start of the
   * part it has reached (parts.ts): never in silence, and never through preparing, finished or
   * idle, so it stays one prayer for the streak, Now praying, the lock screen and Magic Tap.
   * Anything else is left alone: the next prayer is asked in it. A language already asked for
   * changes nothing.
   */
  follow(chosen: string | null): void {
    const want = chosen ?? undefined;
    const prep = this.prep;
    if (prep) {
      if ((this.snap.chosen ?? undefined) === want) return;
      const asking = prep.target.chosen;
      prep.fallback = null;
      prep.target = withChosen(prep.target, want);
      this.target = prep.target;
      this.set({ chosen: want ?? null });
      // Asked in it already (the reader's own, in place of a Latin that cannot be had whole).
      if (asking === want) return;
      // Paused while preparing: Resume asks in it.
      if (this.snap.state !== "preparing") return;
      prep.asked++;
      prep.abort?.abort();
      prep.abort = null;
      // At once, unless this prayer was refused and its turn has not come: then when it comes. A
      // refusal of an earlier prayer holds nothing of this one (turnLeft).
      this.askPrep(prep);
      return;
    }
    const state = this.snap.state;
    if (state !== "playing" && state !== "waiting" && state !== "paused") return;
    if ((this.snap.chosen ?? undefined) === want) return;
    this.endChange(true);
    this.retry = null;
    // What was said of an earlier choice is no longer true.
    this.set({ chosen: want ?? null, note: null });
    // Back to the words it is saying (a change asked for a moment ago): nothing to change.
    if (want === this.itemsIn) return;
    this.newChange(want, null);
  }

  /**
   * Asks for the prayer in `chosen` while it is prayed (follow). `retried`: asked again by itself
   * after it was given up on, the wait it came after (null: the reader's change).
   */
  private newChange(chosen: string | undefined, retried: number | null): void {
    if (!this.target) return;
    const now = this.clock.now();
    const paused = this.snap.state === "paused";
    const change: Change = {
      chosen,
      target: withChosen(this.target, chosen),
      spent: 0,
      since: paused ? null : now,
      pausedAt: paused ? now : null,
      askOnResume: false,
      asked: 0,
      abort: null,
      toldWait: false,
      retried,
      ready: null,
    };
    this.change = change;
    void this.askChange(change);
  }

  /**
   * A language given up on (giveUp, insteadOf) is asked for again by itself, quietly: at a line's
   * start once its moment has come, at Resume (`atOnce`) at once; never while the phone is offline,
   * nor before the turn of a refusal of this prayer (the first line after it asks). One question
   * each time (askChange, changeLater): never a poll.
   */
  private askAgain(atOnce: boolean): void {
    const retry = this.retry;
    if (!retry || this.change || this.source.isOffline()) return;
    if (!atOnce && this.clock.now() < retry.at) return;
    if (this.turnLeft() > 0) return;
    this.retry = null;
    if (retry.chosen === this.itemsIn) return;
    this.newChange(retry.chosen, retry.gap);
  }

  /** The time a change has spent on its two minutes: paused, they stand still. */
  private spent(change: Change): number {
    return change.spent + (change.since === null ? 0 : this.clock.now() - change.since);
  }

  /**
   * Asks for the prayer in the new language once, and acts on the answer. A change the reader made
   * asks again while it is being made (changeLater); one asked again by itself asks only this once.
   * Downloaded in that language as it is asked for, the prayer goes on in the download when no
   * answer has come within a page's patience (loadWithin), at once when the answer says its clips
   * are being made in that language, and offline whatever copy of the answer the phone kept
   * (changeOffline) (1.5, round 4): the two minutes stand only where no download matches. Online, a
   * Latin or Greek download that holds only the words being said stands in for nothing.
   */
  private async askChange(change: Change): Promise<void> {
    if (this.change !== change) return;
    // This prayer refused because too many ask at once: nothing is asked before its turn.
    const turn = this.turnLeft();
    if (turn > 0) return this.changeLater(change, turn);
    const asked = ++change.asked;
    const live = () => this.change === change && change.asked === asked;
    const abort = typeof AbortController === "function" ? new AbortController() : null;
    change.abort = abort;
    const quiet = change.retried !== null;
    // Looked for first, before the answer can be kept in its place (src/api/client.ts).
    const download = this.downloadedAsAsked(change.target);
    // A Latin or Greek downloaded before the prayer had it holds the words the prayer is saying, or
    // the reader's own words (from Latin to a Greek of the own words, round 5): it does not stand in
    // for a website that does not answer, which may have it now (asked again for the two minutes,
    // as before), nor for one out of reach. Back to the reader's own language, those are the words
    // asked.
    const noNewWords = async (p: Playlist): Promise<boolean> =>
      change.chosen !== undefined &&
      (scriptSignature(p.items) === scriptSignature(this.items) ||
        (await this.ownWordsIn(change.target, p)));
    const standsIn = download.then(async (p) => (p && (await noNewWords(p)) ? null : p));
    const answer = await this.loadWithin(change.target, abort, "change", standsIn);
    if (!live()) return;
    change.abort = null;
    if ("downloaded" in answer) {
      // No answer within a page's patience, and the new language is on the phone as it is asked
      // for: the prayer goes on in it from there, as it would in the website's answer. Its question
      // is given up: an answer that comes after all does nothing (live()). The website did not
      // answer, so a refusal's turn stands.
      abort?.abort();
      if (this.changeWith(change, answer.downloaded, this.source.isOffline(), quiet)) return;
      // A file of it gone from the phone meanwhile (the download removed): asked for again.
      return this.askChange(change);
    }
    if ("late" in answer) {
      abort?.abort();
      // Asked again by itself: its one question had no answer (it is asked again later).
      if (quiet) return this.changeOffline(change, live, "noAnswer");
      // Paused, it asks again for up to two minutes, then waits for Resume (its own two minutes
      // stand still meanwhile).
      if (change.pausedAt !== null) {
        if (this.clock.now() - change.pausedAt < POLL_MAX_MS) return this.askChange(change);
        change.askOnResume = true;
        return;
      }
      if (this.spent(change) < POLL_MAX_MS) return this.askChange(change);
      return this.changeOffline(change, live, "noAnswer");
    }
    if ("error" in answer) {
      const why = (answer.error ?? {}) as NoAnswer;
      if (why.code === "rate_limited") return this.changeLater(change, this.turnIn(why));
      if (why.code === "offline") return this.changeOffline(change, live, this.silence(), standsIn);
      return this.giveUp(change, "none");
    }
    const { playlist: p, why } = answer.loaded;
    // The website answered (not the phone's copy): its turn has come.
    if (!why) this.refusedUntil = 0;
    const offline = this.source.isOffline() || why?.code === "offline";
    // The phone's copy in place of an answer (offline, or the website out of reach) that holds no
    // words of that language (a download made before the prayer had it) is no answer about it: not
    // "nothing to change" (round 5, probe PT4). The prayer goes on as it is and says why.
    const copyOfNothing = offline && why !== undefined && (await noNewWords(p));
    if (!live()) return;
    if (!copyOfNothing && this.changeWith(change, p, offline, quiet)) return;
    if (offline) return this.changeOffline(change, live, this.silence(), standsIn);
    // Being made. On the phone as it was downloaded in the language being made, with words of its
    // own there, the prayer goes on in that at once: an answer that says the clips are being made
    // is no answer to wait for (1.5, round 4). Its download as it was when the question was asked:
    // this answer is kept in its place now. (A download in another language, or with only the words
    // the prayer is saying, made before the prayer had words in that language, is not gone on to:
    // the website is making them.)
    // Back to the reader's own language, any download of the prayer goes on (one made before the
    // prayer gained a text in the reader's language too: round 5, probe PT6).
    // In Latin or Greek, not one holding the words being said, and only one in the language being
    // made (the website's `lang`: a plain prayer's copy of the reader's own words keeps theirs),
    // nor one in that language that holds word for word the reader's own words in another language
    // (a novena day answered so before it had that language: ownWordsAsAsked, round 6; the Latin
    // site's reader's own words are the Latin, and their Latin download is gone on to: round 6
    // repair).
    const local = await download;
    const fresh =
      local !== null &&
      (change.chosen === undefined ||
        (scriptSignature(local.items) !== scriptSignature(this.items) &&
          !(await this.ownWordsAsAsked(change.target, local))));
    if (!live()) return;
    if (
      local &&
      fresh &&
      (change.chosen === undefined || sameLanguage(local, p)) &&
      this.changeWith(change, local, false, quiet)
    ) {
      return;
    }
    // Being made: the prayer goes on in the words it is saying meanwhile, and asks again (the
    // reader's change; one asked again by itself waits for its next time, changeLater). Asked again
    // by itself, the note standing is never turned back to "being prepared" (round 5, iPhone F8):
    // "cannot be prayed aloud right now" stays; one that says the phone is offline or that no answer
    // came is no longer true (the website answered), so its words are put right where they stand,
    // to "cannot be prayed aloud right now", and not said again (round 5 repair, probe VR1).
    if (quiet) {
      const was = this.snap.note;
      const chosen = change.chosen ?? null;
      if (
        chosen !== null &&
        was?.language === chosen &&
        (was.kind === "offline" || was.kind === "noAnswer")
      ) {
        this.tell("none", chosen, this.itemsLang, true);
      }
    } else if (!change.toldWait) {
      change.toldWait = true;
      this.tell("wait", change.chosen ?? (p.lang || null), this.itemsLang);
    }
    this.changeLater(change, why?.code === "rate_limited" ? this.turnIn(why) : POLL_MS);
  }

  /**
   * The new language's words `p` (the website's answer, or the download of it; `offline`: whether
   * the phone can play only what is on it): the prayer goes on in them once the line being said
   * ends (changeTo), or there is nothing to change (they are the words it is saying), or a line
   * still to come can never be said (given up). False: not to be gone on in yet (being made, or
   * offline and not on the phone).
   */
  private changeWith(change: Change, p: Playlist, offline: boolean, quiet: boolean): boolean {
    // The prayer has no words of its own in that language (no Latin, say): nothing to change.
    if (scriptSignature(p.items) === scriptSignature(this.items)) {
      this.items = p.items;
      this.itemsIn = change.chosen;
      this.endChange(true);
      // Told it was being prepared, or asked again by itself: the note standing says it cannot
      // be had (its words change where they stand).
      if (change.toldWait || quiet) this.tell("none", change.chosen ?? null, this.itemsLang, quiet);
      return true;
    }
    const at = followFrom(this.items, this.snap.index, p.items);
    // A line still to come in it can never be said: the prayer goes on in the words it is saying.
    if (!p.items.some((i) => i.type === "clip") || missingFrom(p.items, at)) {
      this.giveUp(change, "none");
      return true;
    }
    if (readyFrom(p.items, at, (u) => this.source.localClip(u), offline)) {
      this.changeTo(change, p, false);
      return true;
    }
    return false;
  }

  /**
   * Asks again in `ms` (null: not by itself) within the change's two minutes, which stand still
   * while the prayer is paused; past them it gives up. Paused, it asks for up to two minutes more,
   * then waits for Resume, and never gives up. Only a change the reader made asks again so: one
   * asked again by itself has asked its one question, and is asked again after twice its wait
   * (askAgain), the note standing as it is (each question for clips not made yet files a demand
   * with the website).
   */
  private changeLater(change: Change, ms: number | null): void {
    if (this.change !== change) return;
    if (change.retried !== null) return this.giveUp(change, null);
    if (ms === null) return this.giveUp(change, "none");
    if (change.pausedAt !== null) {
      if (this.clock.now() - change.pausedAt + ms > POLL_MAX_MS) {
        change.askOnResume = true;
        return;
      }
    } else if (this.spent(change) + ms > POLL_MAX_MS) {
      return this.giveUp(change, "none");
    }
    this.after(ms, () => void this.askChange(change), "change");
  }

  /**
   * Offline, or no answer in two minutes: first the new language as it was downloaded in this
   * voice, when the website's answer could not be had (`download`, looked for with the question:
   * the copy the client gives in place of the answer may be a website's answer kept since under its
   * key, src/api/client.ts); then, offline, its copy downloaded in the other voice, when what is
   * left of the prayer is all on the phone; else the prayer goes on as it is, and says why: offline
   * only when the phone is (round 4: an answer that did not come is not the phone's being offline,
   * silence()), else that no answer came. Online, the other voice's copy is not gone on to: it is
   * said to be prayed "offline" (prayAlong.otherVoiceOffline), and the phone is not.
   */
  private async changeOffline(
    change: Change,
    live: () => boolean,
    why: "offline" | "noAnswer",
    download?: Promise<Playlist | null>,
  ): Promise<void> {
    const offline = why === "offline" || this.source.isOffline();
    if (download) {
      const local = await download;
      if (!live()) return;
      if (local && this.changeWith(change, local, true, change.retried !== null)) return;
    }
    let p: Playlist | null = null;
    try {
      p = offline ? ((await this.source.otherVoice?.(change.target)) ?? null) : null;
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
    this.giveUp(change, offline || this.source.isOffline() ? "offline" : "noAnswer");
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
    // The note standing (being prepared, or why it could not be had) is not taken away: "now"
    // takes its place, so the screen reader resting on it keeps its place (PrayAlongNote).
    this.endChange(true);
    this.retry = null;
    this.run++;
    this.cancelDue();
    this.retryUntil = 0;
    this.resumeAt = 0;
    this.items = p.items;
    this.itemsIn = change.chosen;
    this.itemsLang = p.lang || null;
    if (change.chosen === undefined) this.keepOwn(p);
    const paused = this.snap.state === "paused";
    // Told it was being prepared, or that it could not be had: told it is here (at once, the chip
    // and the voice say it).
    const now: LanguageNote | null =
      change.toldWait || change.retried !== null
        ? {
            n: ++this.notes,
            kind: "now",
            language: change.chosen ?? (p.lang || null),
            current: this.itemsLang,
          }
        : this.snap.note;
    this.set(
      paused
        ? { index: at, count: p.items.length, otherVoice, note: now }
        : { index: at, count: p.items.length, otherVoice, note: now, state: "playing" },
    );
    if (!paused) return this.play();
    const item = p.items[at];
    this.reload = item?.type === "clip";
    if (item?.type === "pause") this.pauseLeft = item.ms;
    if (wasLine) this.backend.cueSilence();
  }

  /**
   * The new language cannot be had: the prayer goes on in the words it is saying, and says why, in
   * place of what was said before (`kind` null: what stands stays, as when a language asked for
   * again by itself is still being made). It is asked for again by itself later (askAgain):
   * offline, once the phone is online; else after LANGUAGE_RETRY_MS, twice as long after each time
   * again.
   */
  private giveUp(change: Change, kind: "none" | "offline" | "noAnswer" | null): void {
    if (this.change !== change) return;
    this.endChange(true);
    const quiet = change.retried !== null;
    if (kind) this.tell(kind, change.chosen ?? null, this.itemsLang, quiet);
    const gap =
      change.retried === null
        ? LANGUAGE_RETRY_MS
        : Math.min(change.retried * 2, LANGUAGE_RETRY_MAX_MS);
    const at = kind === "offline" && !quiet ? 0 : this.clock.now() + gap;
    this.retry = { chosen: change.chosen, at, gap };
  }

  /**
   * The change under way is over (made, given up, another asked for, or the prayer ended). `keep`:
   * the note standing stays, as what follows tells in its place.
   */
  private endChange(keep = false): void {
    const change = this.change;
    if (!change) return;
    this.change = null;
    change.abort?.abort();
    change.abort = null;
    this.cancelDue("change");
    // It is no longer being prepared.
    if (!keep && this.snap.note?.kind === "wait") this.set({ note: null });
  }

  /** The album line for the lock screen (a novena's name on its days). */
  get albumTitle(): string | null {
    return this.album;
  }
}
