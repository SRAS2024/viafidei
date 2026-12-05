"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import type { PrayerVariant } from "@/lib/content-shared/prayer-language";

/**
 * The one Latin / Greek language control, shared by every place a prayer's
 * text is shown: the prayer page, a guide's, novena's or devotion's prayer
 * dropdowns, and a prayer opened inline from a step or a day.
 *
 * The vernacular is the implicit default and never gets a chip; each other
 * language the prayer carries does. Selecting a chip shows that language and
 * selecting it again returns to the vernacular. The choice is stored in
 * `sessionStorage` and broadcast to every other control on the page, so picking
 * Latin once opens each prayer that has Latin in Latin — on this page and on
 * the next — while a prayer without it stays in the vernacular. A prayer with
 * only one language shows no chips at all, never a chip that toggles nothing.
 */

const STORAGE_KEY = "vf_prayer_lang";
/** Sentinel stored when the reader explicitly toggles back to the vernacular. */
const VERNACULAR = "vernacular";
/** Same-document broadcast: `storage` events only reach OTHER documents. */
const CHANGE_EVENT = "vf:prayer-lang";

/**
 * This tab's choice when sessionStorage cannot keep it (it throws in some private
 * modes, or refuses a write when full): held for the life of the page, so a chip still
 * works.
 */
let unstoredChoice: string | null | undefined;
/**
 * True once sessionStorage refused to keep a choice. Reading may still work then, and
 * would give back the choice before the refused one, so a chip press changed nothing.
 */
let storageRefused = false;

/**
 * This tab's own choice: a language code, `null` for the vernacular chosen again, or
 * `undefined` when nothing has been chosen in this tab.
 */
function tabChoice(): string | null | undefined {
  if (storageRefused) return unstoredChoice;
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    if (stored === null) return undefined;
    return stored === VERNACULAR ? null : stored;
  } catch {
    return unstoredChoice;
  }
}

/** Every control on the page hears a choice made by any of them, or by another tab. */
function subscribeToChoice(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The reader's chosen prayer language for this session: a language code, or
 * `null` for the vernacular. This tab's own choice first; else the one a member saved
 * on their profile, which the server knows, so it renders the page in it from the
 * start. A prayer opened by a link inside the site shows the tab's choice in its very
 * first paint: it no longer painted the vernacular and then swapped the text (and the
 * page's length) under the reader a moment later. Only a full load in a tab whose
 * choice the server cannot know still adopts it once the page has woken.
 */
export function usePrayerLanguage(): {
  language: string | null;
  /** Select `code`, or return to the vernacular when `code` is already active. */
  toggle: (code: string, active: string | null) => void;
} {
  const { saved, member } = useContext(PrayerLanguageContext);
  const language = useSyncExternalStore(
    subscribeToChoice,
    () => {
      const chosen = tabChoice();
      return chosen === undefined ? (saved ?? null) : chosen;
    },
    () => saved ?? null,
  );

  const toggle = useCallback(
    (code: string, active: string | null) => {
      const next = code === active ? null : code;
      unstoredChoice = next;
      try {
        window.sessionStorage.setItem(STORAGE_KEY, next ?? VERNACULAR);
      } catch {
        // Selection still works for this view without storage (unstoredChoice).
        storageRefused = true;
      }
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
      // A member's choice is kept on their profile, so every browser and app opens in it.
      if (member) {
        void fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prayerLanguage: next ?? VERNACULAR }),
        }).catch(() => undefined);
      }
    },
    [member],
  );

  return { language, toggle };
}

/**
 * What the chips need from the reader's site language, set once by the root layout: the
 * language itself (a reader of the Latin site reads a prayer's Latin first, see
 * `resolvePrayerLanguage`), each prayer language's name in it ("Latín", "라틴어"), and the
 * names of the chip groups. Without a provider (tests, a stray render) it is English.
 */
export interface PrayerLanguageSetup {
  readerLanguage: string;
  /** A prayer language's name in the reader's language, by code ("la" → "Latin"). */
  names: Readonly<Record<string, string>>;
  /** The name of a chip group ("Prayer language"). */
  groupLabel: string;
  /** The name of the chips over a prayer opened in place: "{title} language". */
  groupFor: string;
  /** A signed-in member's saved prayer language (null: the vernacular, or none saved). */
  saved?: string | null;
  /** True for a signed-in member, whose choice is saved to their profile. */
  member?: boolean;
}

const PrayerLanguageContext = createContext<PrayerLanguageSetup>({
  readerLanguage: "en",
  names: {},
  groupLabel: "Prayer language",
  groupFor: "{title} language",
});

export function PrayerLanguageProvider({
  setup,
  children,
}: {
  setup: PrayerLanguageSetup;
  children: ReactNode;
}) {
  return <PrayerLanguageContext.Provider value={setup}>{children}</PrayerLanguageContext.Provider>;
}

/** The reader's prayer-language setup (see `PrayerLanguageSetup`). */
export function usePrayerLanguageSetup(): PrayerLanguageSetup {
  return useContext(PrayerLanguageContext);
}

export interface LanguageOption {
  code: string;
  label: string;
}

/**
 * The chip row: one real, `aria-pressed` button per selectable language. They are
 * the site's small outlined buttons, and the pressed look comes with `aria-pressed`.
 * Each chip is named in the reader's language ("Latín" on the Spanish site), and the
 * group is named "Prayer language" in it unless the caller names it.
 */
export function PrayerLanguageChips({
  options,
  active,
  onSelect,
  label,
  className = "",
}: {
  /** The selectable (non-vernacular) languages. Renders nothing when empty. */
  options: ReadonlyArray<LanguageOption>;
  /** The language currently shown, or `null` for the vernacular. */
  active: string | null;
  onSelect: (code: string) => void;
  /** Accessible name of the group. */
  label?: string;
  className?: string;
}) {
  const { names, groupLabel, readerLanguage } = usePrayerLanguageSetup();
  if (options.length === 0) return null;
  return (
    // Named in the reader's language, wherever the chips sit: over English text too.
    <div
      role="group"
      aria-label={label ?? groupLabel}
      lang={readerLanguage}
      className={`vf-language-chips ${className}`.trim()}
    >
      {options.map((option) => (
        <button
          key={option.code}
          type="button"
          aria-pressed={option.code === active}
          onClick={() => onSelect(option.code)}
          className="vf-btn vf-btn-sm vf-btn-ghost"
        >
          {names[option.code] ?? option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The line under a prayer shown in a machine translation (`unofficial`): the
 * June 2026 Greek of the Creed or the Memorare is not a received liturgical
 * text, and the page must not present it as one. Renders nothing otherwise.
 */
export function UnofficialTranslationNote({
  variant,
  className = "",
}: {
  variant: PrayerVariant | undefined;
  className?: string;
}) {
  if (!variant?.unofficial) return null;
  return (
    <p lang="en" className={`vf-fineprint vf-prayer-source ${className}`.trim()}>
      Unofficial translation, not a liturgical text.
    </p>
  );
}
