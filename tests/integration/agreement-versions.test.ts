// Integration: the Agreement's published versions against a real Postgres. When a new
// version goes out, its text is stored in every language beside the versions before it,
// which stay exactly as they were: the database refuses to change or remove one. The new
// version is material, so an acceptance of an earlier one asks the member again.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database.

import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import {
  agreementStatusFor,
  ensureAgreementVersionStored,
  recordAgreementAcceptance,
  resetAgreementStoreForTests,
} from "@/lib/legal/acceptance";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_MATERIAL,
  AGREEMENT_TEXT_LOCALES,
  AGREEMENT_VERSION,
  agreementChangeSummary,
  agreementTextFor,
  englishAgreement,
  sha256Hex,
} from "@/lib/legal/agreement";

/** A version long before the real ones. Its rows cannot be removed, so each run keeps them. */
const EARLIER = "2001-02-03";
const earlierBody = (locale: string) => `# Via Fidei Agreement\n\nAs it was, in ${locale}.\n`;
const select = {
  version: true,
  locale: true,
  title: true,
  body: true,
  sha256: true,
  englishSha256: true,
  material: true,
  changeSummary: true,
  effectiveAt: true,
} as const;

const earlierRows = () =>
  prisma.agreementVersion.findMany({
    where: { version: EARLIER },
    orderBy: { locale: "asc" },
  });

async function publishEarlier() {
  if ((await earlierRows()).length) return;
  for (const locale of ["en", "es"]) {
    await prisma.agreementVersion.create({
      data: {
        version: EARLIER,
        locale,
        title: "Via Fidei Agreement",
        body: earlierBody(locale),
        sha256: sha256Hex(earlierBody(locale)),
        englishSha256: sha256Hex(earlierBody("en")),
        effectiveAt: new Date(`${EARLIER}T00:00:00.000Z`),
        material: false,
      },
    });
  }
}

describe("the Agreement's published versions", () => {
  it("stores the new version in every language beside an earlier one, which stays as it was", async () => {
    await publishEarlier();
    const before = await earlierRows();
    expect(before.map((row) => row.locale)).toEqual(["en", "es"]);

    resetAgreementStoreForTests();
    expect(await ensureAgreementVersionStored()).toBe(true);
    const stored = await prisma.agreementVersion.findMany({
      where: { version: AGREEMENT_VERSION },
      select,
    });
    expect(stored.map((row) => row.locale).sort()).toEqual([...AGREEMENT_TEXT_LOCALES].sort());
    for (const row of stored) {
      const text = agreementTextFor(row.locale)!;
      expect(row, row.locale).toEqual({
        version: AGREEMENT_VERSION,
        locale: row.locale,
        title: text.title,
        body: text.body,
        sha256: text.sha256,
        englishSha256: englishAgreement().sha256,
        material: AGREEMENT_MATERIAL,
        changeSummary: agreementChangeSummary(row.locale),
        effectiveAt: new Date(`${AGREEMENT_EFFECTIVE_DATE}T00:00:00.000Z`),
      });
      expect(sha256Hex(row.body), row.locale).toBe(row.sha256);
    }
    expect(await earlierRows()).toEqual(before);
  });

  it("refuses to change or remove a published version, whoever asks", async () => {
    await publishEarlier();
    const [english] = await earlierRows();
    const refused = /AgreementVersion rows cannot be changed or deleted/;
    const where = { id: english!.id };
    await expect(
      prisma.agreementVersion.update({ where, data: { body: "Other words\n" } }),
    ).rejects.toThrow(refused);
    await expect(
      prisma.agreementVersion.update({ where, data: { material: true } }),
    ).rejects.toThrow(refused);
    await expect(prisma.agreementVersion.delete({ where })).rejects.toThrow(refused);
    expect((await prisma.agreementVersion.findUnique({ where }))!.body).toBe(earlierBody("en"));
  });

  it("asks a member who accepted an earlier version again, once on each platform", async () => {
    await publishEarlier();
    const userId = `int-versions-${randomBytes(4).toString("hex")}`;
    await prisma.agreementAcceptance.create({
      data: {
        userId,
        version: EARLIER,
        sha256: sha256Hex(earlierBody("en")),
        shownLocale: "es",
        shownSha256: sha256Hex(earlierBody("es")),
        locale: "es",
        consents: { agreement: true, faith: true },
        method: "web-signup",
        platform: "web",
      },
    });
    for (const platform of ["web", "ios", "android"] as const) {
      expect(await agreementStatusFor(userId, platform), platform).toMatchObject({
        version: AGREEMENT_VERSION,
        required: true,
        accepted: null,
      });
    }
    resetAgreementStoreForTests();
    expect(await ensureAgreementVersionStored()).toBe(true);
    await recordAgreementAcceptance({
      userId,
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      locale: "es",
      consents: { agreement: true, faith: true },
      method: "web-signin",
      platform: "web",
    });
    expect((await agreementStatusFor(userId, "web")).required).toBe(false);
    expect((await agreementStatusFor(userId, "ios")).required).toBe(true);
    // Both records stay: which words the member accepted, and when, in the language shown.
    const records = await prisma.agreementAcceptance.findMany({
      where: { userId },
      orderBy: { version: "asc" },
    });
    expect(records.map((r) => [r.version, r.shownLocale, r.shownSha256])).toEqual([
      [EARLIER, "es", sha256Hex(earlierBody("es"))],
      [AGREEMENT_VERSION, "es", agreementTextFor("es")!.sha256],
    ]);
  });
});
