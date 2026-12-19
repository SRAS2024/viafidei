/**
 * The account's actions, used by the Account screens and at launch. The screens only draw;
 * these keep the Keychain, the account store and the sync in step.
 */
import { AppState } from "react-native";

import { getAccountApi, getSession, setOnSignedOut } from "@/api";
import type { AgreementConsent, AgreementDoc, BirthAnswer, User } from "@/api/account";
import { setAsMember } from "@/api/asMember";
import { ApiError } from "@/api/errors";
import { deviceLocaleTags, type MessageKey } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { onlineNow } from "@/parish/online";
import { useAccount, type Asked } from "@/store/account";
import { whenKept } from "@/store/phone";
import { useSettings } from "@/store/settings";
import { useTerms } from "@/store/terms";
import {
  adoptPhoneSettings,
  sendWhatWaits,
  setAccountApi,
  startAccountSync,
  syncNow,
  watchChanges,
} from "@/sync/account";
import { atMost } from "@/sync/atMost";
import {
  bringTheRest,
  forgetMember,
  forgetWhatWasKept,
  handOver,
  isTheirsAlone,
  leaveHere,
  passages,
} from "./door";
import { keepLastWords } from "./lastWords";
import { wordsWaitFor } from "./shelf";

export { handOver } from "./door";

export const locale = () => resolveLocale(useSettings.getState().locale, deviceLocaleTags());

const memberId = () => useAccount.getState().user?.id ?? null;

/**
 * What the landing says when Log out ends the login here (src/onboarding/farewell.ts): null when
 * the page that asked says it itself. Undefined while nobody here asked: the server ended it.
 */
let parting: MessageKey | null | undefined;

let booted = false;

/** Tests only: the next launch boots again (the app boots once per process). */
export function resetBootForTests(): void {
  booted = false;
}

/** Tests only: the launch has booted (an app-level test that starts signed in, see gate). */
export function skipBootForTests(): void {
  booted = true;
}

/** Whether the Keychain has a login; null while it cannot be read. */
const loginHere = () =>
  getSession()
    .signedIn()
    .catch(() => null);

/**
 * At launch: who is signed in, whether the Agreement is waiting, then the sync. What the member
 * changes is recorded from the first moment, however long the server takes to say who they are.
 */
export async function bootAccount(): Promise<void> {
  if (booted) return;
  booted = true;
  setAccountApi(getAccountApi());
  setOnSignedOut(loginEnded);
  setAsMember(asMember);
  watchChanges();
  AppState.addEventListener("change", (state) => {
    if (state !== "active") return;
    void refreshMe(Date.now(), ASK_ON_RETURN_MS);
    const id = memberId();
    // They found others in their form, which may have been saved by now.
    if (id && wordsWaitFor(id)) void bringTheRest(id);
  });
  const here = await loginHere();
  if (here) {
    const saved = memberId();
    let rest: Promise<void> | null = null;
    if (saved) {
      const whose = (await getSession().whose()) ?? saved;
      if (whose === saved && isTheirsAlone(saved)) rest = bringTheRest(saved);
      // Somebody else was coming in when the app was stopped: nobody is drawn until the server
      // has said who that is, and what is left here of the one who was saved is theirs.
      else void leaveHere(null);
    }
    await findOutWhoIsHere();
    // As at a login: before anything is synced.
    await rest;
    startAccountSync();
    if (!memberId()) void lookAgain();
    return;
  }
  // A launch that finds the login gone also finishes what an earlier one was stopped in.
  if (here === false) return loginOver();
  if (!memberId()) return;
  // Not known yet, as offline: the saved name is drawn, and what is changed here waits.
  startAccountSync();
  void lookAgain();
}

const LOOK_AGAIN_MS = [3000, 10_000, 30_000, 60_000];

/**
 * A launch that could not read the Keychain goes on from there once it can, and one that found a
 * login there without knowing whose it is once the server has said it. Nothing is forgotten
 * until then, however long it takes: each call of the member's reads it again, and Log out and
 * Log in work all the same.
 */
