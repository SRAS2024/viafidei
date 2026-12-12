/**
 * Favorites, settings and My parish follow the member between their phones and the
 * website while signed in (docs/api-v1.md §7.2–7.3). Everything works signed out; a sync
 * never removes something the member made here and the account has not seen.
 *
 * - Favorites: changes made while signed in wait in `pending` (kept across launches) and
 *   reach the account when online. A merge keeps the union, except a favorite the account
 *   had at the last merge (`synced`) and no longer has: that one was removed elsewhere.
 * - Settings: the first time, this phone takes the account's values; afterwards a change here is
 *   sent at once, and later if it could not be (kept across launches). Each change is noted from
 *   the first moment of a launch and of a login (watchChanges), and only what the member changed
 *   here is sent, never the rest with it (docs/api-v1.md §7.3), so what this phone has not heard
 *   of yet is never replaced by what it has. An account created on this phone starts from the
 *   phone instead: what its member saw here is saved to the new account (adoptPhoneSettings).
 * - A sync that finishes after its account signed out changes nothing on the phone.
 * - "Your parish is no longer listed" (`myParishWithdrawn`) comes from the account and stays
 *   until the member chooses a parish or dismisses it (`PATCH myParishWithdrawn: null`).
 * - A favorite withdrawn with nothing in its place stays, marked, until the member removes it.
 * - The goals, journals and milestones written here (1.4) wait in their own stores, which send
 *   them (sendWaitingGoals and the like). The steps of a goal ticked here go after the rest.
 * - What waits here also goes as soon as the internet is back, and before the login on this
 *   phone ends (1.4, sendWhatWaits). What cannot go then waits on the member's shelf for their
 *   next login here (src/account/shelf.ts).
 * - A server that takes no more for now (429: it counts by the minute), or is in trouble, is asked
 *   again by itself, when it said or after a minute, until nothing is left (`keepTrying`).
 * - A 403 `agreement_required` pauses all of this until the Agreement is accepted. It never opens
 *   the page that asks, which might stand over a prayer: that comes at a calm moment
 *   (AccountGate in app/_layout.tsx).
 * - The days of prayer (1.4) have a file of their own: ./prayerDays.ts.
 */
import * as Network from "expo-network";
import { AppState } from "react-native";

import { promptAgreement } from "@/account/agreementPrompt";
import {
  AccountApi,
  type ServerFavorite,
  type ServerSavedReading,
  type ServerSettings,
  type SettingsPatch,
} from "@/api/account";
import { ApiError, isAgreementHold } from "@/api/errors";
import { getGoalsApi, goalFailure, type GoalFailure } from "@/api/goals";
import type { ItemType } from "@/api/types";
import { inTurn } from "@/goals/inTurn";
import type { Goal, GoalTick } from "@/goals/model";
import { deviceLocaleTags } from "@/i18n";
import { isLocale, resolveLocale } from "@/i18n/locales";
import { isOnline } from "@/parish/online";
import {
  FOLLOWING,
  stillSignedIn,
  useAccount,
  type Following,
  type UnsentSettings,
} from "@/store/account";
import {
  useFavorites,
  favoriteKey,
  newestFirst,
  type Favorite,
  type FavoriteOp,
} from "@/store/favorites";
import { findGoal, goalGone, sendWaitingGoals, takeUnsentGoals, useGoals } from "@/store/goals";
import { sendWaitingJournals, takeUnsentJournals } from "@/store/journals";
import { sendWaitingMilestones, takeUnsentMilestones } from "@/store/milestones";
import { fromPhone } from "@/store/phone";
import { prayerDaysWaiting, usePrayerDays } from "@/store/prayerDays";
import {
  forgetSavedReadings,
  readingKey,
  readingRef,
  useSavedReadings,
  type SavedReading,
  type SavedReadingOp,
} from "@/store/savedReadings";
import {
  CHURCHES,
  DEFAULT_SETTINGS,
  PRAYER_LANGUAGES,
  useSettings,
  type Church,
  type ParishNotice,
  type PrayerLanguage,
} from "@/store/settings";
import { syncPrayerDaysWith } from "./prayerDays";

let api: AccountApi | null = null;
export function setAccountApi(a: AccountApi): void {
  api = a;
}

/**
 * The server held a write until the current Agreement is accepted: the account's syncing
 * pauses (what was waiting stays waiting), and accepting it resumes.
 */
function holdForAgreement(): void {
  useAccount.getState().setAgreementRequired(true);
}

