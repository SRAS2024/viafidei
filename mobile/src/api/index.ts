import Constants from "expo-constants";
import { Platform } from "react-native";

import { resolveLocale } from "@/i18n/locales";
import { deviceLocaleTags } from "@/i18n";
import { useSettings } from "@/store/settings";
import { AccountApi } from "./account";
import { resolveApiBase } from "./baseUrl";
import { MemoryCache, SqliteCache, type ResponseCache } from "./cache";
import { MemberClient } from "./asMember";
import type { ApiClient } from "./client";
import { ApiError } from "./errors";
import { secureStore, Session, type Tokens } from "./session";

export * from "./types";
export * from "./errors";
export { ApiClient, type ApiResult, type GetOptions } from "./client";
export { PRODUCTION_API } from "./baseUrl";
export { accountErrorKey, type AgreementDoc, type AgreementStanding, type User } from "./account";

const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

/**
 * Who is asking, on every request. `X-Client: viafidei-<os>/<build>` is the apps' marker the
 * server reads (docs/api-v1.md §7.5): GET /agreement then answers for the apps (no key point
 * about gifts, Part 3 marked websiteOnly). The website's `x-vf-app` is not sent: its
 * middleware removes it from every request that does not carry `?app=1` or its cookie.
 */
export function clientHeaders(): Record<string, string> {
  const os = Platform.OS === "android" ? "android" : "ios";
  const build =
    (Platform.OS === "ios"
      ? Constants.expoConfig?.ios?.buildNumber
      : String(Constants.expoConfig?.android?.versionCode ?? "")) || "0";
  return {
    "User-Agent": `ViaFidei/${APP_VERSION} (${os}; ${String(Platform.Version)})`,
    "X-Client": `viafidei-${os}/${build}`,
  };
}

let basePromise: Promise<string> | null = null;
let baseKey = "";

/** The API base for this session (re-resolved when the development override changes). */
export function apiBase(): Promise<string> {
  const override = useSettings.getState().apiBaseOverride;
  const envBase = process.env.EXPO_PUBLIC_VF_API_BASE ?? null;
  const key = `${override}|${envBase}`;
  if (!basePromise || key !== baseKey) {
    baseKey = key;
    basePromise = resolveApiBase({ isDev: __DEV__, os: Platform.OS, override, envBase });
  }
  return basePromise;
}

let cache: ResponseCache | null = null;
function responseCache(): ResponseCache {
  if (!cache) {
    try {
      cache = Platform.OS === "web" ? new MemoryCache() : new SqliteCache();
    } catch {
      cache = new MemoryCache();
    }
  }
  return cache;
}

let session: Session | null = null;
let onSignedOut: () => void = () => undefined;

/** What happens on this phone when the server ends the session (set by the account layer). */
export function setOnSignedOut(fn: () => void): void {
  onSignedOut = fn;
}
let client: ApiClient | null = null;

export function getSession(): Session {
  if (!session) {
    session = new Session(
      secureStore(),
      async (refreshToken) => {
        let res: { tokens?: Tokens } | null;
        try {
          res = await getApiClient().send("POST", "/auth/refresh", { refreshToken });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) return null; // invalid, expired or reused
          throw e;
        }
        // An answer without a pair is a failed call, never a refusal.
        if (!res?.tokens?.accessToken || !res.tokens.refreshToken) {
          throw new ApiError("server_error", 500);
        }
        return res.tokens;
      },
      Date.now,
      () => onSignedOut(),
    );
  }
  return session;
}

export function getApiClient(): ApiClient {
  if (!client) {
    client = new MemberClient({
      baseUrl: apiBase,
      locale: () => resolveLocale(useSettings.getState().locale, deviceLocaleTags()),
      cache: responseCache(),
      headers: clientHeaders,
      getAccessToken: () => getSession().accessToken(),
      refreshTokens: (refused) => getSession().refresh(refused),
      login: () => getSession().login(),
    });
  }
  return client;
}

let accountApi: AccountApi | null = null;

/** Accounts and the Agreement (src/api/account.ts), sharing the client and the Keychain. */
export function getAccountApi(): AccountApi {
  accountApi ??= new AccountApi(getApiClient(), getSession());
  return accountApi;
}
