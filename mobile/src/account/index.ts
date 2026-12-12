/**
 * The account's actions, used by the Account screens and at launch. The screens only draw;
 * these keep the Keychain, the account store and the sync in step.
 */
import * as Notifications from "expo-notifications";

import { getAccountApi, getSession, setOnSignedOut } from "@/api";
import type { AgreementConsent, AgreementDoc, BirthAnswer, User } from "@/api/account";
import { ApiError } from "@/api/errors";
import { deviceLocaleTags, type MessageKey } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { forgetCompletions } from "@/inbox/completions";
import { forgetInbox } from "@/inbox/store";
import { setFarewell } from "@/onboarding/farewell";
import { useAccount } from "@/store/account";
import { favoriteKey, forgetFavorites, useFavorites } from "@/store/favorites";
import { forgetGoals, leaveGoals } from "@/store/goals";
import { forgetJournals } from "@/store/journals";
import { useLists } from "@/store/lists";
import { forgetMilestones } from "@/store/milestones";
import { forgetPrayerDays, keepPrayerDaysOf, leavePrayerDays } from "@/store/prayerDays";
import { changeKept } from "@/store/phone";
import { forgetSavedReadings, leaveSavedReadings } from "@/store/savedReadings";
import { hourReminders, useReminders } from "@/store/reminders";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { claimSupport, forgetSupport } from "@/store/support";
import { useTerms } from "@/store/terms";
import {
  adoptPhoneSettings,
  resetSync,
  sendWhatWaits,
  setAccountApi,
  startAccountSync,
  syncNow,
} from "@/sync/account";
import { atMost } from "@/sync/atMost";

export const locale = () => resolveLocale(useSettings.getState().locale, deviceLocaleTags());

/**
 * What the landing says when this phone forgets the account (src/onboarding/farewell.ts): the
 * line of what the member asked for, null when the page that asked says it itself. While it
 * is undefined nobody here asked: the server ended the login (the member logged out of every
 * device or changed the password on another one, or it ran out), and the landing says that.
 */
let parting: MessageKey | null | undefined;

/** Runs something that may end with this phone forgetting the account, and with what words. */
async function partingWith<T>(line: MessageKey | null, work: () => Promise<T>): Promise<T> {
  parting = line;
  try {
    return await work();
  } finally {
    parting = undefined;
  }
}

/**
 * Signed out (by the member, or by the server ending the session). What is the member's alone
 * leaves the phone, with every word typed and not saved: journals, milestones, goals, saved
 * readings and the days of prayer. The account's favorites and parish stay, as signing out says,
 * and the phone remembers whose they are.
 *
 * What was changed here and could not be sent any more (1.4: a step ticked, a reading saved, a
 * day of prayer; a favorite, a setting) waits here for the same member's next login, and
 * goes to nobody else (handOver).
 */
function forgetAccountHere(): void {
  const user = useAccount.getState().user;
  // Before the account goes, so the landing has it from its first frame.
  if (user) setFarewell(parting === undefined ? "account.loginEnded" : parting);
  useAccount.getState().clear();
  forgetJournals();
  forgetMilestones();
  forgetSupport();
  leaveGoals();
  leaveSavedReadings();
  leavePrayerDays();
  if (user) {
    useAccount.getState().setPrevious({
      id: user.id,
      favorites: useFavorites.getState().items.map((f) => favoriteKey(f.type, f.slug)),
      parishId: useSettings.getState().myParish?.id ?? null,
    });
  }
}

/**
 * Everything of an account that only it may have leaves the phone, what still waits included.
 * `but`: the member who comes in, whose request to Support may have been begun here already.
 */
function forgetTheirOwn(but?: string): void {
  forgetJournals();
  forgetMilestones();
  forgetSupport(but);
  forgetGoals();
  forgetSavedReadings();
  forgetPrayerDays();
  forgetCompletions();
  resetSync();
}

/**
 * Before an account is set here (signing in or creating one): if a different account was
 * the last one signed out here, its favorites, its parish, its "no longer listed" notice, the
 * prayers it marked as prayed and all that still waited for it leave the phone first. They are
 * that account's (it keeps them); none of it is sent to this one. What was saved here while
 * signed out stays, and goes to the account as before.
 *
 * The same account signing in again goes on where it left off: what it has not heard of is sent,
 * and what was removed elsewhere meanwhile goes here too.
 */
