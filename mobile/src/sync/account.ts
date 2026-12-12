/**
 * Favorites, settings and My parish follow the member between their phones and the
 * website while signed in (docs/api-v1.md §7.2–7.3). Everything works signed out; a sync
 * never removes something the member made here and the account has not seen.
 *
 * - Favorites: changes made while signed in wait in `pending` (kept across launches) and
 *   reach the account when online. A merge keeps the union, except a favorite the account
 *   had at the last merge (`synced`) and no longer has: that one was removed elsewhere.
 * - Settings: the first merge on this phone takes the account's values; afterwards a change
 *   here is sent at once (and again on launch if it could not be sent). My parish and the
 *   calendar's Church are sent only when the member changed them here, never echoed
 *   (docs/api-v1.md §7.3). An account created on this phone starts from the phone instead:
 *   its settings are saved to the new account (adoptPhoneSettings).
 * - A sync that finishes after its account signed out changes nothing on the phone.
 * - "Your parish is no longer listed" (`myParishWithdrawn`) comes from the account and stays
 *   until the member chooses a parish or dismisses it (`PATCH myParishWithdrawn: null`).
 * - A favorite withdrawn with nothing in its place stays, marked, until the member removes it.
 * - The steps of a goal ticked here (1.4) wait in the goals' store and go after the rest.
 * - What waits here also goes as soon as the internet is back, and before the login on this
 *   phone ends (1.4, sendWhatWaits).
 * - A 403 `agreement_required` pauses all of this until the Agreement is accepted.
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
import type { GoalTick } from "@/goals/model";
import { deviceLocaleTags } from "@/i18n";
import { isLocale, resolveLocale } from "@/i18n/locales";
import { isOnline } from "@/parish/online";
import { stillSignedIn, useAccount } from "@/store/account";
import { useFavorites, favoriteKey, type Favorite, type FavoriteOp } from "@/store/favorites";
import { goalGone, useGoals } from "@/store/goals";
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
 * pauses (what was waiting stays waiting) and the Agreement is shown; accepting it resumes.
 */
