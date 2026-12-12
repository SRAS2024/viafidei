/**
 * Accounts (docs/api-v1.md §7) and the Via Fidei Agreement (§7.5, built on the agreement
 * lane). Every call goes through the shared client; tokens go only to the Keychain.
 *
 * The Agreement step is shown only once the live API answers `GET /agreement` with 200:
 * until then the production server would refuse the extra fields (its bodies are strict),
 * so nothing about the Agreement is sent.
 */
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";

import { SUPPORTED_LOCALES, type Locale } from "@/i18n/locales";
import type { ParishSummary } from "./types";
import { ApiError } from "./errors";
import type { ApiClient } from "./client";
import type { Session, Tokens } from "./session";

export type User = {
  id: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  language: string;
  createdAt: string;
  /**
   * The profile photo's address (docs/api-v1.md §7.7: signed, loads without a token; never
   * logged or shared), null without a photo, absent from a server from before photos (the
   * app then shows the initials and offers no photo actions).
   */
  photoUrl?: string | null;
};

export type AgreementCheck = {
  doc: AgreementDoc | null;
  state: "live" | "absent" | "unknown";
  /** `doc` is the copy saved on this device: the server could not be asked just now. */
  saved?: boolean;
  /** Why there is no doc (offline, a server error, too many requests). */
  error?: ApiError;
};

/** A copy of the Agreement saved on this device, and the language it was asked in. */
export type SavedAgreement = { doc: AgreementDoc; locale: Locale };

/** Where a member stands with the Agreement (docs/api-v1.md §7.5). */
export type AgreementStanding = {
  required: boolean;
  /** The version in force now. */
  version: string;
  sha256: string;
  /** The newest acceptance that still counts: none once a new version asks everybody again. */
  accepted: { version: string; at: string } | null;
  acceptedOnThisPlatform?: boolean;
  url?: string;
};

/**
 * The server's words for the Agreement's pages. Since 1.4 the app asks for it with one control of
 * its own (src/components/TermsCheck.tsx); the lead, the key points and the two boxes' sentences
 * the server still sends beside these are for the apps before it.
 */
export type AgreementScreenWords = {
  title: string;
  /** Why the text is in English, for a reader of another language; null when it is not. */
  englishShown: string | null;
};

export type AgreementDoc = {
  version: string;
  effectiveDate: string;
  sha256: string;
  locale: string;
  /** The language the app asked for (`locale` is the one shown). */
  requestedLocale?: string;
  translated?: boolean;
  shownSha256?: string;
  title: string;
  material?: boolean;
  changeSummary?: string | null;
  url: string;
  privacyUrl?: string;
  screen: AgreementScreenWords;
  sections?: AgreementPart[];
  body?: string;
};

/** Whether an answer (or a saved copy) is the Agreement: an acceptance must name its sha256. */
function isAgreement(data: AgreementDoc | null | undefined): data is AgreementDoc {
  return Boolean(data) && typeof data?.sha256 === "string";
}

/**
 * One Part of the Agreement's outline (`sections` in §7.5). For the apps the server marks
 * Part 3 (Giving) `websiteOnly`, with `websiteOnlyNote` in the reader's language: the app
 * shows it folded closed under that note. The text itself never changes.
 */
export type AgreementPart = {
  id: string;
  number?: number | string;
  heading: string;
  name?: string;
  websiteOnly?: boolean;
  websiteOnlyNote?: string | null;
  sections?: { id: string; number?: number | string; heading: string }[];
};

/**
 * Pure and tested: whether a Part is shown folded closed in the apps, and the note under its
 * heading. The server's `websiteOnly` decides; a server that does not send it yet (an older
 * deploy) still has Part 3 folded by its stable id, `giving`, with the app's own note.
 */