async function lookAgain(): Promise<void> {
  const before = passages();
  for (const ms of LOOK_AGAIN_MS) {
    await new Promise((resolve) => setTimeout(resolve, ms));
    // Somebody logged in or out meanwhile.
    if (passages() !== before) return;
    const here = await loginHere();
    if (here === null) continue;
    // Nobody: the session has said so, and the phone has forgotten the account (loginEnded).
    if (!here) return;
    await findOutWhoIsHere();
    if (!memberId()) continue;
    syncNow();
    return;
  }
}

/** The member whose login the server has answered for in this run. */
let confirmed: string | null = null;
let asking: Promise<void> | null = null;

/**
 * Asks the server whose the login in the Keychain is, and whether the Terms wait; once at a time.
 * Rejects when it cannot say. Somebody else than the one who was saved here comes in by the door,
 * as at Log in.
 */
function whoIsHere(): Promise<void> {
  asking ??= (async () => {
    const [saved, before] = [memberId(), passages()];
    const me = await getAccountApi().me();
    // Somebody logged in or out while the answer was on its way: it is not about them.
    if (!me?.user || passages() !== before) return;
    const { user, agreement } = me;
    if (user.id !== saved) await handOver(user.id);
    confirmed = user.id;
    useAccount.getState().setUser(user, agreement && { required: agreement.required === true });
    useTerms.getState().learn(user.id, agreement);
    heardAt = Date.now();
    if (user.id !== saved) syncNow();
  })().finally(() => {
    asking = null;
  });
  return asking;
}

/** The same at a launch, which goes on whatever comes of it. */
async function findOutWhoIsHere(): Promise<void> {
  const before = passages();
  try {
    await whoIsHere();
  } catch (e) {
    // Offline: the saved name is drawn. A refused token has signed the phone out already.
    const refused = e instanceof ApiError && e.status === 401;
    if (refused && passages() === before) await loginOver();
  }
}

/** What goes also while it is not known whose the login is: that very question, and Log out. */
const ANYONE = ["GET /me", "POST /auth/logout"];

/**
 * The client is about to send something with the login that is here (src/api/asMember.ts). Until
 * the server has said in this run whose that is, it is asked first: an app that was stopped in
 * the middle of one member's leaving and another's coming never sends, or draws, what is the one's
 * as the other's. Offline it cannot be asked, and nothing goes.
 *
 * What it gives back is called when the server has done what was asked: the login stands, so
 * nothing that the member asked before had ended it, or their account.
 */
async function asMember(method: string, path: string): Promise<() => void> {
  const id = memberId();
  if (id && id !== confirmed && !ANYONE.includes(`${method} ${path}`)) {
    await whoIsHere().catch((e: unknown) => {
      if (!(e instanceof ApiError)) throw e;
      const { code, status, reason, retryAfter, message } = e;
      throw new ApiError(code, status, { reason, retryAfter, message, notSent: true });
    });
    if (memberId() !== id || confirmed !== id) {
      throw new ApiError("unauthorized", 401, { reason: "missing_token", notSent: true });
    }
  }
  const at = Date.now();
  return () => {
    if (id && memberId() === id && unanswered(id) && at >= askedUntil) {
      useAccount.getState().setAsked(id, null);
    }
  };
}

/** Somebody signs in here: what was the last member's, or about the last login, goes first. */
async function comeIn(userId: string): Promise<boolean> {
  unansweredPassword = null;
  const another = await handOver(userId);
  useAccount.getState().setAsked(userId, null);
  confirmed = userId;
  heardAt = Date.now();
  return another;
}

/**
 * Signs in. `agreement`: the account must accept the Terms & Conditions first; the page that asks
 * loads their text itself, so nobody waits for it here.
 */
