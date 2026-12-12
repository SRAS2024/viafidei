/**
 * Who comes and goes on this phone (1.4). Every login that ends here goes out through leaveHere,
 * and every way of becoming signed in (Log in, Create account, a launch that finds a login)
 * comes in through handOver.
 *
 * - When a login ends, what is the member's alone leaves the phone, with every word typed and
 *   not saved: journals, goals, milestones, saved readings and the days of prayer. What their
 *   account does not have of it is put on their shelf first (./shelf.ts). Their favorites and
 *   their parish stay, as signing out says, and so do their reminders, which go on ringing, the
 *   bell's list, the Prayed marks and the settings.
 * - When the same member comes back, all of it is in its place again before anything is synced.
 * - When another one comes, the rest of the last one's things goes on the last one's shelf too.
 *   The language and the look stay: whoever signs in has them before their eyes.
 *
 * In memory all of this happens at once, however slow the phone is and whatever it refuses, so no
 * page ever shows it to somebody else. On the phone it happens in an order in which nothing is
 * lost wherever the app is stopped: the shelf first, then the stores, and last the account's own
 * store, which says who is here. As long as that still says it, the next launch does the same
 * again (src/account/index.ts, bootAccount).
 */
import * as Notifications from "expo-notifications";

import type { MessageKey } from "@/i18n";
import { forgetCompletions, useCompletions } from "@/inbox/completions";
import { forgetInbox, useInbox } from "@/inbox/store";
import { setFarewell, setWhatStays } from "@/onboarding/farewell";
import { useAccount, type PreviousAccount } from "@/store/account";
import {
  favoriteKey,
  forgetFavorites,
  forgetUnsentFavorites,
  takeFavorites,
  takeUnsentFavorites,
  useFavorites,
} from "@/store/favorites";
import { forgetGoals, takeUnsentGoals, useGoals } from "@/store/goals";
import { forgetJournals, takeUnsentJournals, useJournals } from "@/store/journals";
import { useLists } from "@/store/lists";
import { forgetMilestones, takeUnsentMilestones, useMilestones } from "@/store/milestones";
import {
  answered,
  changeKept,
  goOnWithout,
  holdWriting,
  ownerOf,
  setOwner,
  whenAnswered,
  whenKept,
  type NamedStore,
} from "@/store/phone";
import { forgetPrayerDays, takeUnsentPrayerDays, usePrayerDays } from "@/store/prayerDays";
import {
  forgetReminders,
  takeReminders,
  useReminders,
  type RemindersPart,
} from "@/store/reminders";
import { forgetSavedReadings, takeUnsentReadings, useSavedReadings } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";
import { claimSupport, forgetSupport, takeUnsentSupport, useSupport } from "@/store/support";
import { useTerms, type TermsTold } from "@/store/terms";
import { resetSync, syncNow } from "@/sync/account";
import { atMost } from "@/sync/atMost";
import { keepLastWords } from "./lastWords";
import {
  forgetPersonalSettings,
  takePersonalSettings,
  takeUnsentSettings,
  type SettingsPart,
} from "./settingsPart";
import { forgetShelf, putAway, takeBack, waits, wordsWaitFor, type Part } from "./shelf";

/** The stores that say whose their content is (`owner`): one member's alone, and only here while they are. */
const THEIR_OWN = [
  { kind: "journals", store: useJournals, take: takeUnsentJournals, forget: forgetJournals },
  { kind: "goals", store: useGoals, take: takeUnsentGoals, forget: forgetGoals },
  {
    kind: "milestones",
    store: useMilestones,
    take: takeUnsentMilestones,
    forget: forgetMilestones,
  },
  { kind: "support", store: useSupport, take: takeUnsentSupport, forget: forgetSupport },
  {
    kind: "readings",
    store: useSavedReadings,
    take: takeUnsentReadings,
    forget: forgetSavedReadings,
  },
  {
    kind: "prayerDays",
    store: usePrayerDays,
    take: takeUnsentPrayerDays,
    forget: forgetPrayerDays,
  },
] as const satisfies readonly {
  kind: keyof Part;
  store: NamedStore & { getState: () => { owner: string | null } };
  take: (owner: string) => unknown;
  forget: () => void;
}[];

