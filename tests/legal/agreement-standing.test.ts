/**
 * Whether an earlier acceptance still counts (docs/legal/implementation.md §6): a
 * non-material version asks no one again; a material one asks everyone, and from then on
 * only an acceptance of it, or of a later non-material version, counts. Each case sets the
 * code's own view of the versions and gives the database's rows, and checks every platform.
 */
import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const code = vi.hoisted(() => ({
  version: "2027-03-01",
  material: false,
  earlier: [] as { version: string; material: boolean }[],
}));

vi.mock("@/lib/db/client", () => ({ prisma: {} }));
vi.mock("@/lib/legal/agreement", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/agreement")>();
  return {
    ...actual,
    get AGREEMENT_VERSION() {
      return code.version;
    },
    get AGREEMENT_MATERIAL() {
      return code.material;
    },
    get AGREEMENT_EARLIER_VERSIONS() {
      return code.earlier;
    },
    englishAgreement: () => ({
      ...actual.englishAgreement(),
      version: code.version,
      sha256: sha(code.version),
    }),
  };
});

import {
  agreementStatusFor,
  versionsStillAccepted,
  type AgreementPlatform,
} from "@/lib/legal/acceptance";

/** The English text's hash of each version, as the stored row and an acceptance name it. */
function sha(version: string): string {
  return createHash("sha256").update(`Via Fidei Agreement ${version}`).digest("hex");
}

interface VersionRow {
  version: string;
  material: boolean;
  sha256?: string;
  locale?: string;
}

interface Acceptance {
  userId?: string;
  version: string;
  sha256?: string;
  platform: AgreementPlatform;
  acceptedAt?: Date;
  accountDeletedAt?: Date | null;
}

type Where = Record<string, unknown> & { OR?: { version: string; sha256: string }[] };

/** Applies the query's own filter, as the database would. */
function matches(row: Required<Acceptance>, where: Where): boolean {
  return Object.entries(where).every(([key, wanted]) => {
    if (key === "OR") {
      return (wanted as { version: string; sha256: string }[]).some(
        (p) => p.version === row.version && p.sha256 === row.sha256,
      );
    }
    return (row as unknown as Record<string, unknown>)[key] === wanted;
  });
}

function fakeDb(versions: VersionRow[], acceptances: Acceptance[], opts: { loose?: boolean } = {}) {
  const stored = versions.map((v) => ({
    locale: "en",
    sha256: sha(v.version),
    ...v,
  }));
  const rows: Required<Acceptance>[] = acceptances.map((a, i) => ({
    userId: "u1",
    sha256: sha(a.version),
    acceptedAt: new Date(Date.UTC(2027, 0, 1 + i)),
    accountDeletedAt: null,
    ...a,
  }));
  const optOuts = { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() };
  const db = {
    agreementVersion: {
      findMany: vi.fn(async (args: { where: { locale: string } }) =>
        stored
          .filter((v) => v.locale === args.where.locale)
          .map(({ version, sha256, material }) => ({ version, sha256, material })),
      ),
    },
    agreementAcceptance: {
      findMany: vi.fn(async (args: { where: Where; take: number }) =>
        rows
          .filter((r) => (opts.loose ? r.userId === args.where.userId : matches(r, args.where)))
          .sort((a, b) => b.acceptedAt.getTime() - a.acceptedAt.getTime())
          .slice(0, args.take)
          .map(({ version, sha256, platform, acceptedAt }) => ({
            version,
            sha256,
            platform,
            acceptedAt,
          })),
      ),
    },
    legalOptOut: optOuts,
  };
  return { db: db as never, optOuts, raw: db };
}

const PLATFORMS: AgreementPlatform[] = ["web", "ios", "android"];

async function requiredOn(db: never): Promise<Record<AgreementPlatform, boolean>> {
  const out = {} as Record<AgreementPlatform, boolean>;
  for (const p of PLATFORMS) out[p] = (await agreementStatusFor("u1", p, db)).required;
  return out;
}

const NOBODY_ASKED = { web: false, ios: false, android: false };
const EVERYONE_ASKED = { web: true, ios: true, android: true };

beforeEach(() => {
  code.version = "2027-03-01";
  code.material = false;
  code.earlier = [
    { version: "2027-02-01", material: false },
    { version: "2027-01-01", material: true },
  ];
});

