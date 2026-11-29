import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AgreementStanding, User } from "@/api/account";

/**
 * Who is signed in on this phone, for drawing the Account screens (the tokens themselves
 * are only in the Keychain / Keystore, never here). `agreementRequired` holds the account's
 * features until the current Via Fidei Agreement is accepted in the app.
 */
export type AccountState = {
  user: Pick<User, "id" | "email" | "firstName" | "lastName" | "emailVerified"> | null;
  agreementRequired: boolean;
  /** The account whose favorites and settings this phone last merged (first sync = full merge). */
  syncedUserId: string | null;
  setUser: (
    user: AccountState["user"],
    agreement?: Pick<AgreementStanding, "required"> | null,
  ) => void;
  setAgreementRequired: (required: boolean) => void;
  setSyncedUserId: (id: string | null) => void;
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
  };
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      user: null,
      agreementRequired: false,
      syncedUserId: null,
      setUser: (user, agreement) =>
        set({
          user: cleanUser(user),
          ...(agreement !== undefined ? { agreementRequired: Boolean(agreement?.required) } : {}),
        }),
      setAgreementRequired: (agreementRequired) => set({ agreementRequired }),
      setSyncedUserId: (syncedUserId) => set({ syncedUserId }),
      clear: () => set({ user: null, agreementRequired: false, syncedUserId: null }),
    }),
    {
      name: ACCOUNT_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        user: s.user,
        agreementRequired: s.agreementRequired,
        syncedUserId: s.syncedUserId,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        return {
          ...current,
          user: cleanUser(p.user),
          agreementRequired: p.agreementRequired === true,
          syncedUserId: typeof p.syncedUserId === "string" ? p.syncedUserId : null,
        };
      },
    },
  ),
);
