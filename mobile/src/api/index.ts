import Constants from "expo-constants";
import { Platform } from "react-native";

import { resolveLocale } from "@/i18n/locales";
import { deviceLocaleTags } from "@/i18n";
import { useSettings } from "@/store/settings";
import { resolveApiBase } from "./baseUrl";
import { MemoryCache, SqliteCache, type ResponseCache } from "./cache";
import { ApiClient } from "./client";
import { ApiError } from "./errors";
import { secureStore, Session, type Tokens } from "./session";

export * from "./types";
export * from "./errors";
export { ApiClient, type ApiResult, type GetOptions } from "./client";
export { PRODUCTION_API } from "./baseUrl";

const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

function clientHeaders(): Record<string, string> {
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
let client: ApiClient | null = null;

export function getSession(): Session {
  if (!session) {
    session = new Session(secureStore(), async (refreshToken) => {
      try {
        const res = await getApiClient().send<{ tokens: Tokens }>("POST", "/auth/refresh", {
          refreshToken,
        });
        return res?.tokens ?? null;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null; // invalid, expired or reused
        throw e;
      }
    });
  }
  return session;
}

export function getApiClient(): ApiClient {
  if (!client) {
    client = new ApiClient({
      baseUrl: apiBase,
      locale: () => resolveLocale(useSettings.getState().locale, deviceLocaleTags()),
      cache: responseCache(),
      headers: clientHeaders,
      getAccessToken: () => getSession().accessToken(),
      refreshTokens: () => getSession().refresh(),
    });
  }
  return client;
}