describe("an acceptance of the current version", () => {
  it("counts on every platform it was made on", async () => {
    const { db } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      PLATFORMS.map((platform) => ({ version: "2027-03-01", platform })),
    );
    expect(await requiredOn(db)).toEqual(NOBODY_ASKED);
    const web = await agreementStatusFor("u1", "web", db);
    expect(web).toMatchObject({
      version: "2027-03-01",
      sha256: sha("2027-03-01"),
      accepted: { version: "2027-03-01", platform: "android" },
    });
  });

  it("counts when the version is material too", async () => {
    code.material = true;
    const { db } = fakeDb(
      [],
      PLATFORMS.map((platform) => ({ version: "2027-03-01", platform })),
    );
    expect(await requiredOn(db)).toEqual(NOBODY_ASKED);
  });
});

describe("an acceptance of an earlier version", () => {
  it("still counts when every version since is non-material", async () => {
    const { db } = fakeDb(
      [
        { version: "2027-01-01", material: true },
        { version: "2027-02-01", material: false },
        { version: "2027-03-01", material: false },
      ],
      PLATFORMS.map((platform) => ({ version: "2027-01-01", platform })),
    );
    expect(await requiredOn(db)).toEqual(NOBODY_ASKED);
    const status = await agreementStatusFor("u1", "ios", db);
    // A new acceptance still names the current version; `accepted` says which one holds.
    expect(status).toMatchObject({
      version: "2027-03-01",
      sha256: sha("2027-03-01"),
      accepted: { version: "2027-01-01" },
      acceptedOnPlatform: true,
    });
    expect(await versionsStillAccepted(db)).toEqual([
      { version: "2027-03-01", sha256: sha("2027-03-01") },
      { version: "2027-02-01", sha256: sha("2027-02-01") },
      { version: "2027-01-01", sha256: sha("2027-01-01") },
    ]);
  });

  it("no longer counts once a material version has come since", async () => {
    code.earlier = [
      { version: "2027-02-01", material: true },
      { version: "2027-01-01", material: true },
    ];
    const versions = [
      { version: "2027-01-01", material: true },
      { version: "2027-02-01", material: true },
    ];
    const before = fakeDb(
      versions,
      PLATFORMS.map((platform) => ({ version: "2027-01-01", platform })),
    );
    expect(await requiredOn(before.db)).toEqual(EVERYONE_ASKED);
    expect((await agreementStatusFor("u1", "web", before.db)).accepted).toBeNull();
    // Accepting the material version (or anything after it) counts again.
    const after = fakeDb(
      versions,
      PLATFORMS.map((platform) => ({ version: "2027-02-01", platform })),
    );
    expect(await requiredOn(after.db)).toEqual(NOBODY_ASKED);
  });

  it("no longer counts when the current version is material", async () => {
    code.material = true;
    const { db, raw } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      PLATFORMS.map((platform) => ({ version: "2027-02-01", platform })),
    );
    expect(await requiredOn(db)).toEqual(EVERYONE_ASKED);
    expect(await versionsStillAccepted(db)).toEqual([
      { version: "2027-03-01", sha256: sha("2027-03-01") },
    ]);
    expect(raw.agreementVersion.findMany).not.toHaveBeenCalled();
  });

  it("no longer counts when the current version's stored row says material", async () => {
    const { db } = fakeDb(
      [
        { version: "2027-02-01", material: false },
        { version: "2027-03-01", material: true },
      ],
      PLATFORMS.map((platform) => ({ version: "2027-02-01", platform })),
    );
    expect(await requiredOn(db)).toEqual(EVERYONE_ASKED);
  });

  it("is held back by a version either the code or its row calls material", async () => {
    // The code says material, the row says not: material.
    code.earlier = [
      { version: "2027-02-01", material: true },
      { version: "2027-01-01", material: true },
    ];
    const byCode = fakeDb(
      [
        { version: "2027-01-01", material: true },
        { version: "2027-02-01", material: false },
      ],
      [{ version: "2027-01-01", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", byCode.db)).required).toBe(true);
    // A row the code does not list, stored as material: material.
    code.earlier = [{ version: "2027-01-01", material: true }];
    const byRow = fakeDb(
      [
        { version: "2027-01-01", material: true },
        { version: "2027-02-01", material: true },
      ],
      [{ version: "2027-01-01", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", byRow.db)).required).toBe(true);
  });

  it("is held back by a material version that was never stored", async () => {
    code.earlier = [
      { version: "2027-02-01", material: true },
      { version: "2027-01-01", material: true },
    ];
    const { db } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      [{ version: "2027-01-01", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", db)).required).toBe(true);
    expect(await versionsStillAccepted(db)).toEqual([
      { version: "2027-03-01", sha256: sha("2027-03-01") },
    ]);
  });

  it("passes a non-material version that was never stored (no one could accept it)", async () => {
    const { db } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      [{ version: "2027-01-01", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", db)).required).toBe(false);
  });

  it("counts only with the exact English text that version had", async () => {
    const versions = [{ version: "2027-01-01", material: true }];
    const other = fakeDb(versions, [
      { version: "2027-01-01", sha256: "0".repeat(64), platform: "web" },
    ]);
    expect((await agreementStatusFor("u1", "web", other.db)).required).toBe(true);
    // Even if a query returned it, a row never counts for a text it does not name.
    const loose = fakeDb(
      versions,
      [
        { version: "2027-01-01", sha256: "0".repeat(64), platform: "web" },
        { version: "2026-06-01", platform: "web" },
      ],
      { loose: true },
    );
    expect((await agreementStatusFor("u1", "web", loose.db)).required).toBe(true);
  });

  it("never counts for a version after the current one (a deploy rolled back)", async () => {
    code.version = "2027-02-01";
    code.earlier = [{ version: "2027-01-01", material: true }];
    const { db } = fakeDb(
      [
        { version: "2027-01-01", material: true },
        { version: "2027-03-01", material: false },
      ],
      [{ version: "2027-03-01", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", db)).required).toBe(true);
    expect((await versionsStillAccepted(db)).map((v) => v.version)).toEqual([
      "2027-02-01",
      "2027-01-01",
    ]);
  });

  it("ignores a stored row that is not a version day", async () => {
    code.earlier = [];
    const { db } = fakeDb(
      [{ version: "2026-6-1", material: false }],
      [{ version: "2026-6-1", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", db)).required).toBe(true);
  });
});

describe("each platform", () => {
  it("the website takes an acceptance from any platform; an app wants one of its own", async () => {
    const { db } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      [{ version: "2027-01-01", platform: "web" }],
    );
    expect(await requiredOn(db)).toEqual({ web: false, ios: true, android: true });
    const fromIos = fakeDb(
      [
        { version: "2027-01-01", material: true },
        { version: "2027-02-01", material: false },
      ],
      [{ version: "2027-02-01", platform: "ios" }],
    );
    expect(await requiredOn(fromIos.db)).toEqual({ web: false, ios: false, android: true });
    const ios = await agreementStatusFor("u1", "android", fromIos.db);
    expect(ios).toMatchObject({ accepted: { platform: "ios" }, acceptedOnPlatform: false });
  });

  it("reports the newest acceptance that still holds", async () => {
    const { db } = fakeDb(
      [
        { version: "2027-01-01", material: true },
        { version: "2027-02-01", material: false },
      ],
      [
        { version: "2027-01-01", platform: "ios", acceptedAt: new Date("2027-01-05") },
        { version: "2027-03-01", platform: "web", acceptedAt: new Date("2027-03-02") },
        { version: "2027-02-01", platform: "android", acceptedAt: new Date("2027-02-10") },
      ],
    );
    const status = await agreementStatusFor("u1", "ios", db);
    expect(status).toMatchObject({
      required: false,
      acceptedOnPlatform: true,
      accepted: { version: "2027-03-01", platform: "web", at: "2027-03-02T00:00:00.000Z" },
    });
  });
});

describe("no acceptance, and the cases around one", () => {
  it("someone who never accepted is asked everywhere", async () => {
    const { db } = fakeDb([{ version: "2027-01-01", material: true }], []);
    expect(await requiredOn(db)).toEqual(EVERYONE_ASKED);
    expect((await agreementStatusFor("u1", "web", db)).accepted).toBeNull();
  });

  it("another member's acceptance never counts", async () => {
    const { db } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      PLATFORMS.map((platform) => ({ userId: "u2", version: "2027-03-01", platform })),
    );
    expect(await requiredOn(db)).toEqual(EVERYONE_ASKED);
  });

  it("an arbitration opt-out changes nothing: the rest of the Agreement still binds", async () => {
    const { db, optOuts } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      [{ version: "2027-01-01", platform: "web" }],
    );
    expect((await agreementStatusFor("u1", "web", db)).required).toBe(false);
    expect(optOuts.findFirst).not.toHaveBeenCalled();
    expect(optOuts.findMany).not.toHaveBeenCalled();
    expect(optOuts.count).not.toHaveBeenCalled();
  });

  it("an account restored after a deletion keeps its acceptance", async () => {
    // Its records were marked when it was deleted (the 5-year clock); the account is back.
    const { db } = fakeDb(
      [{ version: "2027-01-01", material: true }],
      [{ version: "2027-01-01", platform: "web", accountDeletedAt: new Date("2027-02-15") }],
    );
    expect((await agreementStatusFor("u1", "web", db)).required).toBe(false);
  });
});
