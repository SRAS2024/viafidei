/**
 * The account's actions, used by the Account screens and at launch. The screens only draw;
 * these keep the Keychain, the account store and the sync in step.
 */
import * as Notifications from "expo-notifications";

import { getAccountApi, getSession, setOnSignedOut } from "@/api";
import type { AgreementConsent, AgreementDoc, BirthAnswer } from "@/api/account";
import { ApiError } from "@/api/errors";
import { deviceLocaleTags } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useLists } from "@/store/lists";
import { hourReminders, useReminders } from "@/store/reminders";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { resetSettingsSync, setAccountApi, startAccountSync, syncNow } from "@/sync/account";

export const locale = () => resolveLocale(useSettings.getState().locale, deviceLocaleTags());

function forgetAccountHere(): void {
  useAccount.getState().clear();
  useFavorites.getState().forgetAccount();
  resetSettingsSync();
}

let booted = false;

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
}): Promise<void> {
  const api = getAccountApi();
  const res = await api.register({ ...input, email: input.email.trim(), language: locale() });
  useAccount.getState().setUser(res.user, null);
  syncNow();
  startAccountSync();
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

export async function signOut(): Promise<void> {
  await getAccountApi().logout();
  forgetAccountHere();
}

/**
 * After the account is deleted, what was the member's on this phone goes too (the delete
 * screen says so): favorites, My parish and its notice, the prayer language, voice and
 * speed, every reminder with its scheduled and delivered notifications, and what was typed
 * into the lists' searches. The look, the language, the Church and downloaded pages stay
 * (public content, and how the app looks). The account is forgotten first, so none of this
 * is sent anywhere.
 */
export async function clearAccountDataHere(): Promise<void> {
  forgetAccountHere();
  useFavorites.getState().clearAll();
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
  useLists.setState({ lists: {} });
  const quietly = (f: () => Promise<unknown>) =>
    Promise.resolve()
      .then(f)
      .catch(() => undefined);
  await Promise.all([
    quietly(() => Notifications.cancelAllScheduledNotificationsAsync()),
    quietly(() => Notifications.dismissAllNotificationsAsync()),
  ]);
}

export async function deleteAccount(password: string): Promise<void> {
  await getAccountApi().deleteAccount(password);
  await clearAccountDataHere();
}
