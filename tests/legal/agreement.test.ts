import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const updateMany = vi.fn();
const deleteMany = vi.fn();
vi.mock("@/lib/db/client", () => ({
  prisma: {
    agreementAcceptance: {
      findMany: (...a: unknown[]) => findMany(...a),
      updateMany: (...a: unknown[]) => updateMany(...a),
      deleteMany: (...a: unknown[]) => deleteMany(...a),
    },
  },
}));

import { AGREEMENT_SOURCES } from "@/lib/legal/agreement-text.generated";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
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
} from "@/lib/legal/acceptance";
import { agreementOutline, parseInline } from "@/lib/legal/markdown";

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
  });

  const current = { version: AGREEMENT_VERSION, sha256: englishAgreement().sha256 };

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
    findMany.mockResolvedValueOnce([{ platform: "ios", acceptedAt: new Date("2026-12-01") }]);
    const web = await agreementStatusFor("u1", "web");
    expect(web.required).toBe(false);
    expect(web.accepted).toMatchObject({ version: AGREEMENT_VERSION, platform: "ios" });
    expect(findMany.mock.calls[0]![0]).toMatchObject({
      where: { userId: "u1", version: AGREEMENT_VERSION, sha256: current.sha256 },
    });
  });

  it("asks in an app once on that platform, even after the website", async () => {
    findMany.mockResolvedValueOnce([{ platform: "web", acceptedAt: new Date() }]);
    const ios = await agreementStatusFor("u1", "ios");
    expect(ios.required).toBe(true);
    expect(ios.accepted).not.toBeNull();
    findMany.mockResolvedValueOnce([{ platform: "ios", acceptedAt: new Date() }]);
    expect((await agreementStatusFor("u1", "ios")).required).toBe(false);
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
        sha256: text.sha256,
        body: text.body,
        englishSha256: englishAgreement().sha256,
      });
    }
    resetAgreementStoreForTests();
  });
});