/** What the end of a login empties: these, and what the favorites know of the account. */
const OF_THE_LOGIN = [...THEIR_OWN.map((o) => o.store), useFavorites];
/** What stays when a member has left, until another one comes. */
const OF_THE_PHONE = [useFavorites, useSettings, useReminders, useInbox, useCompletions];
const ALL: NamedStore[] = [...new Set([...OF_THE_LOGIN, ...OF_THE_PHONE, useTerms])];
/** What is taken from a store is what the phone has in it: first of all it must have said that. */
const ASKED = [...ALL, useAccount];
/**
 * Whether what `store` holds (one of OF_THE_PHONE) is still of `id`: an app that was stopped while
 * somebody else came in may find it handed over already. `orNobodys`: or of no one named, as
 * what was kept before 1.4, and what somebody saves who is not signed in.
 */
const isOf = (store: NamedStore, id: string, orNobodys = true) =>
  ownerOf(store) === id || (orNobodys && ownerOf(store) === null);

/** A login that begins or ends waits this long at most for what the phone has to do. */
const DOOR_MS = 8000;
/** And this long until nothing rings any more. */
const SILENCE_MS = 2000;

/** What was taken, without what there was none of; null when there was nothing at all. */
function part(of: { [K in keyof Part]: unknown }): Part | null {
  const some = Object.entries(of).filter(([, what]) => what);
  return some.length ? (Object.fromEntries(some) as Part) : null;
}

/** What `take` gives, or nothing: one that fails never keeps the others from being put away. */
function tried<T>(take: () => T): T | null {
  try {
    return take();
  } catch {
    return null;
  }
}

/**
 * `take` gives what goes on the shelf of `owner`, and empties the `stores` it was in: in memory
 * at once; on the phone these stay as they were until the shelf has it. (Only in the first
 * moments after a launch may the phone not have said what they hold: both wait for that.)
 */
async function moveToShelf(
  owner: string,
  stores: readonly NamedStore[],
  take: () => Part | null,
): Promise<void> {
  const emptied = holdWriting(stores);
  try {
    if (!ASKED.every(answered)) await whenAnswered(ASKED);
    const taken = take();
    if (taken) await putAway(owner, taken);
  } finally {
    emptied();
  }
  await whenKept(stores);
}

/** Takes what is in the stores of `owner` (`orNobodys`: or of no one named), and empties these. */
function takeTheirOwn(owner: string, orNobodys: boolean): Part | null {
  const found = THEIR_OWN.filter(({ store }) => {
    const of = store.getState().owner;
    return of === owner || (orNobodys && of === null);
  });
  const taken = part(Object.fromEntries(found.map((o) => [o.kind, tried(() => o.take(owner))])));
  for (const o of found) o.forget();
  return taken;
}

/**
 * Takes what the account of `id` has not heard of, and what only this phone knows with it, and
 * empties the stores of it.
 */
function takeLogin(id: string): Part | null {
  const { user, syncedUserId } = useAccount.getState();
  // Somebody else is in by now (the phone took that long to answer): only what says it is theirs.
  if (user && user.id !== id) return takeTheirOwn(id, false);
  const favorites = isOf(useFavorites, id) ? tried(takeUnsentFavorites) : null;
  const synced = syncedUserId === id ? (favorites?.synced ?? []) : [];
  const taken = {
    ...takeTheirOwn(id, true),
    favorites: favorites?.pending.length || synced.length ? { ...favorites, synced } : null,
    settings: isOf(useSettings, id) ? tried(() => takeUnsentSettings(id)) : null,
  };
  if (isOf(useFavorites, id)) forgetUnsentFavorites();
  resetSync();
  return part(taken);
}

/** The same for one whom only the stores themselves still name: what says that it is theirs. */
function takeNamed(id: string): Part | null {
  const ifTheirs = <T>(store: NamedStore, take: () => T) =>
    isOf(store, id, false) ? tried(take) : null;
  return part({
    ...takeTheirOwn(id, false),
    favorites: ifTheirs(useFavorites, takeUnsentFavorites),
    settings: ifTheirs(useSettings, () => takeUnsentSettings(id)),
  });
}

