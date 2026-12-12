import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AgreementStanding, User } from "@/api/account";

/**
 * The account last signed out on this phone, and what of it the phone still keeps: its
 * favorites (by `type:slug`) and its parish. They stay here, as signing out says, until an
 * account signs in again: the same one merges them as before; a different one never
 * receives them, and they leave the phone (they stay in their own account).
 */
export type PreviousAccount = { id: string; favorites: string[]; parishId: string | null };

/**
 * What the member changed here and their account has not heard of (src/sync/account.ts): one of
 * the settings, My parish, the calendar's Church, and the "no longer listed" notice (its parish's
 * id) that they dismissed. Kept across launches, so a change made without internet is sent at the
 * next one instead of being replaced by what the account still has.
 */
export type UnsentSettings = {
  settings: boolean;
  parish: boolean;
  church: boolean;
  notice: string | null;
};

const NOTHING_UNSENT: UnsentSettings = {
  settings: false,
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
  /** The account whose favorites and settings this phone last merged (first sync = full merge). */
  syncedUserId: string | null;
  unsent: UnsentSettings;
  previous: PreviousAccount | null;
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
  /** Changes what is named; null: nothing is unsent. */
  setUnsent: (changes: Partial<UnsentSettings> | null) => void;
  setPrevious: (previous: PreviousAccount | null) => void;
  setEmailUnsentFor: (id: string | null) => void;
  /** Signed out: who was signed in goes; `previous` is kept (it is set after this). */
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
    favorites: favorites.slice(0, 1000),
    parishId: typeof p.parishId === "string" && p.parishId ? p.parishId : null,
  };
}

function cleanUnsent(v: unknown): UnsentSettings {
  const u = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    settings: u.settings === true,
    parish: u.parish === true,
    church: u.church === true,
    notice: typeof u.notice === "string" ? u.notice : null,
  };
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      user: null,
      agreementRequired: false,
      syncedUserId: null,
      unsent: NOTHING_UNSENT,
      previous: null,
      emailUnsentFor: null,
      setUser: (user, agreement) =>
        set({
          user: cleanUser(user),
          ...(agreement !== undefined ? { agreementRequired: Boolean(agreement?.required) } : {}),
        }),
      setAgreementRequired: (agreementRequired) => set({ agreementRequired }),
      setSyncedUserId: (syncedUserId) => set({ syncedUserId }),
      setUnsent: (changes) =>
        set((s) => ({ unsent: changes ? { ...s.unsent, ...changes } : NOTHING_UNSENT })),
      setPrevious: (previous) => set({ previous: cleanPrevious(previous) }),
      setEmailUnsentFor: (emailUnsentFor) => set({ emailUnsentFor }),
      clear: () =>
        set({ user: null, agreementRequired: false, syncedUserId: null, unsent: NOTHING_UNSENT }),
    }),
    {
      name: ACCOUNT_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        user: s.user,
        agreementRequired: s.agreementRequired,
        syncedUserId: s.syncedUserId,
        unsent: s.unsent,
        previous: s.previous,
        emailUnsentFor: s.emailUnsentFor,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        return {
          ...current,
          user: cleanUser(p.user),
          agreementRequired: p.agreementRequired === true,
          syncedUserId: typeof p.syncedUserId === "string" ? p.syncedUserId : null,
          unsent: cleanUnsent(p.unsent),
          previous: cleanPrevious(p.previous),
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