export function handOver(userId: string): void {
  const previous = useAccount.getState().previous;
  useAccount.getState().setPrevious(null);
  claimSupport(userId);
  if (previous?.id === userId) return;
  if (!previous) {
    // Nobody is remembered, and nothing that waits may be anyone else's.
    if (keepPrayerDaysOf(userId)) forgetTheirOwn(userId);
    resetSync();
    return;
  }
  forgetTheirOwn(userId);
  const theirs = new Set(previous.favorites);
  changeKept(useFavorites, ({ items = [] }) => ({
    items: items.filter((f) => !theirs.has(favoriteKey(f.type, f.slug))),
    pending: [],
    synced: [],
  }));
  changeKept(useSettings, ({ myParish, parishNotice }) => ({
    ...(previous.parishId && myParish?.id === previous.parishId ? { myParish: null } : {}),
    ...(parishNotice?.source === "account" ? { parishNotice: null } : {}),
  }));
}

let booted = false;

/** Tests only: the next launch boots again (the app boots once per process). */
export function resetBootForTests(): void {
  booted = false;
}

/** Tests only: the launch has booted (an app-level test that starts signed in, see gate). */
export function skipBootForTests(): void {
  booted = true;
}

/** At launch: who is signed in, whether the Agreement is waiting, then the sync. */
export async function bootAccount(): Promise<void> {
  if (booted) return;
  booted = true;
  setAccountApi(getAccountApi());
  setOnSignedOut(loginEnded);
  const here = await loginHere();
  if (here) {
    await learnWhoIsHere();
    startAccountSync();
    return;
  }
  if (!useAccount.getState().user) return;
  if (here === false) return forgetAccountHere();
  // Not known yet, as offline: the saved name is drawn, and what is changed here waits.
  startAccountSync();
  void lookAgain();
}

/** Whether the Keychain has a login; null while it cannot be read. */
const loginHere = () =>
  getSession()
    .signedIn()
    .catch(() => null);

const LOOK_AGAIN_MS = [3000, 10_000, 30_000, 60_000];

/**
 * A launch that could not read the Keychain goes on from there once it can. Nothing is forgotten
 * until then, however long it takes: each call of the member's reads it again, and Log out and
 * Log in work all the same.
 */
async function lookAgain(): Promise<void> {
  for (const ms of LOOK_AGAIN_MS) {
    await new Promise((resolve) => setTimeout(resolve, ms));
    if (!useAccount.getState().user) return;
    const here = await loginHere();
    if (here === null) continue;
    // Nobody: the session has said so, and the phone has forgotten the account (loginEnded).
    if (!here) return;
    await learnWhoIsHere();
    syncNow();
    return;
  }
}

async function learnWhoIsHere(): Promise<void> {
  const api = getAccountApi();
  try {
    const me = await api.me();
    if (me?.user) {
      const live = await api.agreement(locale());
      useAccount.getState().setUser(me.user, { required: Boolean(live && me.agreement?.required) });
      useTerms.getState().learn(me.user.id, me.agreement);
    }
  } catch (e) {
    // Offline: the saved name is drawn; a refused token already signed the phone out.
    if (e instanceof ApiError && e.status === 401) forgetAccountHere();
  }
}

/** Somebody signs in here: what was the last member's, or about the last login, goes first. */
function newLogin(userId: string): void {
  loginStands();
  unanswered.password = null;
  handOver(userId);
}

export type SignInResult = { agreement: AgreementDoc | null };

/** Signs in; `agreement` is the doc to show when the account must accept it in the app. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  const api = getAccountApi();
  const doc = await api.agreement(locale());
  const res = await api.login(email.trim(), password, Boolean(doc));
  const required = Boolean(doc) && (res.agreement ? res.agreement.required : true);
  newLogin(res.user.id);
  useAccount.getState().setUser(res.user, { required });
  useTerms.getState().learn(res.user.id, res.agreement);
  if (!required) syncNow();
  startAccountSync();
  return { agreement: required ? doc : null };
}

export async function signUp(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  registrationToken: string;
  agreement: AgreementConsent | null;
  /** Sent with the request only; nothing about the age is kept on the phone. */
  birth: BirthAnswer;
}): Promise<{ verificationEmailSent: boolean | null }> {
  const api = getAccountApi();
  const res = await api.register({ ...input, email: input.email.trim(), language: locale() });
  newLogin(res.user.id);
  useAccount.getState().setUser(res.user, null);
  // The new account starts from this phone: its settings are saved to it, not replaced by
  // the new account's defaults.
  adoptPhoneSettings(res.user.id);
  syncNow();
  startAccountSync();
  // The account is made also on a day when no more emails can go out (§7.6). The code page
  // says so, now and later, until a Resend goes out.
  if (res.verificationEmailSent === false) useAccount.getState().setEmailUnsentFor(res.user.id);
  return { verificationEmailSent: res.verificationEmailSent };
}

