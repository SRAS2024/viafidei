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
};

export type AgreementCheck = {
  doc: AgreementDoc | null;
  state: "live" | "absent" | "unknown";
};

export type AgreementStanding = {
  required: boolean;
  version: string;
  sha256: string;
  accepted: { version: string; at: string } | null;
  acceptedOnThisPlatform?: boolean;
  url?: string;
};

export type AgreementScreenWords = {
  title: string;
  lead: string;
  keyPointsHeading: string;
  keyPoints: string[];
  read: string;
  agreementCheckbox: string;
  faithCheckbox: string;
  englishGoverns: string;
  englishShown: string | null;
  missing: string;
  submit: string;
  accepted: string;
};

export type AgreementDoc = {
  version: string;
  effectiveDate: string;
  sha256: string;
  locale: string;
  translated?: boolean;
  shownSha256?: string;
  title: string;
  material?: boolean;
  changeSummary?: string | null;
  url: string;
  privacyUrl?: string;
  screen: AgreementScreenWords;
  sections?: { id: string; number?: string; heading: string; level?: number }[];
  body?: string;
};

export type AgreementConsent = {
  version: string;
  sha256: string;
  shownLocale?: string;
  consents: { agreement: true; faith: true };
};

export type ServerSettings = {
  language?: string;
  prayerLanguage?: string | null;
  theme?: "light" | "dark" | "system";
  audioVoice?: "female" | "male";
  audioRate?: 1 | 1.25 | 1.5;
  myParish?: ParishSummary | null;
};

export type ServerFavorite = {
  favoriteId: string;
  savedAt: string;
  item: { id: string; type: string; slug: string; title: string; subtitle?: string };
};

export const APP_VERSION_LABEL = (): string => {
  const v = Constants.expoConfig?.version ?? "1.0.0";
  const build =
    Platform.OS === "ios"
      ? Constants.expoConfig?.ios?.buildNumber
      : String(Constants.expoConfig?.android?.versionCode ?? "");
  return `${v} (${build || "0"})`.slice(0, 40);
};

const platform = (): "ios" | "android" => (Platform.OS === "android" ? "android" : "ios");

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
   * account made without the Agreement. Only a doc is remembered for the run.
   */
  agreementCheck(locale: string, fresh = false): Promise<AgreementCheck> {
    if (!this.agreementProbe || fresh || this.agreementProbeLocale !== locale) {
      this.agreementProbeLocale = locale;
      const probe: Promise<AgreementCheck> = this.client
        .get<AgreementDoc>("/agreement", { query: { locale } })
        .then((r): AgreementCheck =>
          r.data && typeof r.data.sha256 === "string"
            ? { doc: r.data, state: "live" }
            : { doc: null, state: "unknown" },
        )
        .catch((e: unknown): AgreementCheck => ({
          doc: null,
          state:
            e instanceof ApiError && (e.status === 404 || e.status === 410) ? "absent" : "unknown",
        }));
      this.agreementProbe = probe;
      // A probe without a doc is asked again next time instead of being remembered.
      void probe.then((c) => {
        if (!c.doc && this.agreementProbe === probe) this.agreementProbe = null;
      });
    }
    return this.agreementProbe;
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
  }): Promise<{ user: User }> {
    const { agreement, ...rest } = input;
    const res = await this.client.send<{ user: User; tokens: Tokens }>("POST", "/auth/register", {
      ...rest,
      device: await this.device(Boolean(agreement)),
      ...(agreement ? { agreement } : {}),
    });
    if (!res?.tokens) throw new ApiError("server_error", 500);
    await this.session.save(res.tokens);
    return { user: res.user };
  }

  forgotPassword(email: string): Promise<unknown> {
    return this.client.send("POST", "/auth/forgot-password", { email });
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

  /** Ends this phone's session on the server (best effort) and forgets the tokens. */
  async logout(): Promise<void> {
    try {
      if (await this.session.signedIn()) {
        await this.client.send("POST", "/auth/logout", undefined, { auth: true });
      }
    } catch {
      // Offline or already ended: the phone forgets the tokens either way.
    }
    await this.session.signOut();
  }

  async deleteAccount(currentPassword: string): Promise<void> {
    await this.client.send("DELETE", "/me", { currentPassword }, { auth: true });
    await this.session.signOut();
  }

  settings(): Promise<ServerSettings | null> {
    return this.client.send("GET", "/me/settings", undefined, { auth: true });
  }

  patchSettings(
    patch: Omit<ServerSettings, "myParish"> & { myParish?: { id: string } | null },
  ): Promise<ServerSettings | null> {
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
    default:
      break;
  }
  if (e.code === "rate_limited") return "site:auth.error.rateLimited";
  return "site:auth.error.generic";
}