/** When the server takes more again, should it not say. */
const MINUTE_MS = 60_000;

/**
 * What to do after `e` kept something from going: once the server takes it again, or may be
 * reached again, `send` goes on with what is left. Anything else (a refusal, the Agreement, the
 * end of the login) is not for trying again.
 */
function keepTrying(send: () => Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  const after = (e: unknown): void => {
    if (!(e instanceof ApiError) || (e.status !== 0 && e.status !== 429 && e.status < 500)) return;
    stop();
    timer = setTimeout(() => void send(), e.retryAfter ? e.retryAfter * 1000 : MINUTE_MS);
  };
  return { after, stop };
}

const favoritesAgain = keepTrying(() => syncFavorites());
const readingsAgain = keepTrying(() => syncSavedReadings());
const prayerDaysAgain = keepTrying(() => syncPrayerDays());
const ticksAgain = keepTrying(() => syncGoalTicks());
const settingsAgain = keepTrying(() => syncSettings());
const AGAIN = [favoritesAgain, readingsAgain, prayerDaysAgain, ticksAgain, settingsAgain];

/** The member whose account takes what is made here now; null: nobody is, or the Agreement waits. */
function syncedFor(): string | null {
  const { user, agreementRequired } = useAccount.getState();
  return user && !agreementRequired ? user.id : null;
}

/**
 * One run at a time of what follows the member (`run`), and none while there is nobody to sync
 * for. Asked again meanwhile, the run on its way is the answer (a sign-in asks at the moment the
 * sync starts its own first run), and it goes on while something waits that was made since it
 * began. Asked for the next member while the last one's is ending, theirs follows it.
 */
function oneAtATime(
  waits: () => boolean,
  run: (a: AccountApi, userId: string) => Promise<void>,
): () => Promise<void> {
  let going: { userId: string; done: Promise<void>; again: boolean } | null = null;
  const ask = (): Promise<void> => {
    const userId = syncedFor();
    const a = api;
    if (!a || !userId) return Promise.resolve();
    if (going) {
      going.again = true;
      return going.userId === userId ? going.done : going.done.then(ask);
    }
    const now = { userId, done: Promise.resolve(), again: false };
    now.done = (async () => {
      do {
        now.again = false;
        await run(a, userId);
      } while (now.again && waits() && syncedFor() === userId);
    })().finally(() => {
      going = null;
    });
    going = now;
    return now.done;
  };
  return ask;
}

/**
 * Whether the server held a write of `userId` for the Agreement; then it is as above, unless
 * their login has ended meanwhile: it says nothing about who is here now.
 */
function heldOf(userId: string | null, e: unknown): boolean {
  if (!isAgreementHold(e)) return false;
  if (stillSignedIn(userId)) holdForAgreement();
  return true;
}

/**
 * The server held what the member has just asked for (a photo, a name, a goal): the Agreement
 * is shown each time, so a press is never answered by nothing, also once it is known that the
 * Agreement waits.
 */
export function showAgreement(): void {
  useAccount.getState().setAgreementRequired(true);
  promptAgreement("asked");
}

/**
 * A refused account write from a screen (a photo, a name): when the server held it for the
 * Agreement (403 agreement_required), the Agreement is shown. True when it was such a hold.
 */
export function heldForAgreement(e: unknown): boolean {
  if (!isAgreementHold(e)) return false;
  showAgreement();
  return true;
}

/**
 * A refused account write whose reason is said by the page that takes over, so the screen that
 * asked says nothing of its own: the Agreement, as above, or the landing, when the server had
 * ended the login (src/onboarding/farewell.ts).
 */
export function saidElsewhere(e: unknown): boolean {
  if (heldForAgreement(e)) return true;
  return e instanceof ApiError && e.status === 401 && useAccount.getState().user === null;
}

/**
 * Pure and tested: the favorites after merging the account's list with this phone's. `waiting`:
 * the changes made here since the account was asked. They are sent next, and stand.
 */