type VerifiedUser = Pick<
  User,
  "id" | "email" | "firstName" | "lastName" | "emailVerified" | "photoUrl"
>;

/** The signed-in member as the server now answers (verified): the Agreement's state stays. */
function keepUser(user: VerifiedUser): void {
  const current = useAccount.getState().user;
  if (current && current.id === user.id) useAccount.getState().setUser(user);
}

/** §7.6: the six digits from the email; the member's address is verified (or throws). */
export async function verifyEmailCode(code: string): Promise<void> {
  const { user } = await getAccountApi().verifyEmail(code);
  keepUser(user);
}

/** That no email went out for this account is no longer so (a Resend did), or no longer matters. */
function forgetUnsentEmail(id: string | undefined): void {
  const { emailUnsentFor, setEmailUnsentFor } = useAccount.getState();
  if (id !== undefined && emailUnsentFor === id) setEmailUnsentFor(null);
}

/** §7.6: a new verification email; resolves with the address it went to. */
export async function resendVerificationEmail(): Promise<string | null> {
  const asking = useAccount.getState().user?.id;
  try {
    const { email } = await getAccountApi().resendVerification();
    forgetUnsentEmail(asking);
    return email ?? useAccount.getState().user?.email ?? null;
  } catch (e) {
    // Verified already (on the website, by the link): the phone learns it too.
    if (e instanceof ApiError && e.status === 409) markVerifiedHere();
    throw e;
  }
}

/** The member's address is verified (the server said so without sending the member's user). */
function markVerifiedHere(): void {
  const current = useAccount.getState().user;
  if (current && !current.emailVerified) {
    useAccount.getState().setUser({ ...current, emailVerified: true });
  }
}

/**
 * §7.6: an incoming "Verify email" link's token. Signed in, the bearer goes along (the
 * answer then carries the member, verified); a session the server no longer knows does not
 * stop the link, which needs none. A link of another account changes nothing here.
 */
export async function verifyEmailLink(token: string): Promise<void> {
  const api = getAccountApi();
  const signedIn = Boolean(useAccount.getState().user && (await loginHere()));
  let res: { user: VerifiedUser | null };
  try {
    res = await api.verifyEmailLink(token, signedIn);
  } catch (e) {
    if (!(signedIn && e instanceof ApiError && e.status === 401)) throw e;
    res = await api.verifyEmailLink(token, false);
  }
  if (res.user) keepUser(res.user);
  else if (signedIn) {
    // The link may be this member's: ask who they are now (verified or not).
    try {
      const me = await api.me();
      if (me?.user) keepUser(me.user);
    } catch {
      // Learned at the next launch.
    }
  }
}

/**
 * Records the acceptance, then resumes what the hold kept waiting: the favorites saved and
 * the settings changed meanwhile are sent now (src/sync/account.ts).
 */
export async function acceptAgreement(doc: AgreementDoc): Promise<void> {
  const res = await getAccountApi().acceptAgreement(consentFor(doc));
  const userId = useAccount.getState().user?.id;
  if (userId) useTerms.getState().learn(userId, res?.agreement);
  useAccount.getState().setAgreementRequired(false);
  syncNow();
}

export function consentFor(doc: AgreementDoc): AgreementConsent {
  return {
    version: doc.version,
    sha256: doc.sha256,
    ...(doc.locale ? { shownLocale: doc.locale } : {}),
    consents: { agreement: true, faith: true },
  };
}

/** Ending a login waits at most this long for what the account has not heard of. */
const LAST_SEND_MS = 2000;

/**
 * Before this phone's session ends: what still waits here goes to the account now, if that is a
 * matter of a moment (1.4). What cannot go waits for the same member's next login here.
 */
export async function sendWaiting(): Promise<void> {
  const going = sendWhatWaits();
  if (going) await atMost(LAST_SEND_MS, going);
}

/**
 * Signs out. The phone forgets the account whatever the server answers, so the sign-in wall
 * (src/onboarding/gate.ts) brings the landing back at once. `line`: what the landing then says;
 * without one, the page that asked says it.
 */
export function signOut(line: MessageKey | null = null): Promise<void> {
  return partingWith(line, async () => {
    try {
      await sendWaiting();
      await getAccountApi().logout();
    } finally {
      forgetAccountHere();
    }
  });
}

/**
 * The login in which the member `id` asked is over: the server refused it (a 401 that is not
 * about the password they typed), and this phone has none any more, or another member's. While
 * the phone still has it, a 401 is a refusal like any other.
 */
