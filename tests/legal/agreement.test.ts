import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const updateMany = vi.fn();
const deleteMany = vi.fn();
const versionFindMany = vi.fn();
vi.mock("@/lib/db/client", () => ({
  prisma: {
    agreementAcceptance: {
      findMany: (...a: unknown[]) => findMany(...a),
      updateMany: (...a: unknown[]) => updateMany(...a),
      deleteMany: (...a: unknown[]) => deleteMany(...a),
    },
    agreementVersion: {
      findMany: (...a: unknown[]) => versionFindMany(...a),
    },
  },
}));

import { SIGN_IN_LOG_AGREED_SINCE } from "@/lib/accounts/sign-ins";
import { AGREEMENT_SOURCES } from "@/lib/legal/agreement-text.generated";
import {
  AGREEMENT_CHANGE_SUMMARIES,
  AGREEMENT_EARLIER_VERSIONS,
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_MATERIAL,
  AGREEMENT_TEXT_LOCALES,
  AGREEMENT_VERSION,
  agreementChangeSummary,
  agreementDocument,
  agreementTextFor,
  currentAgreement,
  englishAgreement,
  formatEffectiveDate,
  isCurrentAgreement,
  normalizeAgreementText,
  sha256Hex,
  shownAgreementLocale,
} from "@/lib/legal/agreement";
import {
  AGREEMENT_RECORD_RETENTION_MS,
  AgreementAcceptanceError,
  agreementIpHmac,
  agreementStatusFor,
  checkAcceptance,
  purgeExpiredAgreementRecords,
  versionsStillAccepted,
} from "@/lib/legal/acceptance";
import {
  agreementOutline,
  parseAgreement,
  parseInline,
  withSectionAliases,
} from "@/lib/legal/markdown";