export function mergeFavorites(
  local: Favorite[],
  server: ServerFavorite[],
  synced: string[],
  firstMerge: boolean,
  waiting: readonly FavoriteOp[] = [],
): { items: Favorite[]; toPut: FavoriteOp[]; synced: string[] } {
  const wasSynced = new Set(firstMerge ? [] : synced);
  const here = new Map(waiting.map((w) => [favoriteKey(w.type, w.slug), w.op]));
  const ours = new Map(local.map((l) => [favoriteKey(l.type, l.slug), l]));
  const items: Favorite[] = [];
  const toPut: FavoriteOp[] = [];
  const seen = new Set<string>();
  for (const s of server) {
    const k = favoriteKey(s.item.type, s.item.slug);
    if (seen.has(k)) continue;
    seen.add(k);
    if (here.get(k) === "delete") continue;
    const mine = ours.get(k);
    items.push({
      id: s.item.id,
      type: s.item.type as ItemType,
      slug: s.item.slug,
      title: s.item.title || mine?.title || s.item.slug,
      subtitle: s.item.subtitle ?? mine?.subtitle,
      savedAt: s.savedAt || mine?.savedAt || new Date().toISOString(),
      // Withdrawn with nothing in its place: shown as "no longer listed" until removed.
      ...(s.withdrawn && typeof s.withdrawn === "object"
        ? { withdrawn: { reason: s.withdrawn.reason ?? null } }
        : {}),
    });
  }
  const onServer = [...seen];
  for (const l of local) {
    const k = favoriteKey(l.type, l.slug);
    if (seen.has(k)) continue;
    const put = here.get(k) === "put";
    if (wasSynced.has(k) && !put) continue; // removed on another device or the website
    seen.add(k);
    items.push(l);
    if (!put) toPut.push({ op: "put", type: l.type, slug: l.slug });
  }
  items.sort(newestFirst);
  return { items, toPut, synced: onServer };
}

/**
 * Sends the waiting changes of `userId` in order, until none is left (true) or the rest has to
 * wait: offline, held, or their login ended (the next member's account never gets them). What
 * went leaves the queue; a change made meanwhile stays in it.
 */
async function sendFavorites(a: AccountApi, userId: string): Promise<boolean> {
  const before = useFavorites.getState().pending;
  const gone = new Set<FavoriteOp>();
  for (const op of before) {
    if (!stillSignedIn(userId)) return false;
    try {
      if (op.op === "put") await a.putFavorite(op.type, op.slug);
      else await a.deleteFavorite(op.type, op.slug);
    } catch (e) {
      // Held for the Agreement: everything waits.
      if (heldOf(userId, e)) break;
      // A favorite of an item that no longer exists is dropped; anything else waits.
      if (!(e instanceof ApiError && (e.status === 404 || e.status === 400))) {
        favoritesAgain.after(e);
        break;
      }
    }
    gone.add(op);
  }
  if (!stillSignedIn(userId)) return false;
  // The account knows these now: one that it no longer has later was removed elsewhere.
  const put = [...gone].filter((op) => op.op === "put").map((op) => favoriteKey(op.type, op.slug));
  useFavorites.setState((s) => ({
    pending: s.pending.filter((op) => !gone.has(op)),
    synced: [...new Set([...s.synced, ...put])],
  }));
  return gone.size === before.length;
}

export const syncFavorites = oneAtATime(
  () => useFavorites.getState().pending.length > 0,
  async (a, userId) => {
    const firstMerge = useAccount.getState().syncedUserId !== userId;
    try {
      if (!(await sendFavorites(a, userId))) return;
      const server = await a.favorites();
      // Signed out meanwhile: the answer was that account's, and is not drawn here.
      if (!stillSignedIn(userId)) return;
      const { items, synced, pending, replaceAll } = useFavorites.getState();
      const merged = mergeFavorites(items, server, synced, firstMerge, pending);
      replaceAll(merged.items, merged.synced, [...pending, ...merged.toPut]);
      if (firstMerge) useAccount.getState().setSyncedUserId(userId);
      if (merged.toPut.length) await sendFavorites(a, userId);
    } catch (e) {
      if (!heldOf(userId, e)) favoritesAgain.after(e);
    }
  },
);

// ---------------------------------------------------------------------------------------
// Saved readings (1.3, docs/api-v1.md §7.9)

/**
 * Pure and tested: the account's saved readings as this phone keeps them, newest saved first,
 * with the changes made here while the list was on its way (`waiting`, sent next) on top.
 */
