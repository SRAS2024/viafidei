import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

import type { ParishSummary } from "@/api/types";
import { isLocale, type Locale } from "@/i18n/locales";

/**
 * The look: Light (the website's ivory), Dark, or the device's own ("system"). A fresh 1.1
 * install follows the device (DESIGN-1.1 §3.2: a reader who keeps the device dark is never
 * met by a bright screen at first open); an upgrade from 1.0 keeps the look it had (1.0's
 * default was Light).
 */
export type Appearance = "light" | "dark" | "system";
/** 1.0's default look, kept for anyone upgrading who never chose one. */
export const V1_DEFAULT_APPEARANCE: Appearance = "light";
/** The first-open steps that ask the system for a permission (DESIGN-1.1 §3.2). */
export type OnboardingAnswer = "location" | "notifications";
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

/**
 * "Your parish, <name>, is no longer listed": the member's parish was withdrawn and nothing
 * took its place. From the account (`/me/settings` `myParishWithdrawn`, docs/api-v1.md
 * §7.3) or found by this phone (its page answered 410). `reason` is the API's code
 * (closed, not_in_communion, not_catholic, duplicate) or null.
 */
export type ParishNotice = {
  id: string;
  name: string;
  nameOriginal: string | null;
  reason: string | null;
  source: "account" | "phone";
};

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
  parishNotice: ParishNotice | null;
  /**
   * The first-open flow (DESIGN-1.1 §3.1: the location and notification steps, then the
   * welcome) is over on this device: it never shows again. Kept on this device only (never
   * synced); an upgrade from 1.0 starts with it done.
   */
  onboardingDone: boolean;
  /**
   * The first-open steps already answered here: a relaunch in the middle of the flow never
   * asks them again (Android reports a notification permission never asked as "denied", so
   * the system's answer alone cannot tell).
   */
  onboardingAnswered: OnboardingAnswer[];
  setAppearance: (a: Appearance) => void;
  setLocale: (l: Locale | null) => void;
  setApiBaseOverride: (url: string | null) => void;
  setPrayerLanguage: (l: PrayerLanguage | null) => void;
  setVoice: (v: Voice) => void;
  setRate: (r: Rate) => void;
  setChurch: (c: Church) => void;
  /** The member chose (or removed) their parish; choosing one ends a "no longer listed" notice. */
  setMyParish: (p: MyParish | null) => void;
  setParishNotice: (n: ParishNotice | null) => void;
  setOnboardingDone: (done: boolean) => void;
  markOnboardingAnswered: (step: OnboardingAnswer) => void;
};

export const SETTINGS_STORAGE_KEY = "viafidei-settings";
/** 3 (1.1): onboardingDone. Every stored version below it is a 1.0 install. */
export const SETTINGS_VERSION = 3;
/** The settings version 1.0 stored. */
const V1_SETTINGS_VERSION = 2;

/**
 * The stores 1.0 kept in AsyncStorage besides its settings (favorites, reminders, downloads,
 * the account). 1.0 wrote its settings only once one was changed, so any of these also tells
 * an upgrade from a fresh install. The Keychain is not asked: iOS keeps it after the app is
 * deleted, and a reinstall should see the first-open flow.
 */
export const V1_STORE_KEYS = [
  "viafidei-favorites",
  "viafidei-reminders",
  "viafidei-downloads",
  "viafidei-account",
] as const;