function holdForAgreement(): void {
  const was = useAccount.getState().agreementRequired;
  useAccount.getState().setAgreementRequired(true);
  if (!was) promptAgreement("held-write");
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

/** Pure and tested: the favorites after merging the account's list with this phone's. */
export function mergeFavorites(
  local: Favorite[],
  server: ServerFavorite[],
  synced: string[],
  firstMerge: boolean,
): { items: Favorite[]; toPut: FavoriteOp[]; synced: string[] } {
  const serverKeys = new Set(server.map((s) => favoriteKey(s.item.type, s.item.slug)));
  const wasSynced = new Set(firstMerge ? [] : synced);
  const items: Favorite[] = [];
  const toPut: FavoriteOp[] = [];
  const seen = new Set<string>();
  for (const s of server) {
    const k = favoriteKey(s.item.type, s.item.slug);
    if (seen.has(k)) continue;
    seen.add(k);
    const mine = local.find((l) => favoriteKey(l.type, l.slug) === k);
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
  for (const l of local) {
    const k = favoriteKey(l.type, l.slug);
    if (seen.has(k) || serverKeys.has(k)) continue;
    if (wasSynced.has(k)) continue; // removed on another device or the website
    seen.add(k);
    items.push(l);
    toPut.push({ op: "put", type: l.type, slug: l.slug });
  }
  items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return { items, toPut, synced: [...serverKeys] };
}

/** Sends the waiting changes; stops (keeping the rest) when offline or held. */
async function flush(a: AccountApi, ops: FavoriteOp[]): Promise<FavoriteOp[]> {
  const left = [...ops];
  while (left.length) {
    const op = left[0]!;
    try {
      if (op.op === "put") await a.putFavorite(op.type, op.slug);
      else await a.deleteFavorite(op.type, op.slug);
    } catch (e) {
      // Held for the Agreement: everything waits, and the Agreement is shown.
      if (isAgreementHold(e)) {
        holdForAgreement();
        break;
      }
      // A favorite of an item that no longer exists is dropped; anything else waits.
      if (!(e instanceof ApiError && (e.status === 404 || e.status === 400))) break;
    }
    left.shift();
  }
  return left;
}

let favoritesRun: Promise<void> | null = null;

export function syncFavorites(): Promise<void> {
  if (!api || !useAccount.getState().user || useAccount.getState().agreementRequired) {
    return Promise.resolve();
  }
  const a = api;
  favoritesRun ??= (async () => {
    const userId = useAccount.getState().user?.id ?? null;
    const firstMerge = useAccount.getState().syncedUserId !== userId;
    try {
      const fav = useFavorites.getState();
      const left = await flush(a, fav.pending);
      if (!stillSignedIn(userId)) return;
      if (left.length) {
        useFavorites.setState({ pending: left });
        return;
      }
      const server = await a.favorites();
      // Signed out meanwhile: the answer was that account's, and is not drawn here.
      if (!stillSignedIn(userId)) return;
      const now = useFavorites.getState();
      // Changes made while this ran stay waiting for the next run.
      const madeMeanwhile = now.pending.filter((p) => !fav.pending.includes(p));
      const merged = mergeFavorites(now.items, server, now.synced, firstMerge);
      const stillLeft = await flush(a, merged.toPut);
      if (!stillSignedIn(userId)) return;
      useFavorites
        .getState()
        .replaceAll(
          merged.items,
          [
            ...merged.synced,
            ...merged.toPut
              .filter((p) => !stillLeft.includes(p))
              .map((p) => favoriteKey(p.type, p.slug)),
          ],
          [...stillLeft, ...madeMeanwhile],
        );
      if (firstMerge && userId) useAccount.getState().setSyncedUserId(userId);
    } catch (e) {
      if (isAgreementHold(e) && stillSignedIn(userId)) holdForAgreement();
    }
  })().finally(() => {
    favoritesRun = null;
  });
  return favoritesRun;
}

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
  const out: SavedReading[] = [];
  const seen = new Set<string>();
  for (const s of server) {
    const ref = readingRef(s);
    if (!ref || seen.has(readingKey(ref))) continue;
    seen.add(readingKey(ref));
    out.push({
      ...ref,
      title: typeof s.title === "string" ? s.title : "",
      savedAt: s.savedAt || new Date().toISOString(),
    });
  }
  for (const op of waiting) {
    const at = out.findIndex((i) => readingKey(i) === op.key);
    if (op.op === "delete") {
      if (at >= 0) out.splice(at, 1);
      continue;
    }
    const savedAt =
      (at >= 0 ? out[at]!.savedAt : local.find((l) => readingKey(l) === op.key)?.savedAt) ??
      new Date().toISOString();
    const kept: SavedReading = { ...op.ref, title: op.title, savedAt };
    if (at >= 0) out[at] = kept;
    else out.unshift(kept);
  }
  return out;
}

/**
 * Sends the waiting changes in order; stops (keeping the rest) when offline, held for the
 * Agreement, or when the server has no saved readings yet (404 on the route itself: they stay
 * here and go later). Only a reading the website refuses (400) is dropped.
 */
async function flushReadings(a: AccountApi, ops: SavedReadingOp[]): Promise<SavedReadingOp[]> {
  const left = [...ops];
  while (left.length) {
    const op = left[0]!;
    try {
      if (op.op === "put") await a.putSavedReading(op.ref, op.title);
      else await a.deleteSavedReading(op.ref);
    } catch (e) {
      if (isAgreementHold(e)) {
        holdForAgreement();
        break;
      }
      if (!(e instanceof ApiError && e.status === 400)) break;
    }
    left.shift();
  }
  return left;
}

let readingsRun: Promise<void> | null = null;
/** Asked again while a run was on its way: one more run follows it. */
let readingsAgain = false;

export function syncSavedReadings(): Promise<void> {
  if (!api || !useAccount.getState().user || useAccount.getState().agreementRequired) {
    return Promise.resolve();
  }
  if (readingsRun) {
    readingsAgain = true;
    return readingsRun;
  }
  const a = api;
  readingsRun = (async () => {
    const userId = useAccount.getState().user?.id ?? null;
    if (!userId) return;
    // Another account's readings never reach this one.
    const owner = useSavedReadings.getState().owner;
    if (owner !== null && owner !== userId) forgetSavedReadings();
    const before = useSavedReadings.getState().pending;
    try {
      const left = await flushReadings(a, before);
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
      if (isAgreementHold(e) && stillSignedIn(userId)) holdForAgreement();
    }
  })().finally(() => {
    readingsRun = null;
    if (readingsAgain) {
      readingsAgain = false;
      void syncSavedReadings();
    }
  });
  return readingsRun;
}

/** The days the member prayed (1.4): see ./prayerDays.ts. */
export function syncPrayerDays(): Promise<void> {
  return api ? syncPrayerDaysWith(api) : Promise.resolve();
}

// ---------------------------------------------------------------------------------------
// Goals: the steps ticked here (1.4, docs/api-v1.md §7.11)

/** A tick the server can never take: it goes back, and the goal's page says why. */
const REFUSED: readonly GoalFailure[] = ["missing", "completed", "invalid"];

let ticksRun: Promise<GoalFailure | null> | null = null;
/** Set when the server takes no more changes for now (429): what waits goes when it does again. */
let ticksLater: ReturnType<typeof setTimeout> | undefined;
/** When that is, should the server not say. */
const MINUTE_MS = 60_000;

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
  clearTimeout(ticksLater);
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
      useGoals.getState().keep(goal, "changed");
    } catch (e) {
      if (!mine()) return null;
      const failure = goalFailure(e, false);
      if (REFUSED.includes(failure)) {
        await takeBack(tick, failure, mine);
        continue;
      }
      if (failure === "agreement") holdForAgreement();
      // More than a minute's worth (a long checklist ticked offline): the rest follows by itself.
      if (failure === "rate_limited") {
        const seconds = e instanceof ApiError ? e.retryAfter : undefined;
        ticksLater = setTimeout(() => void syncGoalTicks(), seconds ? seconds * 1000 : MINUTE_MS);
      }
      useGoals.getState().setTicksHeld(true);
      return failure;
    }
  }
  if (mine()) useGoals.getState().setTicksHeld(false);
  return null;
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
    if (mine()) useGoals.getState().keep(goal, "changed");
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