export function mergeSavedReadings(
  server: readonly ServerSavedReading[],
  local: readonly SavedReading[],
  waiting: readonly SavedReadingOp[],
): SavedReading[] {
  const now = new Date().toISOString();
  const theirs = new Map<string, SavedReading>();
  for (const s of server) {
    const ref = readingRef(s);
    if (!ref || theirs.has(readingKey(ref))) continue;
    const title = typeof s.title === "string" ? s.title : "";
    theirs.set(readingKey(ref), { ...ref, title, savedAt: s.savedAt || now });
  }
  const ours = new Map(local.map((l) => [readingKey(l), l]));
  /** Saved here and not there yet, the newest last. */
  const added = new Map<string, SavedReading>();
  for (const op of waiting) {
    const list = theirs.has(op.key) ? theirs : added;
    if (op.op === "delete") {
      list.delete(op.key);
      continue;
    }
    const savedAt = (list.get(op.key) ?? ours.get(op.key))?.savedAt ?? now;
    list.set(op.key, { ...op.ref, title: op.title, savedAt });
  }
  return [...[...added.values()].reverse(), ...theirs.values()];
}

/**
 * Sends the waiting changes of `userId` in order; stops (keeping the rest) when offline, held for
 * the Agreement, when their login ends, or when the server has no saved readings yet (404 on the
 * route itself: they stay here and go later). Only a reading the website refuses (400) is dropped.
 */
async function flushReadings(
  a: AccountApi,
  ops: SavedReadingOp[],
  userId: string,
): Promise<SavedReadingOp[]> {
  const left = [...ops];
  while (left.length && stillSignedIn(userId)) {
    const op = left[0]!;
    try {
      if (op.op === "put") await a.putSavedReading(op.ref, op.title);
      else await a.deleteSavedReading(op.ref);
    } catch (e) {
      if (heldOf(userId, e)) break;
      if (!(e instanceof ApiError && e.status === 400)) {
        readingsAgain.after(e);
        break;
      }
    }
    left.shift();
  }
  return left;
}

export const syncSavedReadings = oneAtATime(
  () => useSavedReadings.getState().pending.length > 0,
  async (a, userId) => {
    // Another account's readings never reach this one.
    const owner = useSavedReadings.getState().owner;
    if (owner !== null && owner !== userId) forgetSavedReadings();
    const before = useSavedReadings.getState().pending;
    try {
      const left = await flushReadings(a, before, userId);
      if (!stillSignedIn(userId)) return;
      // What was sent leaves the queue; a change made meanwhile replaces an older one.
      const meanwhile = useSavedReadings.getState().pending.filter((p) => !before.includes(p));
      useSavedReadings
        .getState()
        .setPending([...left.filter((l) => !meanwhile.some((m) => m.key === l.key)), ...meanwhile]);
      if (left.length) return;
      const server = await a.savedReadings();
      if (!stillSignedIn(userId)) return;
      const now = useSavedReadings.getState();
      now.replaceAll(userId, mergeSavedReadings(server, now.items, now.pending), now.pending);
    } catch (e) {
      // Offline, or no saved readings on this server yet (404): the list here stays as it is.
      if (!heldOf(userId, e)) readingsAgain.after(e);
    }
  },
);

/** The days the member prayed (1.4): see ./prayerDays.ts. */
export function syncPrayerDays(): Promise<void> {
  return api ? syncPrayerDaysWith(api, prayerDaysAgain.after) : Promise.resolve();
}

// ---------------------------------------------------------------------------------------
// Goals: the steps ticked here (1.4, docs/api-v1.md §7.11)

/** A tick the server can never take: it goes back, and the goal's page says why. */
const REFUSED: readonly GoalFailure[] = ["missing", "completed", "invalid"];

let ticksRun: Promise<GoalFailure | null> | null = null;

/**
 * Sends the waiting ticks, oldest first, until none is left; null then, else why the rest still
 * wait (no internet, too many requests, the Agreement). Mark complete waits for this, so it
 * asks the server also while the Agreement is known to wait.
 */
export function sendGoalTicks(): Promise<GoalFailure | null> {
  ticksRun ??= runGoalTicks().finally(() => {
    ticksRun = null;
  });
  return ticksRun;
}

async function runGoalTicks(): Promise<GoalFailure | null> {
  ticksAgain.stop();
  const userId = useAccount.getState().user?.id ?? null;
  const mine = () => stillSignedIn(userId) && useGoals.getState().owner === userId;
  while (mine()) {
    const tick = useGoals.getState().ticks[0];
    if (!tick) break;
    try {
      const goal = await inTurn(mine, () =>
        getGoalsApi().updateStep(tick.goalId, tick.stepId, { isCompleted: tick.isCompleted }),
      );
      if (!mine()) return null;
      // What was sent leaves; a newer tick of the same step, made meanwhile, stays and follows.
      useGoals.getState().dropTicks((k) => k === tick);
      renew(goal);
    } catch (e) {
      if (!mine()) return null;
      const failure = goalFailure(e, false);
      if (REFUSED.includes(failure)) {
        await takeBack(tick, failure, mine);
        continue;
      }
      if (failure === "agreement") holdForAgreement();
      // More than a minute's worth (a long checklist ticked offline): the rest follows by itself.
      ticksAgain.after(e);
      useGoals.getState().setTicksHeld(true);
      return failure;
    }
  }
  if (mine()) useGoals.getState().setTicksHeld(false);
  return null;
}

