import { create } from "zustand";

import type { AgreementStanding, User } from "@/api/account";
import { isLocale, type Locale } from "@/i18n/locales";
import { persist } from "./phone";
import { isText } from "./stored";

/**
 * The account last signed out on this phone, and which of the favorites (by `type:slug`) and
 * what parish are its. They stay here, as signing out says, with its reminders, the bell's list,
 * the Prayed marks, and the Church, prayer language, voice and speed it had, until an account
 * signs in again: the same one finds them as they were; before a different one comes in they
 * all leave (src/account/door.ts). What its account had not heard of is on its shelf meanwhile.
 */
export type PreviousAccount = { id: string; favorites: string[]; parishId: string | null };

/**
 * What the member `id` asked of the server that may have ended their login, or their account,
 * without the answer reaching this phone. Kept until the server answers them again, so that a
 * login found ended, also at a later launch, is explained and followed through:
 * - `deletion`: to delete the account: "sent", or "done" once the server has said yes, until
 *   everything of the member has left this phone;
 * - `everywhere`: to log out of every device.
 */
export type Asked = { id: string; deletion: "sent" | "done" | null; everywhere: boolean };

/** The settings that follow the account, as the phone calls them (src/store/settings.ts). */
export const FOLLOWING = ["locale", "prayerLanguage", "appearance", "voice", "rate"] as const;
export type Following = (typeof FOLLOWING)[number];

/**
 * What the member changed here and their account has not heard of (src/sync/account.ts): which of
 * the settings, My parish, the calendar's Church, and the "no longer listed" notice (its parish's
 * id) that they dismissed. Kept across launches, and on the member's shelf when their login ends
 * (src/account/shelf.ts), so a change made without internet is sent then instead of being
 * replaced by what the account has.
 */
export type UnsentSettings = {
  settings: readonly Following[];
  parish: boolean;
  church: boolean;
  notice: string | null;
};

export const NOTHING_UNSENT: UnsentSettings = {
  settings: [],
  parish: false,
  church: false,
  notice: null,
};

/**
 * Who is signed in on this phone, for drawing the Account screens (the tokens themselves
 * are only in the Keychain / Keystore, never here). `agreementRequired` holds the account's
 * features until the current Via Fidei Agreement is accepted in the app.
 */
export type AccountState = {
  /**
   * `photoUrl`: the profile photo (an https address), null without one, absent when the
   * server does not know photos yet (no photo actions are offered then).
   */
  user: Pick<User, "id" | "email" | "firstName" | "lastName" | "emailVerified" | "photoUrl"> | null;
  agreementRequired: boolean;
  /** The account whose favorites this phone last merged (the first time, both are kept). */
  syncedUserId: string | null;
  /** The account whose settings this phone has taken: only then does it send what changes here. */
  settingsUserId: string | null;
  /**
   * The member who is coming in, while what they had changed here is on its way back from their
   * shelf (src/account/door.ts): until then the settings of their account, which has not heard
   * of it, are not taken. Not kept.
   */
  settingsAwaited: string | null;
  /**
   * The language the phone itself spoke when the account's settings were last looked at: another
   * one now, under "Same as device", is a change made here (src/sync/account.ts).
   */
  phoneLanguage: Locale | null;
  unsent: UnsentSettings;
  previous: PreviousAccount | null;
  asked: Asked | null;
  /**
   * The parts of the member's shelf that their stores hold again (src/account/shelf.ts), by id,
   * until the shelf itself is empty: an app stopped in between never gives them back twice.
   */
  returned: string[];
  /**
   * The account whose sign-up email the server did not send (docs/api-v1.md §7.6), until a
   * Resend goes out: the code page never says that an email was sent when none was, also when
   * it is opened later. Kept over logging out and in again; it goes with a deleted account.
   */
  emailUnsentFor: string | null;
  setUser: (
    user: AccountState["user"],
    agreement?: Pick<AgreementStanding, "required"> | null,
  ) => void;
  setAgreementRequired: (required: boolean) => void;
  setSyncedUserId: (id: string | null) => void;
  setSettingsUserId: (id: string | null) => void;
  /** Changes what is named; null: nothing is unsent. */
  setUnsent: (changes: Partial<UnsentSettings> | null) => void;
  setPrevious: (previous: PreviousAccount | null) => void;
  /** Changes what `id` has asked; what another member had asked is over. */
  setAsked: (id: string, changes: Partial<Omit<Asked, "id">> | null) => void;
  setEmailUnsentFor: (id: string | null) => void;
  /** Signed out: who was signed in goes; `previous` says whose the rest is. */
  clear: () => void;
};

export const ACCOUNT_STORAGE_KEY = "viafidei-account";