export const DEFAULT_SETTINGS = {
  appearance: "system" as Appearance,
  locale: null as Locale | null,
  apiBaseOverride: null as string | null,
  prayerLanguage: null as PrayerLanguage | null,
  voice: "female" as Voice,
  rate: 1 as Rate,
  church: "roman" as Church,
  myParish: null as MyParish | null,
  parishNotice: null as ParishNotice | null,
  onboardingDone: false,
  onboardingAnswered: [] as OnboardingAnswer[],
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

function cleanNotice(v: unknown): ParishNotice | null {
  if (!v || typeof v !== "object") return null;
  const n = v as Record<string, unknown>;
  if (typeof n.id !== "string" || !n.id || typeof n.name !== "string" || !n.name) return null;
  return {
    id: n.id.slice(0, 64),
    name: n.name.slice(0, 200),
    nameOriginal: typeof n.nameOriginal === "string" ? n.nameOriginal.slice(0, 200) : null,
    reason: typeof n.reason === "string" && n.reason ? n.reason.slice(0, 40) : null,
    source: n.source === "phone" ? "phone" : "account",
  };
}

/**
 * Pure and tested: turns whatever was stored (any version) into today's shape. A store from an
 * earlier version is a 1.0 install being upgraded: its first-open flow counts as done, so
 * Today opens as before (DESIGN-1.1 §3.1).
 */
export function migrateSettings(persisted: unknown, version: number): typeof DEFAULT_SETTINGS {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as Record<
    string,
    unknown
  >;
  // A stored look stays; none stored is 1.0's Light for an upgrade, the device's for 1.1.
  const appearance =
    p.appearance === "dark" || p.appearance === "system" || p.appearance === "light"
      ? p.appearance
      : version < SETTINGS_VERSION
        ? V1_DEFAULT_APPEARANCE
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
    parishNotice: cleanNotice(p.parishNotice),
    onboardingDone: version < SETTINGS_VERSION || p.onboardingDone === true,
    onboardingAnswered: (["location", "notifications"] as const).filter(
      (step) => Array.isArray(p.onboardingAnswered) && p.onboardingAnswered.includes(step),
    ),
  };
}

/**
 * Saved the first time the settings are read on a device that holds nothing at all: this
 * device's stores were begun by 1.1 or later. 1.1 saves some of the stores 1.0 also kept (the
 * time zone the reminders were scheduled in, downloads, the account) before any setting
 * changes, so without this mark a first open quit half way read as an upgrade from 1.0 at the
 * next launch: the flow was skipped and the look fixed to Light.
 */
export const FRESH_INSTALL_KEY = "viafidei-fresh-install";

/**
 * AsyncStorage, except that a device with no saved settings but another 1.0 store (and no
 * fresh-install mark) reads as 1.0's empty settings, so the migration above marks the upgrade.
 * A device that holds nothing is marked as a fresh install before anything else is saved (the
 * settings are read under the splash, before the reminders, downloads or account start).
 */
export const settingsStorage: StateStorage = {
  getItem: async (name) => {
    let saved: Map<string, string | null>;
    try {
      // One read: nothing saved between two reads can change the answer.
      saved = new Map(await AsyncStorage.multiGet([name, FRESH_INSTALL_KEY, ...V1_STORE_KEYS]));
    } catch {
      // Unreadable together: the settings alone, as 1.0 read them.
      return AsyncStorage.getItem(name);
    }
    const own = saved.get(name) ?? null;
    if (own !== null) return own;
    // Begun by 1.1: its own reminders or downloads are no sign of 1.0.
    if (saved.get(FRESH_INSTALL_KEY) != null) return null;
    if (V1_STORE_KEYS.some((key) => saved.get(key) != null)) {
      return JSON.stringify({ state: {}, version: V1_SETTINGS_VERSION });
    }
    try {
      await AsyncStorage.setItem(FRESH_INSTALL_KEY, "1");
    } catch {
      // Unsaved: the next launch reads the device again (the first-open flow never blocks).
    }
    return null;
  },
  setItem: (name, value) => AsyncStorage.setItem(name, value),
  removeItem: (name) => AsyncStorage.removeItem(name),
};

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
      setMyParish: (myParish) => set(myParish ? { myParish, parishNotice: null } : { myParish }),
      setParishNotice: (parishNotice) => set({ parishNotice: cleanNotice(parishNotice) }),
      setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
      markOnboardingAnswered: (step) =>
        set((st) =>
          st.onboardingAnswered.includes(step)
            ? {}
            : { onboardingAnswered: [...st.onboardingAnswered, step] },
        ),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: SETTINGS_VERSION,
      storage: createJSONStorage(() => settingsStorage),
      partialize: (s) => ({
        appearance: s.appearance,
        locale: s.locale,
        apiBaseOverride: s.apiBaseOverride,
        prayerLanguage: s.prayerLanguage,
        voice: s.voice,
        rate: s.rate,
        church: s.church,
        myParish: s.myParish,
        parishNotice: s.parishNotice,
        onboardingDone: s.onboardingDone,
        onboardingAnswered: s.onboardingAnswered,
      }),
      migrate: (persisted, version) => migrateSettings(persisted, version),
      merge: (persisted, current) => ({
        ...current,
        ...migrateSettings(persisted, SETTINGS_VERSION),
      }),
    },
  ),
);