/**
 * A goal as the account has it now. One that this phone does not have (a tick from before the
 * last Log out was sent) comes with its list: alone it would look like the whole of it.
 */
function renew(goal: Goal): void {
  if (findGoal(useGoals.getState(), goal.id)) useGoals.getState().keep(goal, "changed");
}

/** A refused tick: the goal is asked for as it now is (its step, or the goal itself, has gone). */
async function takeBack(tick: GoalTick, failure: GoalFailure, mine: () => boolean): Promise<void> {
  useGoals
    .getState()
    .dropTicks((k) => k === tick || (failure === "completed" && k.goalId === tick.goalId));
  useGoals.getState().setRefused(tick.goalId, failure);
  try {
    // In its turn too: an answer from before a change of the member's would undo it.
    const goal = await inTurn(mine, () => getGoalsApi().get(tick.goalId));
    if (mine()) renew(goal);
  } catch (e) {
    if (mine() && goalFailure(e, false) === "missing") goalGone(tick.goalId);
  }
}

/** The ticks with the rest of the syncing: nothing is asked while none waits, or while held. */
export async function syncGoalTicks(): Promise<void> {
  const { user, agreementRequired } = useAccount.getState();
  const { owner, ticks } = useGoals.getState();
  if (!user || agreementRequired || owner !== user.id || !ticks.length) return;
  await sendGoalTicks();
}

// ---------------------------------------------------------------------------------------
// Settings

/** What the member changed here and the account has not heard of: only that is sent. */
const unsent = () => useAccount.getState().unsent;
const settingsWait = () => {
  const { settings, parish, church, notice } = unsent();
  return settings.length > 0 || parish || church || notice !== null;
};
/** Counts the member's changes here: one made while a PATCH is on its way is not in it. */
let changesHere = 0;
let applyingServer = false;

function changedHere({ settings = [], ...more }: Partial<UnsentSettings>): void {
  changesHere += 1;
  const all = FOLLOWING.filter((f) => settings.includes(f) || unsent().settings.includes(f));
  useAccount.getState().setUnsent({ ...more, settings: all });
}

/** Pure and tested: the account's "no longer listed" notice as this phone keeps it. */
export function noticeFromServer(
  w: ServerSettings["myParishWithdrawn"],
): ParishNotice | null | undefined {
  if (w === undefined) return undefined;
  if (!w || typeof w.id !== "string" || typeof w.name !== "string" || !w.name) return null;
  return {
    id: w.id,
    name: w.name,
    nameOriginal: typeof w.nameOriginal === "string" ? w.nameOriginal : null,
    reason: typeof w.reason === "string" ? w.reason : null,
    source: "account",
  };
}

/** Pure and tested: the account's settings as this phone's settings fields. */
export function settingsFromServer(
  s: ServerSettings,
  deviceTags: string[],
): Partial<ReturnType<typeof useSettings.getState>> {
  const out: Partial<ReturnType<typeof useSettings.getState>> = {};
  if (s.language && isLocale(s.language)) {
    // "Same as phone" stays when the phone already speaks the account's language.
    out.locale = resolveLocale(null, deviceTags) === s.language ? null : s.language;
  }
  if (s.prayerLanguage === null) out.prayerLanguage = null;
  else if ((PRAYER_LANGUAGES as readonly string[]).includes(s.prayerLanguage ?? "")) {
    out.prayerLanguage = s.prayerLanguage as PrayerLanguage;
  }
  if (s.theme === "light" || s.theme === "dark" || s.theme === "system") out.appearance = s.theme;
  if (s.audioVoice === "female" || s.audioVoice === "male") out.voice = s.audioVoice;
  if (s.audioRate === 1 || s.audioRate === 1.25 || s.audioRate === 1.5) out.rate = s.audioRate;
  // The Church whose calendar the member chose (on the website or another phone); none
  // chosen yet leaves this phone's.
  if (typeof s.church === "string" && (CHURCHES as readonly string[]).includes(s.church)) {
    out.church = s.church as Church;
  }
  if (s.myParish && typeof s.myParish.id === "string") {
    out.myParish = {
      id: s.myParish.id,
      slug: s.myParish.slug,
      title: s.myParish.title,
      designationLabel: s.myParish.designationLabel,
      place: s.myParish.place ?? null,
      country: s.myParish.country ?? null,
      url: s.myParish.url,
    };
  } else if (s.myParish === null) out.myParish = null;
  // A server from before the notice leaves it out: what this phone knows stays.
  const notice = noticeFromServer(s.myParishWithdrawn);
  if (notice !== undefined) out.parishNotice = notice;
  return out;
}