export function websiteOnlyPart(
  part: AgreementPart,
  parts: AgreementPart[],
  fallbackNote: string,
): { folded: boolean; note: string | null } {
  const serverSays = parts.some((p) => typeof p.websiteOnly === "boolean");
  const folded = serverSays ? part.websiteOnly === true : part.id === "giving";
  if (!folded) return { folded: false, note: null };
  const note = typeof part.websiteOnlyNote === "string" ? part.websiteOnlyNote.trim() : "";
  return { folded: true, note: note || fallbackNote };
}

/**
 * Pure and tested: the note that the Agreement is shown in English, only when the reader
 * asked for another language (as the website does). The API sends it with every untranslated
 * answer, English included, where it would only confuse.
 */
export function englishShownNote(doc: Pick<AgreementDoc, "locale" | "requestedLocale" | "screen">) {
  const asked = (doc.requestedLocale ?? doc.locale ?? "en").toLowerCase();
  return doc.screen.englishShown && !asked.startsWith("en") ? doc.screen.englishShown : null;
}

/**
 * The month and year of birth sent with a sign-up (never stored or logged, on the phone or
 * the server), and the parent's or guardian's agreement for ages 13 to 17.
 */
export type BirthAnswer = { month: number; year: number; parentConsent: boolean };

export type AgreementConsent = {
  version: string;
  sha256: string;
  shownLocale?: string;
  consents: { agreement: true; faith: true };
};

/** §7.3: the member's parish was withdrawn and nothing took its place (null otherwise). */
export type ServerParishWithdrawn = {
  id: string;
  name: string;
  nameOriginal?: string | null;
  reason?: string | null;
};

export type ServerSettings = {
  language?: string;
  prayerLanguage?: string | null;
  theme?: "light" | "dark" | "system";
  audioVoice?: "female" | "male";
  audioRate?: 1 | 1.25 | 1.5;
  myParish?: ParishSummary | null;
  /** Absent on a server from before it (then nothing is known either way). */
  myParishWithdrawn?: ServerParishWithdrawn | null;
  /** The Church whose calendar the member chose (a /calendars id), or null if never chosen. */
  church?: string | null;
  /** The country chosen for that calendar, or null for automatic (not kept by the apps). */
  country?: string | null;
};

/**
 * The account's settings as a PATCH: `myParish` and `church` only when the member changed
 * them here (an echo would clear or re-set the account's choice), `myParishWithdrawn: null`
 * only to dismiss the "no longer listed" notice.
 */
export type SettingsPatch = Omit<
  ServerSettings,
  "myParish" | "myParishWithdrawn" | "church" | "country"
> & {
  myParish?: { id: string } | null;
  myParishWithdrawn?: null;
  church?: string;
};

export type ServerFavorite = {
  favoriteId: string;
  savedAt: string;
  item: { id: string; type: string; slug: string; title: string; subtitle?: string };
  /** §7.2: withdrawn with nothing in its place; `reason` as a parish's 410 (§4.4), else null. */
  withdrawn?: { reason?: string | null } | null;
};

/** A day's readings as `GET /api/v1/readings` names them (docs/api-v1.md §7.9). */
export type ReadingRef = {
  date: string;
  church: string;
  mass: string | null;
  variant: string | null;
};

/** A saved reading as the account lists it (§7.9), newest saved first. */
export type ServerSavedReading = ReadingRef & { savedId: string; savedAt: string; title: string };

/**
 * A change to the days of prayer (§7.10), done in this order: erase them all, take days away, add
 * days. At most 400 dates in each list. They go in the body, never in the address.
 */
export type PrayerDaysChange = { clear?: true; remove?: string[]; add?: string[] };

/** Pure and tested: a saved reading's address: its date in the path, the rest in the query. */
export function savedReadingPath(r: ReadingRef): string {
  const query = [
    `church=${encodeURIComponent(r.church)}`,
    ...(r.mass ? [`mass=${encodeURIComponent(r.mass)}`] : []),
    ...(r.variant ? [`variant=${encodeURIComponent(r.variant)}`] : []),
  ];
  return `/me/readings/${encodeURIComponent(r.date)}?${query.join("&")}`;
}

