import { create } from "zustand";

import type { AgreementStanding } from "@/api/account";
import { persist } from "./phone";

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

/** An account and a version: the last it was told about here, or the last it agreed to. */
export type TermsTold = { userId: string; version: string };

/**
 * What the update notice needs to know (1.4, design D8; src/account/TermsNotice.tsx): a later
 * version that nobody has to agree to again is told once per version, per account, on this
 * device. Which accounts were told is kept on the device, beside the account's other traces
 * (src/store/account.ts `previous`); it leaves with a deleted account.
 *
 * So is the version that each account last agreed to (`agreed`): once a new one asks everybody
 * again, that one no longer counts (`standing.accepted` is null), and the page that asks has
 * everything to tell that changed since then (src/account/termsChanges.ts). A server from before
 * 1.4 does not name it any more from that day on; this device has kept what it heard until then.
 */
type TermsState = {
  standing: TermsStanding | null;
  told: TermsTold[];
  agreed: TermsTold[];
  /** The server's answer about this member (/me, a sign-in, an acceptance). */
  learn: (userId: string, agreement: Partial<AgreementStanding> | null | undefined) => void;
  tell: (userId: string, version: string) => void;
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

/**
 * The last version that this member agreed to, as far as it is known here; null: it is not, or
 * they never did. Versions are days (2026-12-06), so the later of two is the greater.
 */
export function lastAgreedTo(
  userId: string | null,
  { standing, agreed }: Pick<TermsState, "standing" | "agreed">,
): string | null {
  const said = standing?.userId === userId ? standing?.accepted : null;
  return said ?? agreed.find((a) => a.userId === userId)?.version ?? null;
}

const withVersion = (list: TermsTold[], userId: string, version: string): TermsTold[] => [
  { userId, version },
  ...list.filter((t) => t.userId !== userId),
];

/** A kept list as it was saved, anything else left out. */
function cleanTold(v: unknown): TermsTold[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (t): t is TermsTold =>
        typeof (t as TermsTold | null)?.userId === "string" &&
        typeof (t as TermsTold).version === "string",
    )
    .map(({ userId, version }) => ({ userId, version }));
}

export const useTerms = create<TermsState>()(
  persist(
    (set) => ({
      standing: null,
      told: [],
      agreed: [],
      learn: (userId, agreement) => {
        const version = agreement?.version;
        // A server from before the Agreement, or an answer without one: nothing is known.
        if (typeof version !== "string" || !version) return set({ standing: null });
        const accepted = agreement?.accepted?.version ?? null;
        const last = accepted ?? agreement?.lastAccepted?.version ?? null;
        const standing = { userId, version, accepted, required: agreement?.required === true };
        set(({ agreed }) => {
          const known = agreed.some((a) => a.userId === userId && a.version === last);
          return {
            standing,
            ...(last && !known ? { agreed: withVersion(agreed, userId, last) } : null),
          };
        });
      },
      tell: (userId, version) => set((s) => ({ told: withVersion(s.told, userId, version) })),
    }),
    {
      name: "viafidei-terms",
      version: 1,
      partialize: (s) => ({ told: s.told, agreed: s.agreed }),
      same: { told: (t) => t.userId, agreed: (t) => t.userId },
      merge: (persisted, current) => {
        const { told, agreed } = (persisted ?? {}) as Record<string, unknown>;
        return { ...current, told: cleanTold(told), agreed: cleanTold(agreed) };
      },
    },
  ),
);