export async function signIn(email: string, password: string): Promise<{ agreement: boolean }> {
  const res = await getAccountApi().login(email.trim(), password);
  await comeIn(res.user.id);
  const required = res.agreement?.required === true;
  useAccount.getState().setUser(res.user, { required });
  useTerms.getState().learn(res.user.id, res.agreement);
  syncNow();
  startAccountSync();
  return { agreement: required };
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
  const another = await comeIn(res.user.id);
  useAccount.getState().setUser(res.user, res.agreement);
  useTerms.getState().learn(res.user.id, res.agreement);
  // The new account starts from this phone: its settings are saved to it, not replaced by
  // the new account's defaults.
  adoptPhoneSettings(res.user.id, another);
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
 * stop the link, which needs none. A link of another account changes nothing here. When the
 * answer names nobody, the phone asks who is signed in by then (a login may have been on its way).
 */
export async function verifyEmailLink(token: string): Promise<void> {
  const api = getAccountApi();
  const signedIn = Boolean(memberId() && (await loginHere()));
  let res: { user: VerifiedUser | null };
  try {
    res = await api.verifyEmailLink(token, signedIn);
  } catch (e) {
    if (!(signedIn && e instanceof ApiError && e.status === 401)) throw e;
    res = await api.verifyEmailLink(token, false);
  }
  if (res.user) keepUser(res.user);
  else if (useAccount.getState().user) {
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
 * Records the acceptance, then resumes what the hold kept waiting: what was made here meanwhile
 * is sent now (src/sync/account.ts).
 */
export async function acceptAgreement(doc: AgreementDoc): Promise<void> {
  const asking = memberId();
  const res = await getAccountApi().acceptAgreement(consentFor(doc));
  // Somebody else is here by now: the acceptance was the other account's.
  if (!asking || memberId() !== asking) return;
  useTerms.getState().learn(asking, res?.agreement);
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

// ---------------------------------------------------------------------------------------
// The end of a login

/** Ending a login waits at most this long for what the account has not heard of. */
const LAST_SEND_MS = 2000;
/** And this long until the phone has noted what is being asked of the server. */
const NOTE_MS = 2000;

/**
 * Before this phone's session ends: what still waits here goes to the account now, if that is a
 * matter of a moment (1.4). What cannot go is kept for the member's next login here (./door.ts).
 */
export async function sendWaiting(): Promise<void> {
  // The words of a form that is open are with the rest of them.
  keepLastWords();
  const going = sendWhatWaits();
  if (going) await atMost(LAST_SEND_MS, going);
}

/** What `id` asked that may have ended their login, and has had no answer (src/store/account.ts). */
function unanswered(id: string | null): Asked | null {
  const { asked } = useAccount.getState();
  return id !== null && asked?.id === id ? asked : null;
}

/** An answer to what was asked before this moment says nothing about what is noted as asked. */
let askedUntil = Number.NEGATIVE_INFINITY;
/**
 * Where the connection broke, the server has done it by then or never will. Where the phone gave
 * up waiting (it waits 15 seconds, src/api/client.ts), it may still be at it for this long.
 */
const STILL_AT_IT_MS = 60_000;
const WAITED_LONG_MS = 10_000;

function mayHaveWorked(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true;
  return !e.notSent && (e.code === "offline" || e.status >= 500);
}

/** The login was found over while one of these was on its way: its own end says what that means. */
let trying: { over: boolean } | null = null;

type Ended = { done: true } | { done: false; over: boolean; error: unknown };

/**
 * Asks the server for something that ends the login of `id`, or their account (`what`). The phone
 * has noted that first, and keeps the note until it is known what came of it: the app may be
 * closed, or the answer lost, at any moment. A refusal, or a request that never went out, leaves
 * the note as it was.
 */
async function tryToEnd(
  id: string,
  what: Partial<Omit<Asked, "id">>,
  ask: () => Promise<unknown>,
): Promise<Ended> {
  const { setAsked } = useAccount.getState();
  const before = unanswered(id);
  const now = (trying = { over: false });
  const since = Date.now();
  askedUntil = Number.POSITIVE_INFINITY;
  setAsked(id, what);
  try {
    await atMost(NOTE_MS, whenKept([useAccount]));
    await ask();
    return { done: true };
  } catch (error) {
    const wrongPassword = error instanceof ApiError && error.reason === "wrong_password";
    // It knew the member: what was asked before this had not worked either.
    if (wrongPassword) setAsked(id, null);
    else if (!mayHaveWorked(error)) setAsked(id, before);
    const refused = error instanceof ApiError && error.status === 401 && !wrongPassword;
    const over = now.over || (refused && (await loginHere()) === false);
    return { done: false, over, error };
  } finally {
    trying = null;
    const until = Date.now();
    askedUntil = until - since < WAITED_LONG_MS ? until : until + STILL_AT_IT_MS;
  }
}

/** The login in the Keychain has ended: the server refused it, or something below ended it. */
function loginEnded(): void {
  if (trying) trying.over = true;
  else if (parting !== undefined) void leaveHere(parting);
  else void loginOver();
}

/**
 * There is no login here any more and nobody here has just ended it: a lost answer explains it, if
 * there was one. After a deletion, which ends every login, it most likely worked: what was the
 * member's on this phone goes, as the page said, and the landing says how to make sure.
 * Otherwise they logged out of every device or changed the password on another one, or the login
 * ran out, and the landing says that.
 */
async function loginOver(): Promise<void> {
  const { user, asked } = useAccount.getState();
  // The server had said yes, and the app was closed before everything had left the phone.
  if (asked?.deletion === "done") return accountGone(asked.id, "account.deleted");
  if (!user) return;
  const lost = unanswered(user.id);
  if (lost?.deletion) return accountGone(user.id, "account.deletedLikely");
  await leaveHere(lost ? "account.everywhere.done" : "account.loginEnded");
}

/** The account of `id` is gone: so is all it had here. Somebody else may be here by now. */
function accountGone(id: string, line: MessageKey): Promise<void> {
  const { user, previous } = useAccount.getState();
  const last = user?.id ?? previous?.id ?? id;
  return last === id ? forgetMember(id, line) : forgetWhatWasKept(id);
}

/**
 * Signs out. The phone forgets the account whatever the server answers, so the sign-in wall
 * (src/onboarding/gate.ts) brings the landing back at once. `line`: what the landing then says;
 * without one, the page that asked says it.
 */
export async function signOut(line: MessageKey | null = null): Promise<void> {
  // After a deletion without an answer it shows now, if it can, whether the account is gone.
  if (unanswered(memberId())?.deletion) await atMost(LAST_SEND_MS, getAccountApi().me());
  if (!memberId()) return;
  parting = line;
  try {
    await sendWaiting();
    await getAccountApi().logout();
  } finally {
    const left = leaveHere(line);
    parting = undefined;
    await left;
  }
}

/**
 * Logs out of every device (§7.1): the server ends every login of the account, in the apps and
 * on the website, this phone's too, and only then does this phone forget the account. A
 * refusal, or no answer, is thrown and changes nothing here.
 *
 * A login the server had ended already is over here as well. An earlier try whose answer was
 * lost shows this way that it worked; otherwise the login ended some other way, and the landing
 * says that the other devices were not logged out (the answer here is then false).
 */
export async function signOutEverywhere(): Promise<boolean> {
  const id = memberId();
  if (!id) return false;
  const before = unanswered(id);
  const ended = await tryToEnd(id, { everywhere: true }, async () => {
    await sendWaiting();
    await getAccountApi().logoutAll();
  });
  // Logged out, and somebody else may be here, while this was on its way.
  if (memberId() !== id) return ended.done;
  if (ended.done) {
    await leaveHere("account.everywhere.done");
    useAccount.getState().setAsked(id, null);
    return true;
  }
  if (!ended.over) throw ended.error;
  if (before?.deletion) {
    await accountGone(id, "account.deletedLikely");
    return before.everywhere;
  }
  const worked = before?.everywhere === true || mayHaveWorked(ended.error);
  await leaveHere(worked ? "account.everywhere.done" : "account.everywhere.ended");
  return worked;
}

/** After the account is deleted, what was the member's on this phone goes too (./door.ts). */
export function clearAccountDataHere(): Promise<void> {
  const { user, previous } = useAccount.getState();
  return forgetMember(user?.id ?? previous?.id ?? null, null);
}

/**
 * Deletes the account on the server, then everything of it here; the landing says so. A wrong
 * password, a refusal, or no answer is thrown and changes nothing here: without internet nothing
 * is asked at all.
 *
 * A login found over was ended by an earlier try whose answer was lost, if there was one. Without
 * one it ended some other way, and the landing says that the account was not deleted (the answer
 * here is then false).
 */
export async function deleteAccount(password: string): Promise<boolean> {
  const id = memberId();
  if (!id) return false;
  if (!(await onlineNow())) throw new ApiError("offline", 0, { notSent: true });
  const before = unanswered(id);
  const ended = await tryToEnd(id, { deletion: "sent" }, () =>
    getAccountApi().deleteAccount(password),
  );
  if (ended.done) {
    useAccount.getState().setAsked(id, { deletion: "done" });
    await accountGone(id, "account.deleted");
    return true;
  }
  // Logged out while this was on its way: the landing has said so.
  if (memberId() !== id) return false;
  if (!ended.over) throw ended.error;
  const worked = Boolean(before?.deletion) || mayHaveWorked(ended.error);
  if (worked) await accountGone(id, "account.deletedLikely");
  else await leaveHere("account.notDeleted");
  return worked;
}

/** The member as the server answered a change (name, photo): kept, the Agreement's state too. */
function keepChanged(user: User): void {
  const current = useAccount.getState().user;
  if (current && current.id === user.id) useAccount.getState().setUser(user);
}

/**
 * 1.5: an account change is never sent from a phone that is offline: it certainly changes
 * nothing, and the page says so (offline.changesNeedInternet, src/account/messages.ts).
 */
async function onlineFirst(): Promise<void> {
  if (!(await onlineNow())) throw new ApiError("offline", 0, { notSent: true });
}

/** §7.2: the member's name, as on the website. */
export async function saveName(firstName: string, lastName: string): Promise<void> {
  await onlineFirst();
  const { user } = await getAccountApi().updateName(firstName.trim(), lastName.trim());
  keepChanged(user);
}

/** The member whose change of the password had no answer. In memory only. */
let unansweredPassword: string | null = null;

/** §7.2: a new password; every other device and browser is signed out, this one stays. */
export async function changePassword(current: string, next: string): Promise<void> {
  const id = memberId();
  await onlineFirst();
  try {
    await getAccountApi().changePassword(current, next);
  } catch (e) {
    if (mayHaveWorked(e)) unansweredPassword = id;
    throw e;
  }
  unansweredPassword = null;
}

/**
 * An earlier change of this member's password got no answer: the new one may be in force, and
 * the old one refused for that reason.
 */
export function passwordMayHaveChanged(): boolean {
  const id = memberId();
  return id !== null && unansweredPassword === id;
}

/** §7.7: the profile photo (a JPEG the app made); the new address is kept at once. */
export async function setProfilePhoto(jpegBase64: string): Promise<void> {
  await onlineFirst();
  const { user } = await getAccountApi().setPhoto(jpegBase64);
  keepChanged(user);
}

/** §7.7: the photo is removed; the initials show again. */
export async function removeProfilePhoto(): Promise<void> {
  await onlineFirst();
  const { user } = await getAccountApi().removePhoto();
  keepChanged(user);
}

/** When /me was asked for last, and when the server last said who is here. */
let askedAt = Number.NEGATIVE_INFINITY;
let heardAt = Number.NEGATIVE_INFINITY;
/** At most once a minute: Profile asks who the member is now. */
const ASK_EVERY_MS = 60_000;
/** An app that was left open asks again as it comes back, once the last answer is this old. */
const ASK_ON_RETURN_MS = 60 * 60_000;

/**
 * When Profile is shown, and as an app that was left open comes back: the member as the server
 * knows them now (a photo or name changed on the website shows here too), and whether the Terms
 * have changed (src/account/TermsNotice.tsx, AccountGate). Quiet: offline or refused, the kept
 * answer stays (a refused token signs the device out itself).
 */
export async function refreshMe(now = Date.now(), old = 0): Promise<void> {
  if (!memberId() || now - askedAt < ASK_EVERY_MS || now - heardAt < old) return;
  askedAt = now;
  await whoIsHere().catch(() => undefined);
}

/** Tests: the next refreshMe asks at once. */
export function resetRefreshMe(): void {
  askedAt = heardAt = Number.NEGATIVE_INFINITY;
}