async function loginIsOver(e: unknown, id: string | null): Promise<boolean> {
  if (!(e instanceof ApiError) || e.status !== 401 || e.reason === "wrong_password") return false;
  if ((useAccount.getState().user?.id ?? null) !== id) return true;
  return (await loginHere()) === false;
}

/**
 * Requests of which no answer came back, by the member they were for: the server may have done
 * what they asked all the same. Trying again is right; what the server then says (the login is
 * over, the old password is wrong) was made so by the first try. In memory only.
 */
const unanswered = {
  logoutAll: null as string | null,
  deletion: null as string | null,
  password: null as string | null,
};

/** A login of this account begins, or answers: neither of these had ended it. */
function loginStands(): void {
  unanswered.logoutAll = unanswered.deletion = null;
}

function mayHaveWorked(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true;
  return !e.notSent && (e.code === "offline" || e.status >= 500);
}

/** Someone else has signed in here since the member `id` asked: the answer changes nothing here. */
function someoneElseIsHere(id: string | null): boolean {
  const now = useAccount.getState().user?.id ?? null;
  return now !== null && now !== id;
}

/**
 * A login found ended after a deletion whose answer was lost: a deletion ends every login, so
 * it most likely worked. What was the member's on this phone goes, as the page said, and the
 * landing says how to make sure. False: no deletion is in question.
 */
async function deletedAfterAll(id: string | null): Promise<boolean> {
  if (id === null || unanswered.deletion !== id) return false;
  const cleared = clearAccountDataHere();
  setFarewell("account.deletedLikely");
  await cleared;
  return true;
}

/**
 * The login here is over: the server refused it, or one of the actions below ended it. Found
 * refused while something else was asked, it is explained by an earlier try whose answer was
 * lost, if there was one; one of the actions below says itself what it means.
 */
function loginEnded(): void {
  const id = useAccount.getState().user?.id ?? null;
  if (parting !== undefined || id === null) return forgetAccountHere();
  if (unanswered.deletion === id) {
    void deletedAfterAll(id);
    return;
  }
  forgetAccountHere();
  if (unanswered.logoutAll === id) setFarewell("account.everywhere.done");
}

/**
 * Logs out of every device (§7.1): the server ends every login of the account, in the apps and
 * on the website, this phone's too, and only then does this phone forget the account. A
 * refusal, or no answer, is thrown and changes nothing here.
 *
 * A login the server had ended already is over here as well (401). An earlier try whose answer
 * was lost shows this way that it worked; otherwise the login ended some other way, and the
 * landing says that the other devices were not logged out (the answer here is then false).
 */
export async function signOutEverywhere(): Promise<boolean> {
  const id = useAccount.getState().user?.id ?? null;
  const triedBefore = id !== null && unanswered.logoutAll === id;
  return partingWith("account.everywhere.done", async () => {
    try {
      await sendWaiting();
      await getAccountApi().logoutAll();
    } catch (e) {
      if (mayHaveWorked(e)) unanswered.logoutAll = id;
      if (!(await loginIsOver(e, id))) throw e;
      if (someoneElseIsHere(id) || (await deletedAfterAll(id))) return triedBefore;
      forgetAccountHere();
      if (!triedBefore) setFarewell("account.everywhere.ended");
      return triedBefore;
    }
    if (!someoneElseIsHere(id)) forgetAccountHere();
    return true;
  });
}

/**
 * After the account is deleted, what was the member's on this phone goes too (the delete
 * screen says so): favorites, My parish and its notice, the prayer language, voice and
 * speed, every reminder with its scheduled and delivered notifications, and what was typed
 * into the lists' searches; since 1.4 also the prayer streak, the prayers marked as prayed and
 * the bell's list of notifications. The look, the language, the Church and downloaded pages stay
 * (public content, and how the app looks). The account is forgotten first, so none of this
 * is sent anywhere.
 */