/** Which of the favorites here, and what parish, are of `id`. */
function belongings(id: string): PreviousAccount {
  const favorites = isOf(useFavorites, id) ? useFavorites.getState().items : [];
  const parish = isOf(useSettings, id) ? useSettings.getState().myParish : null;
  return {
    id,
    favorites: favorites.map((f) => favoriteKey(f.type, f.slug)),
    parishId: parish?.id ?? null,
  };
}

/** Whose favorites, parish, reminders and settings are on this phone from now on. */
const rememberWhose = (id: string) => useAccount.getState().setPrevious(belongings(id));

/** Everyone but `id` of whom something here says that it is theirs. */
function othersHere(id: string): string[] {
  const named = [...THEIR_OWN.map((o) => o.store.getState().owner), ...OF_THE_PHONE.map(ownerOf)];
  return [...new Set(named)].filter((of): of is string => of !== null && of !== id);
}

/**
 * Whether nothing here says that it is somebody else's than `id`'s, who is saved here. Otherwise
 * the app was stopped while members changed here: they come in by the door once more.
 */
export const isTheirsAlone = (id: string): boolean => othersHere(id).length === 0;

/** The member who is here, or is just coming in; null once their login has ended. */
let inside: string | null = null;
/** Ends when what the logins that ended here left is where it belongs. */
let emptying: Promise<unknown> = Promise.resolve();
let passed = 0;

/** How often somebody came or went: an answer from before that is not about who is here now. */
export const passages = (): number => passed;

/**
 * The login of the member who is here ends on this phone, whoever ended it. `line`: what the
 * landing says first (src/onboarding/farewell.ts); null when the page that asked says it itself.
 * They are gone at once; the answer ends when everything is where it belongs.
 */
export function leaveHere(line: MessageKey | null): Promise<void> {
  const id = useAccount.getState().user?.id;
  if (!id) return atMost(DOOR_MS, emptying);
  // While they are still the one here: the words that no store has yet.
  keepLastWords();
  passed += 1;
  inside = null;
  const saidWho = holdWriting([useAccount]);
  rememberWhose(id);
  const done = moveToShelf(id, OF_THE_LOGIN, () => {
    // Not at once, when the phone had not said yet what the stores hold: they may be back.
    if (inside !== null) return inside === id ? null : takeTheirOwn(id, false);
    const taken = takeLogin(id);
    setWhatStays((taken !== null && waits(taken)) || wordsWaitFor(id));
    rememberWhose(id);
    return taken;
  });
  // Before the account goes, so the landing has its words from its first frame.
  setFarewell(line);
  useAccount.getState().clear();
  emptying = Promise.allSettled([emptying, done.finally(saidWho)]);
  return atMost(
    DOOR_MS,
    emptying.then(() => whenKept([useAccount])),
  );
}

/** Takes the bell's list. */
function takeInbox(): { entries: unknown[] } | null {
  const { entries } = useInbox.getState();
  forgetInbox();
  return entries.length ? { entries } : null;
}

/** Ends when it is quiet here: whoever comes in next waits for that (a moment, at most). */
let silent: Promise<unknown> = Promise.resolve();

/**
 * Nothing rings any more for the one who was here, and what has rung leaves the phone's lists.
 * A look at Notification Center that was on its way has listed what was still in it: `heard` is
 * given that. (Without one the bell's list is somebody else's, and stays as it is.)
 */
function silence(heard: ((listed: { entries: unknown[] }) => void) | null): void {
  const quietly = (f: () => Promise<unknown>) =>
    Promise.resolve()
      .then(f)
      .catch(() => undefined);
  const quiet = Promise.all([
    quietly(() => Notifications.cancelAllScheduledNotificationsAsync()),
    quietly(() => Notifications.dismissAllNotificationsAsync()),
  ]);
  silent = Promise.allSettled([silent, atMost(SILENCE_MS, quiet)]).then(() => {
    const listed = heard && takeInbox();
    if (listed) heard(listed);
  });
}

