/**
 * A member's acceptance of the current Agreement is recorded once per platform
 * (docs/legal/implementation.md §3): the records are evidence kept for 5 years after the
 * account, and "Continue" pressed twice, or sent again by an app whose answer was lost, is
 * one acceptance, not two. Twice in the same moment is for the real database
 * (tests/integration/account-gone.test.ts).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  type Where = { userId: string; platform: string; version: string; sha256: string };
  const records: Where[] = [];
  const state = { accountThere: true, storedHash: null as string | null, records };
  const prisma = {
    $transaction: (run: (tx: unknown) => unknown) => run(prisma),
    $queryRaw: async (_sql: TemplateStringsArray, id: string) =>
      state.accountThere ? [{ id }] : [],
    agreementVersion: {
      findUnique: async () => (state.storedHash ? { sha256: state.storedHash } : null),
      create: async ({ data }: { data: { sha256: string } }) => ({ sha256: data.sha256 }),
    },
    agreementAcceptance: {
      findFirst: async ({ where }: { where: Where }) =>
        records.find((r) =>
          Object.entries(where).every(([field, value]) => r[field as keyof Where] === value),
        ) ?? null,
      create: async ({ data }: { data: Where }) => {
        records.push(data);
        return { id: `a${records.length}`, acceptedAt: new Date() };
      },
    },
  };
  return { prisma, state };
});
vi.mock("@/lib/db/client", () => ({ prisma: db.prisma }));

import { AccountGoneError } from "@/lib/db/member";
import {
  acceptAgreementOnce,
  resetAgreementStoreForTests,
  type AgreementPlatform,
} from "@/lib/legal/acceptance";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

const { state } = db;

const accept = (platform: AgreementPlatform = "web", changed: object = {}) =>
  acceptAgreementOnce({
    userId: "u1",
    version: AGREEMENT_VERSION,
    sha256: englishAgreement().sha256,
    locale: "es",
    consents: { agreement: true, faith: true },
    method: platform === "web" ? "web-signin" : "app-signin",
    platform,
    ...changed,
  });

beforeEach(() => {
  state.records.length = 0;
  Object.assign(state, { accountThere: true, storedHash: null });
  resetAgreementStoreForTests();
});

describe("acceptAgreementOnce", () => {
  it("records the acceptance, and nothing more when it is sent again", async () => {
    await accept();
    await accept();
    expect(state.records).toHaveLength(1);
    expect(state.records[0]).toMatchObject({
      userId: "u1",
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      platform: "web",
      method: "web-signin",
      locale: "es",
      consents: { agreement: true, faith: true },
    });
  });

  // Found in review: iOS, iOS, Android, iOS used to make three records, because only the
  // newest one was looked at.
  it("keeps one record for each platform, whichever was used last", async () => {
    for (const platform of ["ios", "ios", "android", "ios", "web", "android"] as const) {
      await accept(platform);
    }
    expect(state.records.map((r) => r.platform)).toEqual(["ios", "android", "web"]);
  });

  it("records it beside an earlier version's, and beside another member's", async () => {
    state.records.push(
      { userId: "u1", platform: "web", version: "2026-12-04", sha256: "0".repeat(64) },
      {
        userId: "u2",
        platform: "web",
        version: AGREEMENT_VERSION,
        sha256: englishAgreement().sha256,
      },
    );
    await accept();
    expect(state.records).toHaveLength(3);
  });

  it("refuses an old text or an empty box, whatever is on record", async () => {
    await accept();
    await expect(accept("web", { sha256: "0".repeat(64) })).rejects.toMatchObject({
      reason: "agreement_outdated",
    });
    await expect(
      accept("web", { consents: { agreement: true, faith: false } }),
    ).rejects.toMatchObject({ reason: "consent_missing" });
    expect(state.records).toHaveLength(1);
  });

  it("records nothing while the stored text is not the one shown", async () => {
    state.storedHash = "0".repeat(64);
    await expect(accept()).rejects.toMatchObject({ reason: "text_unavailable" });
    expect(state.records).toHaveLength(0);
  });

  it("records nothing for an account that has just been deleted", async () => {
    state.accountThere = false;
    await expect(accept()).rejects.toBeInstanceOf(AccountGoneError);
    expect(state.records).toHaveLength(0);
  });
});