type SettingsHere = Pick<
  ReturnType<typeof useSettings.getState>,
  Following | "myParish" | "church"
>;

/** Each setting that follows the account, as the server takes it. */
const AS_SENT: Record<Following, (s: SettingsHere, deviceTags: string[]) => SettingsPatch> = {
  locale: (s, deviceTags) => ({ language: resolveLocale(s.locale, deviceTags) }),
  prayerLanguage: (s) => ({ prayerLanguage: s.prayerLanguage }),
  appearance: (s) => ({ theme: s.appearance }),
  voice: (s) => ({ audioVoice: s.voice }),
  rate: (s) => ({ audioRate: s.rate }),
};

/**
 * Pure and tested: the PATCH for what of this phone's settings the member changed here (`changed`),
 * and the notice's dismissal when there is one to send.
 */
export function settingsPatchFor(
  s: SettingsHere,
  deviceTags: string[],
  changed: UnsentSettings,
): SettingsPatch {
  return {
    ...Object.assign({}, ...changed.settings.map((name) => AS_SENT[name](s, deviceTags))),
    ...(changed.parish ? { myParish: s.myParish ? { id: s.myParish.id } : null } : {}),
    ...(changed.church ? { church: s.church } : {}),
    ...(changed.notice !== null ? { myParishWithdrawn: null } : {}),
  };
}

async function pushSettings(a: AccountApi, userId: string): Promise<void> {
  const patch = settingsPatchFor(useSettings.getState(), deviceLocaleTags(), unsent());
  const before = changesHere;
  // Changed again while it was on its way: all of it is sent once more.
  const heard = () => {
    if (stillSignedIn(userId) && changesHere === before) useAccount.getState().setUnsent(null);
  };
  try {
    await a.patchSettings(patch);
    heard();
  } catch (e) {
    if (heldOf(userId, e) || !stillSignedIn(userId)) return;
    settingsAgain.after(e);
    if (!(e instanceof ApiError)) return;
    // 422: the parish is no longer published. 400 with the dismissal or the Church: a server
    // from before them. Either way the account keeps the rest.
    const dropParish = e.status === 422 && "myParish" in patch;
    const dropOlder = e.status === 400 && ("myParishWithdrawn" in patch || "church" in patch);
    if (!dropParish && !dropOlder) return;
    // The phone's parish is no longer published: said here as "no longer listed" (as a
    // parish page answering 410 says it), never erased silently by the next sync.
    const refused = dropParish ? useSettings.getState().myParish : null;
    if (refused && refused.id === patch.myParish?.id) {
      applyWithoutSending(() =>
        useSettings.setState({
          myParish: null,
          parishNotice: {
            id: refused.id,
            name: refused.title,
            nameOriginal: null,
            reason: null,
            source: "phone",
          },
        }),
      );
    }
    const { myParish, myParishWithdrawn: _dismissal, church, ...rest } = patch;
    const less = {
      ...rest,
      ...(!dropParish && "myParish" in patch ? { myParish } : {}),
      ...(!dropOlder && church ? { church } : {}),
    };
    try {
      if (Object.keys(less).length) await a.patchSettings(less);
      heard();
    } catch (again) {
      if (!heldOf(userId, again)) settingsAgain.after(again);
    }
  }
}

/**
 * "Same as device", and the phone speaks another language than when its member's settings were
 * last looked at: their change, as if chosen here. The account names a language, so without this
 * it would hand the old one back, and "Same as device" would end as a choice nobody made.
 */
function notePhoneLanguage(firstMerge: boolean): void {
  const before = useAccount.getState().phoneLanguage;
  const now = resolveLocale(null, deviceLocaleTags());
  if (now === before) return;
  useAccount.setState({ phoneLanguage: now });
  if (before !== null && !firstMerge && useSettings.getState().locale === null) {
    changedHere({ settings: ["locale"] });
  }
}

