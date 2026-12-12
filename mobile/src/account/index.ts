/**
 * The account's actions, used by the Account screens and at launch. The screens only draw;
 * these keep the Keychain, the account store and the sync in step.
 */
import * as Notifications from "expo-notifications";

import { getAccountApi, getSession, setOnSignedOut } from "@/api";
import type { AgreementConsent, AgreementDoc, BirthAnswer, User } from "@/api/account";
import { ApiError } from "@/api/errors";
import { deviceLocaleTags } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { useCompletions } from "@/inbox/completions";
import { useInbox } from "@/inbox/store";
import { useAccount } from "@/store/account";
import { favoriteKey, useFavorites } from "@/store/favorites";
import { forgetJournals } from "@/store/journals";
import { useLists } from "@/store/lists";
import {
  forgetPrayerDays,
  keepPrayerDaysOf,
  leavePrayerDays,
  prayerDaysWaiting,
} from "@/store/prayerDays";
import { forgetSavedReadings } from "@/store/savedReadings";
import { hourReminders, useReminders } from "@/store/reminders";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import {
  adoptPhoneSettings,
  resetSettingsSync,
  setAccountApi,
  startAccountSync,
  syncNow,
  syncPrayerDays,
} from "@/sync/account";
import { atMost } from "@/sync/prayerDays";

export const locale = () => resolveLocale(useSettings.getState().locale, deviceLocaleTags());

/**
 * Signed out (by the member, or by the server ending the session). The account's favorites
 * and parish stay on the phone, as signing out says, and the phone remembers whose they
 * are, so that a different account signing in here never receives them (handOver).
 */
function forgetAccountHere(): void {
  const user = useAccount.getState().user;
  useAccount.getState().clear();
  // Saved readings are the account's only: they leave the phone with it (1.3).
  forgetSavedReadings();
  // So do the days of prayer it has; those it has not yet wait here for the same member (1.4).
  leavePrayerDays();
  if (user) {
    useAccount.getState().setPrevious({
      id: user.id,
      favorites: useFavorites.getState().items.map((f) => favoriteKey(f.type, f.slug)),
      parishId: useSettings.getState().myParish?.id ?? null,
    });
  }
  useFavorites.getState().forgetAccount();
  // The journals are private words: they leave the phone with the session (1.3, J1).
  forgetJournals();
  resetSettingsSync();
}

/**
 * Before an account is set here (signing in or creating one): if a different account was
 * the last one signed out here, its favorites, its parish and its "no longer listed" notice
 * leave the phone first. They are that account's (it keeps them); none of it is sent to
 * this one. What was saved here while signed out stays, and goes to the account as before.
 * The same account signing in again keeps everything, merged as before.
 *
 * 1.4: the prayers someone else marked as prayed, and the days of prayer their account has not
 * heard of, leave the phone too.
 */
export function handOver(userId: string): void {
  const previous = useAccount.getState().previous;
  if (keepPrayerDaysOf(userId) || (previous && previous.id !== userId)) {
    useCompletions.getState().clear();
  }
  if (!previous) return;
  useAccount.getState().setPrevious(null);
  if (previous.id === userId) return;
  forgetJournals();
  const theirs = new Set(previous.favorites);
  const fav = useFavorites.getState();
  useFavorites.setState({
    items: fav.items.filter((f) => !theirs.has(favoriteKey(f.type, f.slug))),
    pending: [],
    synced: [],
  });
  const s = useSettings.getState();
  useSettings.setState({
    ...(previous.parishId && s.myParish?.id === previous.parishId ? { myParish: null } : {}),
    ...(s.parishNotice?.source === "account" ? { parishNotice: null } : {}),
  });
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
  const api = getAccountApi();
  setAccountApi(api);
  setOnSignedOut(forgetAccountHere);
  if (!(await getSession().signedIn())) {
    if (useAccount.getState().user) forgetAccountHere();
    return;
  }
  try {
    const me = await api.me();
    if (me?.user) {
      const live = await api.agreement(locale());
      useAccount.getState().setUser(me.user, { required: Boolean(live && me.agreement?.required) });
    }
  } catch (e) {
    // Offline: the saved name is drawn; a refused token already signed the phone out.
    if (e instanceof ApiError && e.status === 401) forgetAccountHere();
  }
  startAccountSync();
}

export type SignInResult = { agreement: AgreementDoc | null };

/** Signs in; `agreement` is the doc to show when the account must accept it in the app. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  const api = getAccountApi();
  const doc = await api.agreement(locale());
  const res = await api.login(email.trim(), password, Boolean(doc));
  const required = Boolean(doc) && (res.agreement ? res.agreement.required : true);
  handOver(res.user.id);
  useAccount.getState().setUser(res.user, { required });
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
  handOver(res.user.id);
  useAccount.getState().setUser(res.user, null);
  // The new account starts from this phone: its settings are saved to it, not replaced by
  // the new account's defaults.
  adoptPhoneSettings(res.user.id);
  syncNow();
  startAccountSync();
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

/** §7.6: a new verification email; resolves with the address it went to. */
export async function resendVerificationEmail(): Promise<string | null> {
  try {
    const { email } = await getAccountApi().resendVerification();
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
  const signedIn = Boolean(useAccount.getState().user) && (await getSession().signedIn());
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
  await getAccountApi().acceptAgreement(consentFor(doc));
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

/** Signing out waits at most this long for days of prayer the account has not heard of. */
const LAST_SEND_MS = 2000;

/**
 * Before this phone's session ends: days of prayer still waiting go to the account now, if that
 * is a matter of a moment. What cannot go stays here for the same member (1.4).
 */
export async function sendWaitingPrayerDays(): Promise<void> {
  if (!prayerDaysWaiting(useAccount.getState().agreementRequired)) return;
  await atMost(LAST_SEND_MS, syncPrayerDays());
}

/**
 * Signs out. The phone forgets the account whatever the server answers, so the sign-in wall
 * (src/onboarding/gate.ts) brings the landing back at once.
 */
export async function signOut(): Promise<void> {
  try {
    await sendWaitingPrayerDays();
    await getAccountApi().logout();
  } finally {
    forgetAccountHere();
  }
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
  forgetAccountHere();
  // Nothing of the deleted account is left to keep apart from the next one.
  useAccount.getState().setPrevious(null);
  useFavorites.getState().clearAll();
  forgetJournals();
  forgetPrayerDays();
  useCompletions.getState().clear();
  useSettings.setState({
    myParish: null,
    parishNotice: null,
    prayerLanguage: DEFAULT_SETTINGS.prayerLanguage,
    voice: DEFAULT_SETTINGS.voice,
    rate: DEFAULT_SETTINGS.rate,
  });
  useReminders.setState({
    items: hourReminders(),
    readings: { enabled: false, days: [], church: null, unavailable: false },
    scheduledTz: null,
  });
  // After the reminders: their leaving lists what had fired until now (src/inbox/feed.ts).
  useInbox.getState().clear();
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
  useInbox.getState().clear();
}

export async function deleteAccount(password: string): Promise<void> {
  await getAccountApi().deleteAccount(password);
  await clearAccountDataHere();
}

/** The member as the server answered a change (name, photo): kept, the Agreement's state too. */
function keepChanged(user: User): void {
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
  await getAccountApi().changePassword(current, next);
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
    if (me?.user) keepChanged(me.user);
  } catch {
    // Offline or refused: what is kept stays (a refused token signs the device out itself).
  }
}

/** Tests: the next refreshMe asks at once. */
export function resetRefreshMe(): void {
  lastRefresh = Number.NEGATIVE_INFINITY;
}