export const APP_VERSION_LABEL = (): string => {
  const v = Constants.expoConfig?.version ?? "1.0.0";
  const build =
    Platform.OS === "ios"
      ? Constants.expoConfig?.ios?.buildNumber
      : String(Constants.expoConfig?.android?.versionCode ?? "");
  return `${v} (${build || "0"})`.slice(0, 40);
};

const platform = (): "ios" | "android" => (Platform.OS === "android" ? "android" : "ios");

/** Logging out waits at most this long for the server's answer. */
export const LOGOUT_WAITS_MS = 4000;

export class AccountApi {
  /** Cached answer of the Agreement check for this run (a doc when live). */
  private agreementProbe: Promise<AgreementCheck> | null = null;
  private agreementProbeLocale = "";

  constructor(
    private readonly client: ApiClient,
    private readonly session: Session,
    private readonly randomBytes: (n: number) => Uint8Array = (n) => Crypto.getRandomBytes(n),
  ) {}

  /**
   * The current Agreement in `locale`, or null when the live API does not have it yet
   * (404), or the server could not be asked and no copy was saved. Asked once per run.
   */
  async agreement(locale: string, fresh = false): Promise<AgreementDoc | null> {
    return (await this.agreementCheck(locale, fresh)).doc;
  }

  /**
   * The Agreement and whether the answer is known: "live" (a doc), "absent" (the server
   * answered that it has none: 404 or 410) or "unknown" (no answer: offline, a timeout, a
   * server error). Sign-up never registers on "unknown": the live server would refuse an
   * account made without the Agreement. The text is kept on this device (1.4: it opens
   * offline); when the server cannot be asked, that copy is the answer, marked `saved`.
   * Only the server's own doc is remembered for the run. `fresh` asks again, past any copy
   * the network keeps.
   */
  agreementCheck(locale: string, fresh = false): Promise<AgreementCheck> {
    if (!this.agreementProbe || fresh || this.agreementProbeLocale !== locale) {
      this.agreementProbeLocale = locale;
      const probe: Promise<AgreementCheck> = this.client
        .get<AgreementDoc>("/agreement", { query: { locale }, keep: true, fresh })
        .then((r): AgreementCheck =>
          isAgreement(r.data)
            ? { doc: r.data, state: "live", ...(r.source === "cache" ? { saved: true } : null) }
            : { doc: null, state: "unknown" },
        )
        .catch((e: unknown): AgreementCheck => ({
          doc: null,
          state:
            e instanceof ApiError && (e.status === 404 || e.status === 410) ? "absent" : "unknown",
          ...(e instanceof ApiError ? { error: e } : null),
        }));
      this.agreementProbe = probe;
      // Without a doc, or with a saved one, the server is asked again next time.
      void probe.then((c) => {
        if ((!c.doc || c.saved) && this.agreementProbe === probe) this.agreementProbe = null;
      });
    }
    return this.agreementProbe;
  }

  /**
   * The copy of the Agreement saved on this device, without asking the server: in `locale`,
   * else in English, else in any other language the app has been read in (1.4, design D8).
   */
  async savedAgreement(locale: Locale): Promise<SavedAgreement | null> {
    for (const l of [locale, ...SUPPORTED_LOCALES.filter((other) => other !== locale)]) {
      // The key agreementCheck saved it under in that language.
      const query = { lang: l, locale: l };
      const doc = await this.client.cached<AgreementDoc>("/agreement", { noLang: true, query });
      if (isAgreement(doc)) return { doc, locale: l };
    }
    return null;
  }

  private async device(withAppVersion: boolean) {
    const installId = await this.session.installId(this.randomBytes);
    const name = (Constants.deviceName ?? "").slice(0, 80) || undefined;
    return {
      ...(name ? { name } : {}),
      platform: platform(),
      installId,
      ...(withAppVersion ? { appVersion: APP_VERSION_LABEL() } : {}),
    };
  }