/** Takes the reminders, so that nothing rings any more. */
function takeAllReminders(): RemindersPart | null {
  const reminders = tried(takeReminders);
  forgetReminders();
  return reminders;
}

/** Takes the Prayed marks. */
function takeCompletions(): { items: unknown[] } | null {
  const { items } = useCompletions.getState();
  forgetCompletions();
  return items.length ? { items } : null;
}

/** Takes the settings that say something about the member whose parish was `parishId`. */
function takeSettings(parishId: string | null): SettingsPart {
  const settings = takePersonalSettings();
  const parish = useSettings.getState().myParish;
  // One that was chosen here while nobody was signed in goes to whoever signs in now.
  const someoneChose = parish !== null && parish.id !== parishId;
  if (someoneChose) delete settings.values.myParish;
  forgetPersonalSettings(someoneChose);
  return settings;
}

/** Another member comes: what `id` still had on this phone goes on that one's shelf. */
function putAwayTheRest({ id, favorites, parishId }: PreviousAccount, orNobodys = true): void {
  const theirs = (store: NamedStore) => isOf(store, id, orNobodys);
  const ifTheirs = <T>(store: NamedStore, take: () => T) => (theirs(store) ? take() : null);
  void moveToShelf(id, OF_THE_PHONE, () => {
    useLists.setState({ lists: {} });
    return part({
      favorites: ifTheirs(useFavorites, () => takeFavorites(favorites)),
      // First: as they go, the bell's list takes what had rung until now (src/inbox/feed.ts).
      reminders: ifTheirs(useReminders, takeAllReminders),
      inbox: ifTheirs(useInbox, takeInbox),
      completions: ifTheirs(useCompletions, takeCompletions),
      settings: ifTheirs(useSettings, () => takeSettings(parishId)),
    });
  });
  if (theirs(useInbox)) silence((inbox) => void putAway(id, { inbox }));
  else if (theirs(useReminders)) silence(null);
}

/**
 * Before the member `userId` is set here. Whatever the last one still had on this phone leaves
 * it, if that was somebody else; whatever this one left here the last time is in its place again.
 * What was saved here while nobody was signed in stays, and goes to the account. The answer is
 * true when somebody else was here before, or may have been: the phone has not said.
 */
export async function handOver(userId: string): Promise<boolean> {
  passed += 1;
  inside = userId;
  const stillIn = () => inside === userId;
  // Who was here before is known once the phone has said it, which it does at once but for the
  // first moments after a launch.
  await atMost(DOOR_MS, whenAnswered(ASKED));
  if (!stillIn()) return true;
  if (!ASKED.every(answered)) {
    // It does not. What it keeps is somebody's, and the next launch puts it in order.
    goOnWithout(ASKED);
    forgetEverything();
    return true;
  }
  const saidWho = holdWriting([useAccount]);
  const another = changeOver(userId);
  setOwner(OF_THE_PHONE, userId);
  useAccount.getState().setPrevious(null);
  useAccount.setState({ settingsAwaited: userId });
  let late = false;
  const back = silent
    .then(() => takeBack(userId, stillIn))
    .finally(() => {
      useAccount.setState((s) => (s.settingsAwaited === userId ? { settingsAwaited: null } : {}));
      // The login went on without it: it goes to their account now, and their settings come.
      if (late && stillIn()) syncNow();
      void whenKept(ALL).then(saidWho);
    });
  await atMost(DOOR_MS, back);
  late = true;
  return another;
}

/**
 * What still waits on the shelf of `id`, who is here, is in its place when the answer ends: what
 * an earlier run was stopped in giving back, and words whose place was taken (wordsWaitFor).
 */
export const bringTheRest = (id: string): Promise<void> =>
  atMost(
    DOOR_MS,
    takeBack(id, () => useAccount.getState().user?.id === id),
  );