let settingsDirty = false;
/** The member changed My parish here since the account last heard: only then is it sent. */
let myParishDirty = false;
/**
 * The member chose the calendar's Church here since the account last heard: only then is it
 * sent, so the phone's default never replaces a Church chosen on the website.
 */
let churchDirty = false;
/** The account's "no longer listed" notice the member dismissed here, not yet sent. */
let dismissPending: string | null = null;
let applyingServer = false;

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

/**
 * Pure and tested: the PATCH for this phone's settings. My parish and the Church go only when
 * the member changed them here; the notice's dismissal only when there is one to send.
 */
export function settingsPatchFor(
  s: Pick<
    ReturnType<typeof useSettings.getState>,
    "locale" | "prayerLanguage" | "appearance" | "voice" | "rate" | "myParish"
  > & { church?: Church },
  deviceTags: string[],
  opts: { parishChanged: boolean; dismissNotice: boolean; churchChanged?: boolean },
): SettingsPatch {
  return {
    language: resolveLocale(s.locale, deviceTags),
    prayerLanguage: s.prayerLanguage,
    theme: s.appearance,
    audioVoice: s.voice,
    audioRate: s.rate,
    ...(opts.parishChanged ? { myParish: s.myParish ? { id: s.myParish.id } : null } : {}),
    ...(opts.churchChanged && s.church ? { church: s.church } : {}),
    ...(opts.dismissNotice ? { myParishWithdrawn: null } : {}),
  };
}

function settingsPatch(): SettingsPatch {
  return settingsPatchFor(useSettings.getState(), deviceLocaleTags(), {
    parishChanged: myParishDirty,
    churchChanged: churchDirty,
    dismissNotice: dismissPending !== null,
  });
}

async function pushSettings(a: AccountApi): Promise<void> {
  const patch = settingsPatch();
  try {
    await a.patchSettings(patch);
    settingsDirty = false;
    if ("myParish" in patch) myParishDirty = false;
    if ("church" in patch) churchDirty = false;
    if ("myParishWithdrawn" in patch) dismissPending = null;
  } catch (e) {
    if (isAgreementHold(e)) return holdForAgreement();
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
    try {
      await a.patchSettings({
        ...rest,
        ...(!dropParish && "myParish" in patch ? { myParish } : {}),
        ...(!dropOlder && church ? { church } : {}),
      });
      settingsDirty = false;
      myParishDirty = false;
      churchDirty = false;
      dismissPending = null;
    } catch {
      // Waits for the next launch.
    }
  }
}

let settingsRun: Promise<void> | null = null;

/**
 * One settings sync at a time: a sign-up or sign-in asks (syncNow) at the moment the sync
 * starts its own first run, and both share one request.
 */
export function syncSettings(): Promise<void> {
  settingsRun ??= runSettingsSync().finally(() => {
    settingsRun = null;
  });
  return settingsRun;
}

async function runSettingsSync(): Promise<void> {
  if (!api || !useAccount.getState().user || useAccount.getState().agreementRequired) return;
  const userId = useAccount.getState().user?.id ?? null;
  const firstMerge = useAccount.getState().syncedUserId !== userId;
  if (settingsDirty && !firstMerge) return pushSettings(api);
  try {
    const server = await api.settings();
    // Signed out meanwhile: that account's settings are not applied here.
    if (!server || !stillSignedIn(userId)) return;
    const local = useSettings.getState();
    const next = settingsFromServer(server, deviceLocaleTags());
    // A parish chosen here before signing in is kept when the account has none (choosing it
    // also ends the account's "no longer listed" notice).
    const keepLocalParish = firstMerge && !server.myParish && local.myParish;
    if (keepLocalParish) {
      delete next.myParish;
      next.parishNotice = null;
    }
    // A notice dismissed here and not yet sent does not come back meanwhile.
    if (dismissPending && next.parishNotice?.id === dismissPending) next.parishNotice = null;
    // What this phone found itself (its parish refused or withdrawn) stays until the member
    // dismisses it or a parish is chosen, here or on another device.
    if (next.parishNotice === null && local.parishNotice?.source === "phone" && !server.myParish) {
      delete next.parishNotice;
    }
    applyingServer = true;
    useSettings.setState(next);
    applyingServer = false;
    if (keepLocalParish) {
      myParishDirty = true;
      await pushSettings(api);
    } else if (dismissPending) await pushSettings(api);
  } catch (e) {
    applyingServer = false;
    if (isAgreementHold(e) && stillSignedIn(userId)) holdForAgreement();
  }
}