describe("the Agreement's text", () => {
  it("is served exactly as the Markdown in docs/legal holds it", () => {
    const md = readFileSync(join(process.cwd(), "docs/legal/via-fidei-agreement.en.md"), "utf8");
    expect(AGREEMENT_SOURCES.en).toBe(md);
  });

  it("has no token left, and names this version and effective date", () => {
    const { body } = englishAgreement();
    expect(body).not.toMatch(/\{\{[A-Z_]+\}\}/);
    expect(body).toContain(`Version ${AGREEMENT_VERSION}.`);
    expect(body).toContain(`Effective date: ${formatEffectiveDate(AGREEMENT_EFFECTIVE_DATE)}.`);
    expect(AGREEMENT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("hashes the normalised text (NFC, LF, no trailing spaces, one final newline)", () => {
    const text = englishAgreement();
    expect(text.sha256).toBe(sha256Hex(text.body));
    expect(text.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(normalizeAgreementText("Café \r\nline  \n\n\n")).toBe("Café\nline\n");
    expect(normalizeAgreementText(text.body)).toBe(text.body);
  });

  it("shows English, which governs, to a language with no text of its own", () => {
    const ja = currentAgreement("ja");
    expect(ja.locale).toBe("en");
    expect(ja.requestedLocale).toBe("ja");
    expect(ja.translated).toBe(false);
    expect(ja.shownSha256).toBe(englishAgreement().sha256);
    expect(agreementTextFor("ja")).toBeNull();
  });

  it("shows a translation in its own language, while an acceptance names the English", () => {
    const es = currentAgreement("es");
    expect(es.locale).toBe("es");
    expect(es.translated).toBe(true);
    expect(es.sha256).toBe(englishAgreement().sha256);
    expect(es.shownSha256).toBe(agreementTextFor("es")!.sha256);
    expect(es.shownSha256).not.toBe(es.sha256);
  });

  it("prints the effective date in the text's language", () => {
    expect(formatEffectiveDate("2026-12-01")).toBe("December 1, 2026");
    expect(formatEffectiveDate("2026-12-01", "es")).toBe("1 de diciembre de 2026");
    expect(formatEffectiveDate("2026-12-01", "la")).toBe("1 Decembris 2026");
    expect(formatEffectiveDate("2026-12-01", "ko")).toBe("2026년 12월 1일");
  });

  it("shows the reader's own text, or the English when asked for it", () => {
    expect(shownAgreementLocale("es")).toBe("es");
    expect(shownAgreementLocale("es", "en")).toBe("en");
    expect(shownAgreementLocale("ja")).toBe("en");
    expect(shownAgreementLocale("en")).toBe("en");
  });

  it("accepts only the current version and its English hash", () => {
    expect(isCurrentAgreement(AGREEMENT_VERSION, englishAgreement().sha256)).toBe(true);
    expect(isCurrentAgreement("2020-01-01", englishAgreement().sha256)).toBe(false);
    expect(isCurrentAgreement(AGREEMENT_VERSION, "0".repeat(64))).toBe(false);
  });
});

describe("what changed in this version", () => {
  it("is said in every language the text exists in, each in its own words", () => {
    const summaries = AGREEMENT_CHANGE_SUMMARIES!;
    expect(Object.keys(summaries).sort()).toEqual([...AGREEMENT_TEXT_LOCALES].sort());
    expect(new Set(Object.values(summaries)).size).toBe(AGREEMENT_TEXT_LOCALES.length);
    for (const locale of AGREEMENT_TEXT_LOCALES) {
      expect(agreementChangeSummary(locale)).toBe(summaries[locale]);
      expect(currentAgreement(locale).changeSummary).toBe(summaries[locale]);
    }
    expect(summaries.en).toMatch(
      /^Via Fidei now keeps a history of your sign-up and logins: when each was, whether it was on the website or in an app,/,
    );
    expect(summaries.en).toContain("for 400 days, even after you log out.");
    // Section 23(a): why they are asked, and not only told.
    expect(summaries.en).toMatch(
      /You are asked again because your logins are now kept longer and used for more than before\.$/,
    );
  });

  it("goes with the text shown: in English for a language with no text of its own", () => {
    expect(agreementChangeSummary("ja")).toBe(AGREEMENT_CHANGE_SUMMARIES!.en);
    expect(currentAgreement("ja").changeSummary).toBe(AGREEMENT_CHANGE_SUMMARIES!.en);
  });
});

describe("the Agreement's outline", () => {
  const doc = agreementDocument("en");

  it("has the three parts, each with an anchor", () => {
    expect(doc.title).toBe("Via Fidei Agreement");
    expect(doc.parts.map((p) => [p.id, p.number, p.name])).toEqual([
      ["terms-of-use", 1, "Terms of Use"],
      ["privacy-policy", 2, "Privacy Policy"],
      ["giving", 3, "Giving"],
    ]);
  });

  it("numbers sections 1 to 53 in order, each with its own anchor", () => {
    const sections = doc.parts.flatMap((p) => p.sections);
    expect(sections.map((s) => s.number)).toEqual(Array.from({ length: 53 }, (_, i) => i + 1));
    expect(sections.find((s) => s.number === 21)!.id).toBe("section-21");
    expect(new Set(sections.map((s) => s.id)).size).toBe(53);
  });

  it("keeps the retention table and links addresses", () => {
    const s37 = doc.parts[1]!.sections.find((s) => s.number === 37)!;
    const table = s37.blocks.find((b) => b.kind === "table");
    expect(table?.kind).toBe("table");
    expect(parseInline("write to support@averentium.com.")).toEqual([
      { text: "write to " },
      { text: "support@averentium.com", href: "mailto:support@averentium.com" },
      { text: "." },
    ]);
    expect(parseInline("**Bold** then")).toEqual([{ text: "Bold", bold: true }, { text: " then" }]);
  });

  it("also anchors each section by its English heading, the same in every language", () => {
    const sections = doc.parts.flatMap((p) => p.sections);
    const s38 = sections.find((s) => s.number === 38)!;
    expect(s38).toMatchObject({
      id: "section-38",
      heading: "38. Deleting your account",
      alias: "38-deleting-your-account",
    });
    expect(sections.find((s) => s.number === 21)!.alias).toBe(
      "21-arbitration-agreement-and-class-action-waiver",
    );
    const aliases = sections.map((s) => s.alias);
    expect(new Set(aliases).size).toBe(53);
    for (const alias of aliases) expect(alias).toMatch(/^\d+-[a-z0-9-]+$/);
    for (const locale of AGREEMENT_TEXT_LOCALES) {
      const own = agreementDocument(locale).parts.flatMap((p) => p.sections);
      expect(own.map((s) => s.alias)).toEqual(aliases);
      expect(own.map((s) => s.id)).toEqual(sections.map((s) => s.id));
    }
    // An earlier version shown from its stored rows gets them from its own English text.
    const spanish = parseAgreement(agreementTextFor("es")!.body);
    const english = parseAgreement(englishAgreement().body);
    const aliased = withSectionAliases(spanish, english).parts[1]!.sections.find(
      (s) => s.number === 38,
    )!;
    expect(aliased.alias).toBe("38-deleting-your-account");
    expect(aliased.heading).not.toBe(s38.heading);
  });

  it("gives the API one row per part with its sections", () => {
    const outline = agreementOutline(doc);
    expect(outline).toHaveLength(3);
    expect(outline[1]!.sections[0]).toEqual({
      id: "section-29",
      number: 29,
      heading: "29. About this policy",
    });
  });
});

describe("acceptances", () => {
  beforeEach(() => {
    findMany.mockReset();
    updateMany.mockReset();
    deleteMany.mockReset().mockResolvedValue({ count: 0 });
    versionFindMany.mockReset().mockResolvedValue([]);
  });

  const current = { version: AGREEMENT_VERSION, sha256: englishAgreement().sha256 };
  const accepted = (platform: string, at = new Date()) => ({
    ...current,
    platform,
    acceptedAt: at,
  });

  it("refuses a stale version and a missing box", () => {
    expect(() =>
      checkAcceptance({ ...current, consents: { agreement: true, faith: true } }),
    ).not.toThrow();
    const refusal = (input: Parameters<typeof checkAcceptance>[0]) => {
      try {
        checkAcceptance(input);
      } catch (error) {
        return (error as AgreementAcceptanceError).reason;
      }
      return null;
    };
    expect(
      refusal({
        version: "2020-01-01",
        sha256: current.sha256,
        consents: { agreement: true, faith: true },
      }),
    ).toBe("agreement_outdated");
    expect(refusal({ ...current, consents: { agreement: true } })).toBe("consent_missing");
    expect(refusal({ ...current, consents: { agreement: "on", faith: true } })).toBe(
      "consent_missing",
    );
  });

  it("keeps a keyed fingerprint of the address, never the address", () => {
    const h = agreementIpHmac("203.0.113.5")!;
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toBe(sha256Hex("203.0.113.5"));
    expect(agreementIpHmac(null)).toBeNull();
  });

  it("asks a website member once, whatever platform they accepted on", async () => {
    findMany.mockResolvedValueOnce([]);
    expect((await agreementStatusFor("u1", "web")).required).toBe(true);
    findMany.mockResolvedValueOnce([accepted("ios", new Date("2026-12-06"))]);
    const web = await agreementStatusFor("u1", "web");
    expect(web.required).toBe(false);
    expect(web.accepted).toMatchObject({ version: AGREEMENT_VERSION, platform: "ios" });
    expect(findMany.mock.calls[0]![0]).toMatchObject({
      where: { userId: "u1", OR: [{ version: AGREEMENT_VERSION, sha256: current.sha256 }] },
    });
  });

  it("asks in an app once on that platform, even after the website", async () => {
    findMany.mockResolvedValueOnce([accepted("web")]);
    const ios = await agreementStatusFor("u1", "ios");
    expect(ios.required).toBe(true);
    expect(ios.accepted).not.toBeNull();
    findMany.mockResolvedValueOnce([accepted("ios")]);
    expect((await agreementStatusFor("u1", "ios")).required).toBe(false);
  });

  it("this version is material: whoever accepted an earlier one is asked again, once, everywhere", async () => {
    // 2026-12-30 keeps each login for 400 days, which went when the member logged out, and
    // uses it for more than before.
    expect(AGREEMENT_VERSION).toBe("2026-12-30");
    expect(AGREEMENT_MATERIAL).toBe(true);
    // Production's English rows: the hash the acceptances of each version name (2026-12-04 and
    // 2026-12-06 as GET /api/v1/agreement served them). 2026-12-06 was a correction of
    // 2026-12-04, so either acceptance held until 2026-12-12, which was material too.
    const v1204 = {
      version: "2026-12-04",
      sha256: "547f33541765649c7ba22719326bb2238bb1203b450d47cafddd1c6942bb279d",
    };
    const v1206 = {
      version: "2026-12-06",
      sha256: "073a678bf037b1e3a27b85aa58d9cd51a8c3c2815c3ed5c5a5fdd647e46a103d",
    };
    const v1212 = {
      version: "2026-12-12",
      sha256: "4f075bf71d28180ecd2e199ea5d7f71e29b9848dad1211a21219fe3ef1849d1f",
    };
    versionFindMany.mockResolvedValue([
      { ...v1204, material: true },
      { ...v1206, material: false },
      { ...v1212, material: true },
      { ...current, material: true },
    ]);
    expect(await versionsStillAccepted()).toEqual([current]);
    for (const platform of ["web", "ios", "android"] as const) {
      const before = [
        { ...v1212, platform, acceptedAt: new Date("2026-12-13T10:00:00Z") },
        { ...v1206, platform, acceptedAt: new Date("2026-12-07T10:00:00Z") },
        { ...v1204, platform, acceptedAt: new Date("2026-12-05T10:00:00Z") },
      ];
      findMany.mockResolvedValueOnce(before);
      expect(await agreementStatusFor("u1", platform)).toEqual({
        ...current,
        required: true,
        accepted: null,
        acceptedOnPlatform: false,
      });
      expect(findMany.mock.lastCall![0]).toMatchObject({ where: { userId: "u1", OR: [current] } });
      // Accepting it there once is enough, whatever was accepted before.
      findMany.mockResolvedValueOnce([
        accepted(platform, new Date("2026-12-30T10:00:00Z")),
        ...before,
      ]);
      expect(await agreementStatusFor("u1", platform)).toMatchObject({
        required: false,
        accepted: { version: AGREEMENT_VERSION, platform, at: "2026-12-30T10:00:00.000Z" },
      });
      // Someone who never accepted anything is asked as well.
      findMany.mockResolvedValueOnce([]);
      expect((await agreementStatusFor("u2", platform)).required).toBe(true);
    }
  });

  it("lists the earlier versions newest first, each before this one; the first was material", () => {
    const versions = AGREEMENT_EARLIER_VERSIONS.map((v) => v.version);
    expect(versions).toEqual([...versions].sort().reverse());
    expect(new Set(versions).size).toBe(versions.length);
    for (const v of versions) {
      expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v < AGREEMENT_VERSION).toBe(true);
    }
    expect(AGREEMENT_EARLIER_VERSIONS.at(-1)).toEqual({ version: "2026-12-04", material: true });
    expect(AGREEMENT_EARLIER_VERSIONS.at(-2)).toEqual({ version: "2026-12-06", material: false });
    expect(AGREEMENT_EARLIER_VERSIONS.at(-3)).toEqual({ version: "2026-12-12", material: true });
  });

  // An acceptance counts from this version on, so a date that no version has would keep
  // members' logins for 400 days before they agreed to it, or never.
  it("keeps logins for 400 days from the version that says so", () => {
    const versions = [AGREEMENT_VERSION, ...AGREEMENT_EARLIER_VERSIONS.map((v) => v.version)];
    expect(versions).toContain(SIGN_IN_LOG_AGREED_SINCE);
  });

  it("purges records only 5 years and more after the account was deleted", async () => {
    const now = new Date("2032-06-01T00:00:00Z");
    await purgeExpiredAgreementRecords(now);
    const cutoff = (deleteMany.mock.calls[0]![0] as { where: { accountDeletedAt: { lt: Date } } })
      .where.accountDeletedAt.lt;
    expect(now.getTime() - cutoff.getTime()).toBe(AGREEMENT_RECORD_RETENTION_MS);
    // A little past any five calendar years, so the database's own guard always agrees.
    const fiveYears = new Date("2027-06-01T00:00:00Z");
    expect(cutoff.getTime()).toBeLessThan(fiveYears.getTime());
  });
});

describe("storing the version", () => {
  it("refuses acceptances while a stored row holds other words, and checks again next time", async () => {
    const { ensureAgreementVersionStored, resetAgreementStoreForTests } =
      await import("@/lib/legal/acceptance");
    resetAgreementStoreForTests();
    let storedSha = "0".repeat(64);
    // Each language's row must hold that language's own text of the version.
    const shaOf = (locale: string) =>
      locale === "en" ? storedSha : agreementTextFor(locale)!.sha256;
    const db = {
      agreementVersion: {
        findUnique: async (args: { where: { version_locale: { locale: string } } }) => ({
          sha256: shaOf(args.where.version_locale.locale),
        }),
        create: async () => {
          throw new Error("not reached");
        },
      },
    } as never;
    expect(await ensureAgreementVersionStored(db)).toBe(false);
    storedSha = englishAgreement().sha256;
    expect(await ensureAgreementVersionStored(db)).toBe(true);
    resetAgreementStoreForTests();
  });

  it("writes each language's missing row once, each with its own hash and the English one", async () => {
    const { ensureAgreementVersionStored, resetAgreementStoreForTests } =
      await import("@/lib/legal/acceptance");
    resetAgreementStoreForTests();
    const create = vi.fn(async (args: { data: { sha256: string } }) => ({
      sha256: args.data.sha256,
    }));
    const db = { agreementVersion: { findUnique: async () => null, create } } as never;
    expect(await ensureAgreementVersionStored(db)).toBe(true);
    expect(await ensureAgreementVersionStored(db)).toBe(true);
    const locales = Object.keys(AGREEMENT_SOURCES);
    expect(create).toHaveBeenCalledTimes(locales.length);
    const rows = create.mock.calls.map(
      (call) => (call[0] as { data: Record<string, unknown> }).data,
    );
    expect(rows.map((r) => r.locale).sort()).toEqual([...locales].sort());
    for (const row of rows) {
      const text = agreementTextFor(row.locale as string)!;
      expect(row).toMatchObject({
        version: AGREEMENT_VERSION,
        title: text.title,
        sha256: text.sha256,
        body: text.body,
        englishSha256: englishAgreement().sha256,
        effectiveAt: new Date(`${AGREEMENT_EFFECTIVE_DATE}T00:00:00.000Z`),
        material: AGREEMENT_MATERIAL,
        // Each language's row keeps what changed in that language.
        changeSummary: AGREEMENT_CHANGE_SUMMARIES![row.locale as string],
      });
    }
    resetAgreementStoreForTests();
  });
});