export const syncSettings = oneAtATime(settingsWait, async (a, userId) => {
  const firstMerge = useAccount.getState().settingsUserId !== userId;
  notePhoneLanguage(firstMerge);
  if (settingsWait() && !firstMerge) return pushSettings(a, userId);
  // Asked again once what they had changed here is back (src/account/door.ts).
  if (useAccount.getState().settingsAwaited === userId) return;
  const was = useSettings.getState();
  try {
    const server = await a.settings();
    // Signed out meanwhile: that account's settings are not applied here.
    if (!server || !stillSignedIn(userId)) return;
    const local = useSettings.getState();
    const next = settingsFromServer(server, deviceLocaleTags());
    // What the member changed here that the account has not heard of stays (a first answer may
    // have been long in coming), and so does what changed while this one was on its way.
    const { settings, parish, church } = unsent();
    const mine = [...settings, ...(parish ? ["myParish"] : []), ...(church ? ["church"] : [])];
    for (const key of Object.keys(next) as (keyof typeof next)[]) {
      if (mine.includes(key) || local[key] !== was[key]) delete next[key];
    }
    // A parish chosen here before signing in is kept when the account has none (choosing it
    // also ends the account's "no longer listed" notice).
    const keepLocalParish = firstMerge && !server.myParish && local.myParish;
    if (keepLocalParish) {
      delete next.myParish;
      next.parishNotice = null;
    }
    // A notice dismissed here and not yet sent does not come back meanwhile.
    const dismissed = unsent().notice;
    if (dismissed && next.parishNotice?.id === dismissed) next.parishNotice = null;
    // What this phone found itself (its parish refused or withdrawn) stays until the member
    // dismisses it or a parish is chosen, here or on another device.
    if (next.parishNotice === null && local.parishNotice?.source === "phone" && !server.myParish) {
      delete next.parishNotice;
    }
    applyWithoutSending(() => useSettings.setState(next));
    useAccount.getState().setSettingsUserId(userId);
    if (keepLocalParish) changedHere({ parish: true });
    if (settingsWait()) await pushSettings(a, userId);
  } catch (e) {
    if (!heldOf(userId, e)) settingsAgain.after(e);
  }
});

/** What whoever makes an account has before their eyes as they do: the app's language and look. */
const IN_SIGHT: readonly Following[] = ["locale", "appearance"];

/**
 * An account just created on this phone starts from the phone: the look, the language, the
 * prayer language, voice and speed, a parish chosen here and a Church chosen here are saved
 * to it (it has none of its own yet), rather than its defaults replacing them on the phone.
 * Favorites saved here go to it as before.
 *
 * `another`: somebody else was logged in here before. What was theirs has left the phone
 * (src/account/door.ts), and the new account starts with what its member saw, nothing more.
 */
export function adoptPhoneSettings(userId: string, another = false): void {
  const s = useSettings.getState();
  useAccount.getState().setSyncedUserId(userId);
  useAccount.getState().setSettingsUserId(userId);
  changedHere({
    settings: another ? IN_SIGHT : FOLLOWING,
    parish: Boolean(s.myParish),
    church: s.church !== DEFAULT_SETTINGS.church,
  });
}

let pushLater: ReturnType<typeof setTimeout> | undefined;
let started = false;

function schedulePush(): void {
  clearTimeout(pushLater);
  pushLater = setTimeout(() => {
    if (settingsWait()) void syncSettings();
  }, 800);
}

/**
 * Changes made for the member, not by them (their parish moved to the parish that took its
 * place, or this phone found it withdrawn): applied here, never sent to the account, which
 * already knows.
 */
export function applyWithoutSending(change: () => void): void {
  const was = applyingServer;
  applyingServer = true;
  try {
    change();
  } finally {
    applyingServer = was;
  }
}

/**
 * The member dismissed "Your parish is no longer listed". One from the account is cleared
 * there too (`PATCH myParishWithdrawn: null`, which also clears a My parish still pointing
 * at the withdrawn parish); one this phone found is only this phone's.
 */
export function dismissParishNotice(): void {
  const notice = useSettings.getState().parishNotice;
  if (!notice) return;
  useSettings.getState().setParishNotice(null);
  if (notice.source !== "account" || !useAccount.getState().user) return;
  changedHere({ notice: notice.id });
  schedulePush();
}