function cleanUser(u: unknown): AccountState["user"] {
  if (!u || typeof u !== "object") return null;
  const p = u as Record<string, unknown>;
  if (typeof p.id !== "string" || typeof p.email !== "string") return null;
  return {
    id: p.id,
    email: p.email,
    firstName: typeof p.firstName === "string" ? p.firstName : "",
    lastName: typeof p.lastName === "string" ? p.lastName : "",
    emailVerified: p.emailVerified === true,
    ...photoOf(p.photoUrl),
  };
}

/** A photo address: https, or a development server on this machine (http). */
const PHOTO_URL = /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?\/)\S+$/i;

/** The photo as kept: an https address, null for none, nothing when the server said nothing. */
function photoOf(v: unknown): { photoUrl?: string | null } {
  if (v === null) return { photoUrl: null };
  if (typeof v === "string" && v.length <= 2048 && PHOTO_URL.test(v)) return { photoUrl: v };
  return {};
}

/** A kept `previous` as it was saved, or null when it is not one. */
export function cleanPrevious(v: unknown): PreviousAccount | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  if (typeof p.id !== "string" || !p.id) return null;
  const favorites = Array.isArray(p.favorites)
    ? p.favorites.filter((k): k is string => typeof k === "string" && k.length <= 260)
    : [];
  return {
    id: p.id,
    favorites,
    parishId: typeof p.parishId === "string" && p.parishId ? p.parishId : null,
  };
}

function cleanUnsent(v: unknown): UnsentSettings {
  const u = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const changed = Array.isArray(u.settings) ? u.settings : [];
  return {
    // Before 1.4 the phone kept only that one of them had changed.
    settings: FOLLOWING.filter((name) => u.settings === true || changed.includes(name)),
    parish: u.parish === true,
    church: u.church === true,
    notice: typeof u.notice === "string" ? u.notice : null,
  };
}

function cleanAsked(v: unknown): Asked | null {
  const a = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  if (!isText(a.id) || !a.id) return null;
  const deletion = a.deletion === "sent" || a.deletion === "done" ? a.deletion : null;
  const everywhere = a.everywhere === true;
  return deletion || everywhere ? { id: a.id, deletion, everywhere } : null;
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      user: null,
      agreementRequired: false,
      syncedUserId: null,
      settingsUserId: null,
      settingsAwaited: null,
      phoneLanguage: null,
      unsent: NOTHING_UNSENT,
      previous: null,
      asked: null,
      returned: [],
      emailUnsentFor: null,
      setUser: (user, agreement) =>
        set({
          user: cleanUser(user),
          ...(agreement !== undefined ? { agreementRequired: Boolean(agreement?.required) } : {}),
        }),
      setAgreementRequired: (agreementRequired) => set({ agreementRequired }),
      setSyncedUserId: (syncedUserId) => set({ syncedUserId }),
      setSettingsUserId: (settingsUserId) => set({ settingsUserId }),
      setUnsent: (changes) =>
        set((s) => ({ unsent: changes ? { ...s.unsent, ...changes } : NOTHING_UNSENT })),
      setPrevious: (previous) => set({ previous: cleanPrevious(previous) }),
      setAsked: (id, changes) =>
        set((s) => ({
          asked: changes
            ? cleanAsked({ ...(s.asked?.id === id ? s.asked : null), id, ...changes })
            : s.asked?.id === id
              ? null
              : s.asked,
        })),
      setEmailUnsentFor: (emailUnsentFor) => set({ emailUnsentFor }),
      clear: () => set({ user: null, agreementRequired: false }),
    }),
    {
      name: ACCOUNT_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({
        user: s.user,
        agreementRequired: s.agreementRequired,
        syncedUserId: s.syncedUserId,
        settingsUserId: s.settingsUserId,
        phoneLanguage: s.phoneLanguage,
        unsent: s.unsent,
        previous: s.previous,
        asked: s.asked,
        returned: s.returned,
        emailUnsentFor: s.emailUnsentFor,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        // Before 1.4 one id stood for both.
        const { settingsUserId = p.syncedUserId } = p;
        return {
          ...current,
          user: cleanUser(p.user),
          agreementRequired: p.agreementRequired === true,
          syncedUserId: isText(p.syncedUserId) ? p.syncedUserId : null,
          settingsUserId: isText(settingsUserId) ? settingsUserId : null,
          phoneLanguage: isLocale(p.phoneLanguage) ? p.phoneLanguage : null,
          unsent: cleanUnsent(p.unsent),
          previous: cleanPrevious(p.previous),
          asked: cleanAsked(p.asked),
          returned: Array.isArray(p.returned) ? p.returned.filter(isText) : [],
          emailUnsentFor: typeof p.emailUnsentFor === "string" ? p.emailUnsentFor : null,
        };
      },
    },
  ),
);

/**
 * Whether this member (null: nobody) is still the one signed in here, for an answer that was
 * asked for in their name.
 */
export function stillSignedIn(userId: string | null): boolean {
  return userId !== null && useAccount.getState().user?.id === userId;
}
