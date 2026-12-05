/**
 * The account's actions, used by the Account screens and at launch. The screens only draw;
 * these keep the Keychain, the account store and the sync in step.
 */
import { getAccountApi, getSession, setOnSignedOut } from "@/api";
import type { AgreementConsent, AgreementDoc, BirthAnswer } from "@/api/account";
import { ApiError } from "@/api/errors";
import { deviceLocaleTags } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";
import { setAccountApi, startAccountSync, syncNow } from "@/sync/account";

export const locale = () => resolveLocale(useSettings.getState().locale, deviceLocaleTags());

function forgetAccountHere(): void {
  useAccount.getState().clear();
  useFavorites.getState().forgetAccount();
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

export async function deleteAccount(password: string): Promise<void> {
  await getAccountApi().deleteAccount(password);
  forgetAccountHere();
}