/**
 * Another account signs in here, or this one was deleted (and tests): what the sync remembers
 * starts empty, so nothing meant for one account (a dismissal, a parish change) is ever sent to
 * another.
 */
export function resetSync(): void {
  clearTimeout(pushLater);
  for (const { stop } of AGAIN) stop();
  useAccount.getState().setUnsent(null);
  useAccount.getState().setSyncedUserId(null);
  useAccount.getState().setSettingsUserId(null);
  applyingServer = false;
}

/** The words waiting here: goals first, because an entry of the journal may be about a new one. */
async function sendWords(): Promise<void> {
  if (takeUnsentGoals()) await sendWaitingGoals();
  if (takeUnsentJournals()) await sendWaitingJournals();
  if (takeUnsentMilestones()) await sendWaitingMilestones();
}

const wordsWait = () =>
  [takeUnsentGoals, takeUnsentJournals, takeUnsentMilestones].some((take) => take() !== null);

/**
 * Everything in step with the account, one after the other: at launch, on each return to the app,
 * and after signing in, creating an account or accepting the Agreement.
 */
export function syncNow(): void {
  void syncSettings()
    .then(syncFavorites)
    .then(syncSavedReadings)
    .then(syncPrayerDays)
    .then(() => (syncedFor() ? sendWords() : undefined))
    .then(syncGoalTicks);
}

/**
 * What was made here and has still to reach the account, sent now; null when nothing waits that
 * the account would take (nothing is asked then).
 */
export function sendWhatWaits(): Promise<unknown> | null {
  const { user, agreementRequired: held } = useAccount.getState();
  if (!user) return null;
  const going = [
    !held && settingsWait() ? syncSettings() : null,
    !held && useFavorites.getState().pending.length ? syncFavorites() : null,
    !held && useSavedReadings.getState().pending.length ? syncSavedReadings() : null,
    prayerDaysWaiting(held) ? syncPrayerDays() : null,
    !held && wordsWait() ? sendWords() : null,
    !held && useGoals.getState().ticks.length ? syncGoalTicks() : null,
  ].filter((g) => g !== null);
  return going.length ? Promise.allSettled(going) : null;
}

let watching: (() => void) | null = null;

/**
 * Notes what the member changes here, and sends it soon after. From the first moment of a launch:
 * what is changed while the server has not yet said who they are is neither lost nor taken back.
 */
export function watchChanges(): () => void {
  if (watching) return watching;
  const mine = () => useAccount.getState().user !== null;
  const soon = (send: () => Promise<unknown>) => void setTimeout(() => void send(), 300);
  const unsubscribe = [
    useSettings.subscribe((s, prev) => {
      if (applyingServer || fromPhone() || !mine()) return;
      const settings = FOLLOWING.filter((name) => s[name] !== prev[name]);
      const parish = s.myParish?.id !== prev.myParish?.id;
      const church = s.church !== prev.church;
      if (!settings.length && !parish && !church) return;
      changedHere({
        settings,
        ...(parish ? { parish } : null),
        ...(church ? { church } : null),
      });
      schedulePush();
    }),
    useFavorites.subscribe((s, prev) => {
      if (s.edits !== prev.edits && mine()) soon(syncFavorites);
    }),
    useSavedReadings.subscribe((s, prev) => {
      if (s.edits !== prev.edits && mine()) soon(syncSavedReadings);
    }),
    usePrayerDays.subscribe((s, prev) => {
      if (s.edits !== prev.edits && mine()) soon(syncPrayerDays);
    }),
    useGoals.subscribe((s, prev) => {
      if (s.edits !== prev.edits && mine()) soon(syncGoalTicks);
    }),
  ];
  watching = () => {
    watching = null;
    for (const stop of unsubscribe) stop();
    for (const { stop } of AGAIN) stop();
    clearTimeout(pushLater);
  };
  return watching;
}

/** Once per run: syncs on launch and each return to the app, and sends changes as made. */
export function startAccountSync(): () => void {
  if (started) return () => undefined;
  started = true;
  const unwatch = watchChanges();
  syncNow();
  const app = AppState.addEventListener("change", (st) => {
    if (st === "active") syncNow();
  });
  // Android tells of every change of the signal: only the internet's coming back counts.
  let online: boolean | null = null;
  const network = Network.addNetworkStateListener((now) => {
    const back = isOnline(now) && online !== true;
    online = isOnline(now);
    if (back) void sendWhatWaits();
  });
  return () => {
    started = false;
    app.remove();
    network.remove();
    unwatch();
  };
}