export async function clearAccountDataHere(): Promise<void> {
  // The deletion has ended the session, and the phone has forgotten who was signed in: whose
  // data this is stands in `previous` by now.
  const { user, previous } = useAccount.getState();
  const gone = user?.id ?? previous?.id;
  changeKept(useTerms, ({ told = [] }) => ({ told: told.filter((t) => t.userId !== gone) }));
  forgetUnsentEmail(gone);
  forgetAccountHere();
  // Nothing of the deleted account is left to keep apart from the next one, or to be sent.
  useAccount.getState().setPrevious(null);
  forgetTheirOwn();
  forgetFavorites();
  changeKept(useSettings, () => ({
    myParish: null,
    parishNotice: null,
    prayerLanguage: DEFAULT_SETTINGS.prayerLanguage,
    voice: DEFAULT_SETTINGS.voice,
    rate: DEFAULT_SETTINGS.rate,
  }));
  changeKept(useReminders, () => ({
    items: hourReminders(),
    readings: { enabled: false, days: [], church: null, unavailable: false },
    scheduledTz: null,
  }));
  // After the reminders: their leaving lists what had fired until now (src/inbox/feed.ts).
  forgetInbox();
  useLists.setState({ lists: {} });
  const quietly = (f: () => Promise<unknown>) =>
    Promise.resolve()
      .then(f)
      .catch(() => undefined);
  await Promise.all([
    quietly(() => Notifications.cancelAllScheduledNotificationsAsync()),
    quietly(() => Notifications.dismissAllNotificationsAsync()),
  ]);
  // Again: a look at Notification Center that was on its way listed what was still in it.
  forgetInbox();
}

/**
 * Deletes the account on the server, then everything of it here; the landing says so. A wrong
 * password, a refusal, or no answer is thrown and changes nothing here.
 *
 * A login found ended (401) was ended by an earlier try whose answer was lost, if there was one
 * (deletedAfterAll). Without one it ended some other way, and the landing says that the account
 * was not deleted (the answer here is then false).
 */
export async function deleteAccount(password: string): Promise<boolean> {
  const id = useAccount.getState().user?.id ?? null;
  return partingWith("account.deleted", async () => {
    try {
      await getAccountApi().deleteAccount(password);
    } catch (e) {
      if (mayHaveWorked(e)) unanswered.deletion = id;
      if (!(await loginIsOver(e, id))) throw e;
      if (someoneElseIsHere(id)) return false;
      if (await deletedAfterAll(id)) return true;
      forgetAccountHere();
      setFarewell("account.notDeleted");
      return false;
    }
    if (!someoneElseIsHere(id)) await clearAccountDataHere();
    return true;
  });
}

/** The member as the server answered a change (name, photo): kept, the Agreement's state too. */
function keepChanged(user: User): void {
  loginStands();
  const current = useAccount.getState().user;
  if (current && current.id === user.id) useAccount.getState().setUser(user);
}

/** §7.2: the member's name, as on the website. */
export async function saveName(firstName: string, lastName: string): Promise<void> {
  const { user } = await getAccountApi().updateName(firstName.trim(), lastName.trim());
  keepChanged(user);
}

/** §7.2: a new password; every other device and browser is signed out, this one stays. */
export async function changePassword(current: string, next: string): Promise<void> {
  const id = useAccount.getState().user?.id ?? null;
  try {
    await getAccountApi().changePassword(current, next);
  } catch (e) {
    if (mayHaveWorked(e)) unanswered.password = id;
    throw e;
  }
  unanswered.password = null;
  loginStands();
}

/**
 * An earlier change of this member's password got no answer: the new one may be in force, and
 * the old one refused for that reason.
 */
export function passwordMayHaveChanged(): boolean {
  const id = useAccount.getState().user?.id ?? null;
  return id !== null && unanswered.password === id;
}

/** §7.7: the profile photo (a JPEG the app made); the new address is kept at once. */
export async function setProfilePhoto(jpegBase64: string): Promise<void> {
  const { user } = await getAccountApi().setPhoto(jpegBase64);
  keepChanged(user);
}

/** §7.7: the photo is removed; the initials show again. */
export async function removeProfilePhoto(): Promise<void> {
  const { user } = await getAccountApi().removePhoto();
  keepChanged(user);
}

let lastRefresh = Number.NEGATIVE_INFINITY;
/** At most once a minute: the Profile tab asks who the member is now. */
const REFRESH_EVERY_MS = 60_000;

/**
 * When Profile is shown: the member as the server knows them now (a photo or name changed
 * on the website shows here too). Quiet: offline or refused, the kept answer stays.
 */
export async function refreshMe(now = Date.now()): Promise<void> {
  if (!useAccount.getState().user || now - lastRefresh < REFRESH_EVERY_MS) return;
  lastRefresh = now;
  try {
    const me = await getAccountApi().me();
    if (me?.user) {
      keepChanged(me.user);
      // An app left open for days learns of a new version here (src/account/TermsNotice.tsx).
      useTerms.getState().learn(me.user.id, me.agreement);
    }
  } catch {
    // Offline or refused: what is kept stays (a refused token signs the device out itself).
  }
}

/** Tests: the next refreshMe asks at once. */
export function resetRefreshMe(): void {
  lastRefresh = Number.NEGATIVE_INFINITY;
}
