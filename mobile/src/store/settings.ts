import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { ParishSummary } from "@/api/types";
import { isLocale, type Locale } from "@/i18n/locales";

/** Light is the default look (the website's ivory); Dark; or follow the phone. */
export type Appearance = "light" | "dark" | "system";
export type Voice = "female" | "male";
export type Rate = 1 | 1.25 | 1.5;

/** The Churches the API accepts (§4.6), in its spelling. Only "roman" is computed today. */
export const CHURCHES = [
  "roman",
  "byzantine",
  "maronite",
  "chaldean",
  "coptic",
  "syro-malabar",
  "syro-malankara",
  "armenian",
  "ethiopic",
  "eritrean",
  "melkite",
  "ukrainian",
  "ruthenian",
  "romanian",
  "greek",
  "italo-albanian",
  "hungarian",
  "slovak",
  "bulgarian",
  "croatian-serbian",
  "macedonian",
  "albanian",
  "belarusian",
  "russian",
  "syriac",
] as const;
export type Church = (typeof CHURCHES)[number];

/** Languages a prayer may be shown in first (the website's prayer-language menu). */
export const PRAYER_LANGUAGES = ["en", "la", "el", "es", "fr", "it", "de", "pt", "pl"] as const;
export type PrayerLanguage = (typeof PRAYER_LANGUAGES)[number];

/** The parish pinned on this phone ("My parish"): only the summary fields the API sent. */
export type MyParish = Pick<
  ParishSummary,
  "id" | "slug" | "title" | "designationLabel" | "place" | "country" | "url"
>;

export type SettingsState = {
  appearance: Appearance;
  /** null = follow the phone's language. */
  locale: Locale | null;
  /**
   * A development override for the API (a website running on this Mac). Ignored in release
   * builds, which only ever talk to https://etviafidei.com.
   */
  apiBaseOverride: string | null;
  /** null = the language the prayer page chooses (the reader's, or the received Latin). */
  prayerLanguage: PrayerLanguage | null;
  voice: Voice;
  rate: Rate;
  church: Church;
  myParish: MyParish | null;
  setAppearance: (a: Appearance) => void;
  setLocale: (l: Locale | null) => void;
  setApiBaseOverride: (url: string | null) => void;
  setPrayerLanguage: (l: PrayerLanguage | null) => void;
  setVoice: (v: Voice) => void;
  setRate: (r: Rate) => void;
  setChurch: (c: Church) => void;
  setMyParish: (p: MyParish | null) => void;
};

export const SETTINGS_STORAGE_KEY = "viafidei-settings";
export const SETTINGS_VERSION = 2;

export const DEFAULT_SETTINGS = {
  appearance: "light" as Appearance,
  locale: null as Locale | null,
  apiBaseOverride: null as string | null,
  prayerLanguage: null as PrayerLanguage | null,
  voice: "female" as Voice,
  rate: 1 as Rate,
  church: "roman" as Church,
  myParish: null as MyParish | null,
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;

function cleanParish(v: unknown): MyParish | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  if (typeof p.id !== "string" || typeof p.slug !== "string" || !SLUG.test(p.slug)) return null;
  if (typeof p.title !== "string" || !p.title) return null;
  const str = (x: unknown) => (typeof x === "string" ? x : undefined);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    designationLabel: str(p.designationLabel),
    place: str(p.place) ?? null,
    country: str(p.country) ?? null,
    url: str(p.url) ?? `https://etviafidei.com/parishes/${p.slug}`,
  };
}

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
    prayerLanguage: (PRAYER_LANGUAGES as readonly unknown[]).includes(p.prayerLanguage)
      ? (p.prayerLanguage as PrayerLanguage)
      : null,
    voice: p.voice === "male" ? "male" : "female",
    rate: p.rate === 1.25 || p.rate === 1.5 ? p.rate : 1,
    church: (CHURCHES as readonly unknown[]).includes(p.church) ? (p.church as Church) : "roman",
    myParish: cleanParish(p.myParish),
  };
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setAppearance: (appearance) => set({ appearance }),
      setLocale: (locale) => set({ locale }),
      setApiBaseOverride: (apiBaseOverride) => set({ apiBaseOverride }),
      setPrayerLanguage: (prayerLanguage) => set({ prayerLanguage }),
      setVoice: (voice) => set({ voice }),
      setRate: (rate) => set({ rate }),
      setChurch: (church) => set({ church }),
      setMyParish: (myParish) => set({ myParish }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: SETTINGS_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        appearance: s.appearance,
        locale: s.locale,
        apiBaseOverride: s.apiBaseOverride,
        prayerLanguage: s.prayerLanguage,
        voice: s.voice,
        rate: s.rate,
        church: s.church,
        myParish: s.myParish,
      }),
      migrate: (persisted, version) => migrateSettings(persisted, version),
      merge: (persisted, current) => ({
        ...current,
        ...migrateSettings(persisted, SETTINGS_VERSION),
      }),
    },
  ),
);
