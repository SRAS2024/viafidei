import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AgreementStanding } from "@/api/account";

/**
 * A member and the Terms & Conditions, as the server last said: the version in force now, the
 * newest one they agreed to that still counts (null: none does, so they must agree), and whether
 * they must agree in this app. In memory only: each launch and each sign-in asks.
 */
export type TermsStanding = {
  userId: string;
  version: string;
  accepted: string | null;
  required: boolean;
};

/** An account and the last version it was told about on this device. */
export type TermsTold = { userId: string; version: string };

/** As many accounts as one device is likely to see; the one told longest ago goes first. */
const KEPT_ACCOUNTS = 10;

/**
 * What the update notice needs to know (1.4, design D8; src/account/TermsNotice.tsx): a later
 * version that nobody has to agree to again is told once per version, per account, on this
 * device. Which accounts were told is kept on the device, beside the account's other traces
 * (src/store/account.ts `previous`); it leaves with a deleted account.
 */
type TermsState = {
  standing: TermsStanding | null;
  told: TermsTold[];
  /** The server's answer about this member (/me, a sign-in, an acceptance). */
  learn: (userId: string, agreement: Partial<AgreementStanding> | null | undefined) => void;
  tell: (userId: string, version: string) => void;
  forget: (userId: string) => void;
};

/**
 * Pure and tested: the version to tell this member about, or null. Only to somebody who agreed
 * to an earlier one and need not agree again: the others see the page that asks them
 * (app/account/agreement).
 */
export function termsDue(
  userId: string | null,
  standing: TermsStanding | null,
  told: TermsTold[],
): string | null {
  if (!userId || standing?.userId !== userId) return null;
  const { version, accepted, required } = standing;
  if (required || !accepted || accepted === version) return null;
  return told.some((t) => t.userId === userId && t.version === version) ? null : version;
}

/** The kept list as it was saved, anything else left out. */
function cleanTold(v: unknown): TermsTold[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (t): t is TermsTold =>
        typeof (t as TermsTold | null)?.userId === "string" &&
        typeof (t as TermsTold).version === "string",
    )
    .map(({ userId, version }) => ({ userId, version }))
    .slice(0, KEPT_ACCOUNTS);
}

export const useTerms = create<TermsState>()(
  persist(
    (set) => ({
      standing: null,
      told: [],
      learn: (userId, agreement) => {
        const version = agreement?.version;
        // A server from before the Agreement, or an answer without one: nothing is known.
        if (typeof version !== "string" || !version) return set({ standing: null });
        const accepted = agreement?.accepted?.version ?? null;
        set({ standing: { userId, version, accepted, required: agreement?.required === true } });
      },
      tell: (userId, version) =>
        set((s) => ({
          told: [{ userId, version }, ...s.told.filter((t) => t.userId !== userId)].slice(
            0,
            KEPT_ACCOUNTS,
          ),
        })),
      forget: (userId) => set((s) => ({ told: s.told.filter((t) => t.userId !== userId) })),
    }),
    {
      name: "viafidei-terms",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ told: s.told }),
      merge: (persisted, current) => ({
        ...current,
        told: cleanTold((persisted as { told?: unknown } | undefined)?.told),
      }),
    },
  ),
);
