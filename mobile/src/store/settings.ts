import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { isLocale, type Locale } from "@/i18n/locales";

/** Light is the default look (the website's ivory); Dark; or follow the phone. */
export type Appearance = "light" | "dark" | "system";

export type SettingsState = {
  appearance: Appearance;
  /** null = follow the phone's language. */
  locale: Locale | null;
  /**
   * A development override for the API (a website running on this Mac). Ignored in release
   * builds, which only ever talk to https://etviafidei.com.
   */
  apiBaseOverride: string | null;
  setAppearance: (a: Appearance) => void;
  setLocale: (l: Locale | null) => void;
  setApiBaseOverride: (url: string | null) => void;
};

export const SETTINGS_STORAGE_KEY = "viafidei-settings";
export const SETTINGS_VERSION = 1;

export const DEFAULT_SETTINGS = {
  appearance: "light" as Appearance,
  locale: null as Locale | null,
  apiBaseOverride: null as string | null,
};

/** Pure and tested: turns whatever was stored (any version) into today's shape. */
export function migrateSettings(persisted: unknown, _version: number): typeof DEFAULT_SETTINGS {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as Record<
    string,
    unknown
  >;
  const appearance =
    p.appearance === "dark" || p.appearance === "system" || p.appearance === "light"
      ? p.appearance
      : DEFAULT_SETTINGS.appearance;
  return {
    appearance,
    locale: isLocale(p.locale) ? p.locale : null,
    apiBaseOverride: typeof p.apiBaseOverride === "string" ? p.apiBaseOverride : null,
  };
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setAppearance: (appearance) => set({ appearance }),
      setLocale: (locale) => set({ locale }),
      setApiBaseOverride: (apiBaseOverride) => set({ apiBaseOverride }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: SETTINGS_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        appearance: s.appearance,
        locale: s.locale,
        apiBaseOverride: s.apiBaseOverride,
      }),
      migrate: (persisted, version) => migrateSettings(persisted, version),
      merge: (persisted, current) => ({
        ...current,
        ...migrateSettings(persisted, SETTINGS_VERSION),
      }),
    },
  ),
);