  async login(
    email: string,
    password: string,
    agreementLive: boolean,
  ): Promise<{ user: User; agreement: AgreementStanding | null }> {
    const res = await this.client.send<{
      user: User;
      tokens: Tokens;
      agreement?: AgreementStanding | null;
    }>("POST", "/auth/login", { email, password, device: await this.device(agreementLive) });
    if (!res?.tokens) throw new ApiError("server_error", 500);
    await this.session.save(res.tokens);
    return { user: res.user, agreement: res.agreement ?? null };
  }

  registrationToken(): Promise<{ token: string; notBefore: string; expiresAt: string } | null> {
    return this.client.send("POST", "/auth/registration-token");
  }

  async register(input: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    language: string;
    registrationToken: string;
    agreement: AgreementConsent | null;
    birth: BirthAnswer;
  }): Promise<{ user: User; verificationEmailSent: boolean | null }> {
    const { agreement, birth, ...rest } = input;
    const res = await this.client.send<{
      user: User;
      tokens: Tokens;
      verificationEmailSent?: boolean;
    }>("POST", "/auth/register", {
      ...rest,
      // The age check of the shared contract: month 1-12 and a four-digit year, and for
      // 13 to 17 the parent's or guardian's agreement. Sent, never kept on the phone.
      birthMonth: birth.month,
      birthYear: birth.year,
      ...(birth.parentConsent ? { parentConsent: true } : {}),
      device: await this.device(Boolean(agreement)),
      ...(agreement ? { agreement } : {}),
    });
    if (!res?.tokens) throw new ApiError("server_error", 500);
    await this.session.save(res.tokens);
    return {
      user: res.user,
      // A server from before the verification code says nothing: unknown (null).
      verificationEmailSent:
        typeof res.verificationEmailSent === "boolean" ? res.verificationEmailSent : null,
    };
  }

  /** §7.6: the six digits from the verification email (normalized before they are sent). */
  async verifyEmail(code: string): Promise<{ user: User }> {
    const res = await this.client.send<{ user: User }>(
      "POST",
      "/auth/verify-email",
      { code },
      { auth: true },
    );
    if (!res?.user) throw new ApiError("server_error", 500);
    return { user: res.user };
  }

  /** §7.6: a new verification email (a new link and code); answers the address it went to. */
  async resendVerification(): Promise<{ email: string | null }> {
    const res = await this.client.send<{ sent?: boolean; email?: string }>(
      "POST",
      "/auth/resend-verification",
      undefined,
      { auth: true },
    );
    return { email: typeof res?.email === "string" ? res.email : null };
  }

  /**
   * §7.6: the token of an incoming "Verify email" link. No sign-in is needed (the link is the
   * proof); signed in, the bearer goes too and the answer then carries the member's `user`.
   */
  async verifyEmailLink(token: string, signedIn: boolean): Promise<{ user: User | null }> {
    const res = await this.client.send<{ verified?: boolean; user?: User }>(
      "POST",
      "/auth/verify-email-link",
      { token },
      { auth: signedIn },
    );
    if (!res?.verified) throw new ApiError("server_error", 500);
    return { user: res.user ?? null };
  }

  /**
   * Asks for the reset email. The install's id goes with it (docs/api-v1.md §7.2, the security
   * contract): an install that has signed in to the account before is never held by the
   * account's cap on reset emails. A server from before that refuses the unknown field
   * (400): then the address alone is sent, as before.
   */
  async forgotPassword(email: string): Promise<unknown> {
    const installId = await this.session.installId(this.randomBytes);
    try {
      return await this.client.send("POST", "/auth/forgot-password", {
        email,
        device: { platform: platform(), installId },
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        return this.client.send("POST", "/auth/forgot-password", { email });
      }
      throw e;
    }
  }

  me(): Promise<{ user: User; agreement?: AgreementStanding } | null> {
    return this.client.send("GET", "/me", undefined, { auth: true });
  }

  acceptAgreement(consent: AgreementConsent): Promise<{ agreement: AgreementStanding } | null> {
    return this.client.send(
      "POST",
      "/agreement/accept",
      { ...consent, appVersion: APP_VERSION_LABEL() },
      { auth: true },
    );
  }

  /**
   * Ends this phone's session on the server (best effort) and forgets the tokens. A slow network
   * never holds somebody who is leaving: after a few seconds the phone forgets them all the
   * same, and a request that is on its way goes on by itself, in the name of this login only.
   */
  async logout(): Promise<void> {
    if (await this.session.signedIn()) {
      // Offline or already ended: the phone forgets the tokens either way.
      const asked = this.client
        .send("POST", "/auth/logout", undefined, { auth: true })
        .catch(() => undefined);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const longEnough = new Promise<void>((done) => {
        timer = setTimeout(done, LOGOUT_WAITS_MS);
      });
      await Promise.race([asked, longEnough]);
      clearTimeout(timer);
    }
    await this.session.signOut();
  }

  /**
   * Ends every login of the account (POST /auth/logout-all, 204): the apps', the website's and
   * this one. This device forgets its tokens once the server has said so; a refusal, or no
   * answer, is thrown and leaves them as they are.
   */
  async logoutAll(): Promise<void> {
    const login = this.session.login();
    await this.client.send("POST", "/auth/logout-all", undefined, { auth: true });
    await this.endHere(login);
  }

  async deleteAccount(currentPassword: string): Promise<void> {
    const login = this.session.login();
    await this.client.send("DELETE", "/me", { currentPassword }, { auth: true });
    await this.endHere(login);
  }

  /** Forgets the tokens, unless that login ended meanwhile: another member's may be here now. */
  private async endHere(login: number): Promise<void> {
    if (this.session.login() === login) await this.session.signOut();
  }

  /** §7.2 PATCH /me: the member's name (the website's profile shows the same). */
  async updateName(firstName: string, lastName: string): Promise<{ user: User }> {
    const res = await this.client.send<{ user: User }>(
      "PATCH",
      "/me",
      { firstName, lastName },
      { auth: true },
    );
    if (!res?.user) throw new ApiError("server_error", 500);
    return { user: res.user };
  }

  /** §7.2 POST /me/password: every other session ends; this one stays. */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.client.send(
      "POST",
      "/me/password",
      { currentPassword, newPassword },
      { auth: true },
    );
  }

  /**
   * §7.7 PUT /me/photo: a JPEG the app made (the centred square, 512 × 512), as the data
   * URL the website's own picker sends. Answers the member with the new `photoUrl`.
   */
  async setPhoto(jpegBase64: string): Promise<{ user: User }> {
    const res = await this.client.send<{ user: User }>(
      "PUT",
      "/me/photo",
      { dataUrl: `data:image/jpeg;base64,${jpegBase64}` },
      { auth: true },
    );
    if (!res?.user) throw new ApiError("server_error", 500);
    return { user: res.user };
  }

  /** §7.7 DELETE /me/photo: the photo is removed (also when there was none). */
  async removePhoto(): Promise<{ user: User }> {
    const res = await this.client.send<{ user: User }>("DELETE", "/me/photo", undefined, {
      auth: true,
    });
    if (!res?.user) throw new ApiError("server_error", 500);
    return { user: res.user };
  }

  settings(): Promise<ServerSettings | null> {
    return this.client.send("GET", "/me/settings", undefined, { auth: true });
  }

  patchSettings(patch: SettingsPatch): Promise<ServerSettings | null> {
    return this.client.send("PATCH", "/me/settings", patch, { auth: true });
  }

  async favorites(): Promise<ServerFavorite[]> {
    const all: ServerFavorite[] = [];
    for (let page = 1; page <= 10; page++) {
      const res = await this.client.send<{
        items: ServerFavorite[];
        page?: { page?: number; totalPages?: number; hasMore?: boolean };
      }>("GET", `/me/favorites?page=${page}&pageSize=100`, undefined, { auth: true });
      const items = res?.items ?? [];
      all.push(...items);
      const p = res?.page;
      const more =
        p?.hasMore ?? (p?.totalPages != null ? page < p.totalPages : items.length >= 100);
      if (!more) break;
    }
    return all;
  }

  putFavorite(type: string, slug: string): Promise<unknown> {
    return this.client.send(
      "PUT",
      `/me/favorites/${encodeURIComponent(type)}/${encodeURIComponent(slug)}`,
      undefined,
      {
        auth: true,
      },
    );
  }

  deleteFavorite(type: string, slug: string): Promise<unknown> {
    return this.client.send(
      "DELETE",
      `/me/favorites/${encodeURIComponent(type)}/${encodeURIComponent(slug)}`,
      undefined,
      { auth: true },
    );
  }

  /** §7.9: the readings the member saved, newest saved first (every page, at most 1,000). */
  async savedReadings(): Promise<ServerSavedReading[]> {
    const all: ServerSavedReading[] = [];
    for (let page = 1; page <= 10; page++) {
      const res = await this.client.send<{
        items: ServerSavedReading[];
        page?: { number?: number; count?: number; totalPages?: number; hasMore?: boolean };
      }>("GET", `/me/readings?page=${page}&pageSize=100`, undefined, { auth: true });
      const items = res?.items ?? [];
      all.push(...items);
      const p = res?.page;
      const pages = p?.count ?? p?.totalPages;
      const more = p?.hasMore ?? (pages != null ? page < pages : items.length >= 100);
      if (!more) break;
    }
    return all;
  }

  /** §7.9: saves a day's readings (again: its title is updated). */
  putSavedReading(r: ReadingRef, title: string): Promise<unknown> {
    return this.client.send("PUT", savedReadingPath(r), { title }, { auth: true });
  }

  /** §7.9: a saved reading leaves the account (204 whether or not it was there). */
  deleteSavedReading(r: ReadingRef): Promise<unknown> {
    return this.client.send("DELETE", savedReadingPath(r), undefined, { auth: true });
  }

  /** §7.10 (1.4): the days the member prayed, newest first: dates, and nothing else. */
  async prayerDays(): Promise<string[]> {
    return daysAnswered(
      await this.client.send<{ days?: unknown }>("GET", "/me/prayer-days", undefined, {
        auth: true,
      }),
    );
  }

  /** §7.10: changes them; answers the days the account has afterwards. */
  async changePrayerDays(change: PrayerDaysChange): Promise<string[]> {
    return daysAnswered(
      await this.client.send<{ days?: unknown }>("PATCH", "/me/prayer-days", change, {
        auth: true,
      }),
    );
  }
}

