/**
 * The addresses of the legal pages, wherever the site lists its pages: /terms and /privacy
 * in the footer, the sitemap and open to search engines; /agreement, the whole text, still
 * open to them, and the acceptance page never. And the fields a website form gives its
 * consents in: the one box, and the two of a page opened before it.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ prisma: {} }));

import robots, { AI_TRAINING_CRAWLERS } from "@/app/robots";
import { PUBLIC_STATIC_PATHS } from "@/lib/data/sitemap";
import { FOOTER_LINKS, visibleFooterLinks } from "@/lib/footer-links";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { agreementDocument } from "@/lib/legal/agreement";
import { consentsFromForm } from "@/lib/legal/fields";
import { PRIVACY_PART_IDS, PRIVACY_PATH, TERMS_PART_IDS, TERMS_PATH } from "@/lib/legal/pages";

describe("where the pages are listed", () => {
  it("are /terms and /privacy, the addresses in the stores and in older links", () => {
    expect([TERMS_PATH, PRIVACY_PATH]).toEqual(["/terms", "/privacy"]);
  });

  it("are both in the footer, in every language, in the apps' pages too", () => {
    const legal = (links: readonly { key: string; href: string | null }[]) =>
      links.filter((link) => link.key === "terms" || link.key === "privacy");
    expect(legal(FOOTER_LINKS)).toMatchObject([
      { href: "/terms", labelKey: "footer.link.terms" },
      { href: "/privacy", labelKey: "footer.link.privacy" },
    ]);
    expect(legal(visibleFooterLinks(FOOTER_LINKS, { fromApp: true }))).toHaveLength(2);
    for (const locale of SUPPORTED_LOCALES) {
      const words = ["footer.link.terms", "footer.link.privacy"].map(
        (key) => DICTIONARIES[locale]![key]!,
      );
      expect(new Set(words).size, locale).toBe(2);
      // A short word, not the page's whole name: the five links share one line on an iPhone.
      expect(words[0]!.length, `${locale} ${words[0]}`).toBeLessThanOrEqual(12);
    }
  });

  it("are both in the sitemap", () => {
    const paths = PUBLIC_STATIC_PATHS.map((page) => page.path);
    expect(paths).toContain("/terms");
    expect(paths).toContain("/privacy");
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("are open to search engines, as the whole text is, and the acceptance page is not", () => {
    const rules = robots().rules as { userAgent: string | string[]; disallow: string | string[] }[];
    const everyone = rules.find((rule) => rule.userAgent === "*")!.disallow as string[];
    for (const path of ["/terms", "/privacy", "/agreement"]) {
      expect(everyone.filter((closed) => path.startsWith(closed))).toEqual([]);
    }
    expect(everyone).toContain("/agreement/accept");
    expect(rules.find((rule) => rule.userAgent !== "*")!.userAgent).toEqual([
      ...AI_TRAINING_CRAWLERS,
    ]);
  });
});

describe("the two pages' parts", () => {
  it("cover the whole text, each part on one page, in the text's order", () => {
    const ids = agreementDocument("en").parts.map((part) => part.id);
    expect(ids.filter((id) => TERMS_PART_IDS.includes(id))).toEqual([...TERMS_PART_IDS]);
    expect(ids.filter((id) => PRIVACY_PART_IDS.includes(id))).toEqual([...PRIVACY_PART_IDS]);
    expect(ids).toHaveLength(TERMS_PART_IDS.length + PRIVACY_PART_IDS.length);
  });
});

describe("consentsFromForm", () => {
  const read = (fields: Record<string, unknown>) =>
    consentsFromForm((field) => fields[field] ?? null);

  it("takes the one box as both consents", () => {
    expect(read({ terms: "on" })).toEqual({ agreement: true, faith: true });
  });

  it("takes an older page's two boxes for what each was", () => {
    expect(read({ agreement: "on", faithConsent: "on" })).toEqual({ agreement: true, faith: true });
    expect(read({ agreement: "on" })).toEqual({ agreement: true, faith: false });
    expect(read({ faithConsent: "on" })).toEqual({ agreement: false, faith: true });
  });

  it("takes nothing else as a consent", () => {
    for (const value of [null, "", "off", "true", "ON", true, 1, new Blob(["on"])]) {
      expect(read({ terms: value, agreement: value, faithConsent: value }), String(value)).toEqual({
        agreement: false,
        faith: false,
      });
    }
  });
});