/** What is not of `userId` leaves the phone's memory, at once; whether it was another member's. */
function changeOver(userId: string): boolean {
  // First: what was begun here while nobody was signed in is theirs, not the last one's.
  claimSupport(userId);
  const { asked, user: still } = useAccount.getState();
  if (asked?.deletion === "done" && asked.id !== userId) {
    // An account that is deleted, and had not left this phone entirely.
    void forgetMember(asked.id, null);
  } else if (still && still.id !== userId) {
    // The app was closed before the phone had noted that the last member was gone.
    void leaveHere(null);
  }
  inside = userId;
  const { previous } = useAccount.getState();
  const another = previous !== null && previous.id !== userId;
  // What says that it is another one's is theirs, however it was left here.
  for (const id of othersHere(userId)) {
    if (id === previous?.id) continue;
    void moveToShelf(id, OF_THE_LOGIN, () => takeNamed(id));
    putAwayTheRest(belongings(id), false);
  }
  if (another) {
    void moveToShelf(previous.id, OF_THE_LOGIN, () => takeLogin(previous.id));
    putAwayTheRest(previous);
  } else if (!previous && !still) {
    // Nobody is remembered. What waits here, and what is known of an account, is theirs where the
    // favorites and the settings say that they are: the app was stopped as they came in.
    const { setSyncedUserId, setSettingsUserId, setUnsent } = useAccount.getState();
    if (ownerOf(useFavorites) !== userId) {
      forgetUnsentFavorites();
      setSyncedUserId(null);
    }
    if (ownerOf(useSettings) !== userId) {
      setUnsent(null);
      setSettingsUserId(null);
    }
  }
  return another;
}

/** Nothing that says something about a person is left in the app; the language and look stay. */
function forgetEverything(): void {
  for (const { forget } of THEIR_OWN) forget();
  forgetFavorites();
  resetSync();
  forgetCompletions();
  forgetPersonalSettings();
  forgetReminders();
  // After the reminders: their leaving lists what had fired until now (src/inbox/feed.ts).
  forgetInbox();
  useLists.setState({ lists: {} });
}

/** What this phone remembers of a member beside their own things: their Terms, their email. */
function forgetNotes(id: string): void {
  const others = (list: readonly TermsTold[] = []) => list.filter((t) => t.userId !== id);
  changeKept(useTerms, ({ told, agreed }) => ({ told: others(told), agreed: others(agreed) }));
  const { emailUnsentFor, setEmailUnsentFor } = useAccount.getState();
  if (emailUnsentFor === id) setEmailUnsentFor(null);
}

/** The account of `id` is gone, and somebody else is here by now: what was kept for it goes. */
export async function forgetWhatWasKept(id: string): Promise<void> {
  forgetNotes(id);
  await atMost(
    DOOR_MS,
    emptying.then(() => forgetShelf(id)),
  );
  useAccount.getState().setAsked(id, null);
}

/**
 * The account of `id` is gone, and everything it had on this phone goes too, its shelf included.
 * The language, the look and downloaded pages stay: they say nothing about the person. Until
 * all of it has left the phone, the account's store says that it was to go (`asked`), so a
 * launch that finds this half done does it again.
 */
export async function forgetMember(id: string | null, line: MessageKey | null): Promise<void> {
  passed += 1;
  inside = null;
  const saidWho = holdWriting([useAccount]);
  setWhatStays(false);
  setFarewell(line);
  useAccount.getState().clear();
  useAccount.getState().setPrevious(null);
  if (id !== null) forgetNotes(id);
  forgetEverything();
  setOwner(OF_THE_PHONE, null);
  const done = (async () => {
    // What the end of the login was putting away is on the shelf before that is emptied.
    await emptying;
    if (id !== null) await forgetShelf(id);
    await whenKept(ALL);
    if (id !== null) useAccount.getState().setAsked(id, null);
  })();
  emptying = Promise.allSettled([done.finally(saidWho)]);
  // What is heard of meanwhile goes as the rest did.
  silence(() => undefined);
  await atMost(
    DOOR_MS,
    Promise.all([silent, emptying]).then(() => whenKept([useAccount, useInbox])),
  );
}