/** The days in an answer; one without any list is a failed call, not a member without days. */
function daysAnswered(res: { days?: unknown } | null): string[] {
  if (!Array.isArray(res?.days)) throw new ApiError("server_error", 500);
  return res.days.filter((d): d is string => typeof d === "string");
}

/** The words shown for a refused account call (the server's messages are for logs only). */
export function accountErrorKey(e: unknown): string {
  if (!(e instanceof ApiError)) return "site:auth.error.generic";
  if (e.code === "offline") return "account.offline";
  switch (e.reason) {
    case "invalid_credentials":
      return "site:auth.invalid";
    case "account_locked":
      return "site:auth.error.accountLocked";
    case "email_taken":
      return "site:auth.error.exists";
    case "weak_password":
      return "site:auth.weakPassword";
    case "placeholder_name":
      return "account.error.placeholderName";
    case "daily_limit":
      return "site:auth.error.dailyLimit";
    case "wrong_password":
      return "site:account.delete.wrongPassword";
    // The age question's refusals, in the website's words ({min} and {adult}: see
    // src/account/messages.ts accountErrorText, which fills them in).
    case "birth_date_required":
      return "account.age.invalid";
    // The app's own sentence (1.4): the website's adds that it can be used without an account.
    case "age_too_young":
      return "account.age.tooYoung";
    case "parent_consent_required":
      return "site:auth.age.parentMissing";
    default:
      break;
  }
  if (e.code === "rate_limited") return "site:auth.error.rateLimited";
  return "site:auth.error.generic";
}