/**
 * An account just created on this phone starts from the phone: the look, the language, the
 * prayer language, voice and speed, a parish chosen here and a Church chosen here are saved
 * to it (it has none of its own yet), rather than its defaults replacing them on the phone.
 * Favorites saved here go to it as before.
 */
export function adoptPhoneSettings(userId: string): void {
  const s = useSettings.getState();
  useAccount.getState().setSyncedUserId(userId);
  settingsDirty = true;
  myParishDirty = Boolean(s.myParish);
  churchDirty = s.church !== DEFAULT_SETTINGS.church;
}

let pushLater: ReturnType<typeof setTimeout> | undefined;
let started = false;

function schedulePush(): void {
  clearTimeout(pushLater);
  pushLater = setTimeout(() => {
    const { user, agreementRequired } = useAccount.getState();
    if (api && user && !agreementRequired) void pushSettings(api);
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
  dismissPending = notice.id;
  settingsDirty = true;
  schedulePush();
}

/**
 * Signed out (and tests): what the sync remembers between runs starts empty, so nothing
 * meant for one account (a dismissal, a parish change) is ever sent to another.
 */
export function resetSettingsSync(): void {
  clearTimeout(pushLater);
  settingsDirty = false;
  myParishDirty = false;
  churchDirty = false;
  dismissPending = null;
  applyingServer = false;
}

/**
 * Everything in step with the account, one after the other: at launch, on each return to the app,
 * and after signing in, creating an account or accepting the Agreement.
 */
export function syncNow(): void {
  void syncSettings()
    .then(syncFavorites)
    .then(syncSavedReadings)
    .then(syncPrayerDays)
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
    !held && settingsDirty ? syncSettings() : null,
    !held && useFavorites.getState().pending.length ? syncFavorites() : null,
    !held && useSavedReadings.getState().pending.length ? syncSavedReadings() : null,
    prayerDaysWaiting(held) ? syncPrayerDays() : null,
    !held && useGoals.getState().ticks.length ? syncGoalTicks() : null,
  ].filter((g) => g !== null);
  return going.length ? Promise.allSettled(going) : null;
}

/** Once per run: syncs on launch and each return to the app, and sends changes as made. */
export function startAccountSync(): () => void {
  if (started) return () => undefined;
  started = true;
  syncNow();
  const app = AppState.addEventListener("change", (st) => {
    if (st === "active") syncNow();
  });
  const unsubSettings = useSettings.subscribe((s, prev) => {
    if (applyingServer || !useAccount.getState().user) return;
    const parishChanged = s.myParish?.id !== prev.myParish?.id;
    const churchChanged = s.church !== prev.church;
    const changed =
      parishChanged ||
      churchChanged ||
      s.locale !== prev.locale ||
      s.prayerLanguage !== prev.prayerLanguage ||
      s.appearance !== prev.appearance ||
      s.voice !== prev.voice ||
      s.rate !== prev.rate;
    if (!changed) return;
    if (parishChanged) myParishDirty = true;
    if (churchChanged) churchDirty = true;
    settingsDirty = true;
    schedulePush();
  });
  const unsubFav = useFavorites.subscribe((s, prev) => {
    if (s.pending.length > prev.pending.length && useAccount.getState().user) {
      setTimeout(() => void syncFavorites(), 300);
    }
  });
  const unsubReadings = useSavedReadings.subscribe((s, prev) => {
    if (s.edits !== prev.edits && useAccount.getState().user) {
      setTimeout(() => void syncSavedReadings(), 300);
    }
  });
  const unsubPrayerDays = usePrayerDays.subscribe((s, prev) => {
    if (s.edits !== prev.edits && useAccount.getState().user) {
      setTimeout(() => void syncPrayerDays(), 300);
    }
  });
  const unsubGoals = useGoals.subscribe((s, prev) => {
    if (s.edits !== prev.edits && useAccount.getState().user) {
      setTimeout(() => void syncGoalTicks(), 300);
    }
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
    unsubSettings();
    unsubFav();
    unsubReadings();
    unsubPrayerDays();
    unsubGoals();
    network.remove();
    clearTimeout(ticksLater);
    clearTimeout(pushLater);
  };
}
