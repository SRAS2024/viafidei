/**
 * @vitest-environment jsdom
 */
/**
 * The one Agreement as two pages (owner, 2026-12-11): /terms, with the opening, Part 1 and
 * Part 3, and /privacy, with Part 2. Each has its own name in every language, links to the
 * other and to the governing English, and keeps every anchor; /agreement stays the complete
 * text. Rendered with the site's real words in each language.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { agreementDocument } from "@/lib/legal/agreement";
import { PRIVACY_PART_IDS, PRIVACY_PATH, TERMS_PART_IDS, TERMS_PATH } from "@/lib/legal/pages";

let locale: Locale = "en";
// The versions before this one have a test of their own (tests/legal/earlier-versions-page).
vi.mock("@/lib/legal/earlier-versions", () => ({ earlierAgreementVersions: async () => [] }));
vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({ t: createTranslator(locale), locale, dict: {} }),
}));

import AgreementRoute from "@/app/agreement/page";
import PrivacyPolicyPage, { generateMetadata as privacyMetadata } from "@/app/privacy/page";
import TermsPage, { generateMetadata as termsMetadata } from "@/app/terms/page";

/** The names the owner's design gives the two pages, the same as the apps' rows. */
const NAMES: Record<Locale, [terms: string, privacy: string]> = {
  en: ["Terms & Conditions", "Privacy Policy"],
  es: ["Términos y condiciones", "Política de privacidad"],
  fr: ["Conditions générales", "Politique de confidentialité"],
  it: ["Termini e condizioni", "Informativa sulla privacy"],
  de: ["Allgemeine Geschäftsbedingungen", "Datenschutzerklärung"],
  pt: ["Termos e Condições", "Política de Privacidade"],
  pl: ["Regulamin", "Polityka prywatności"],
  la: ["Leges et condiciones", "Ratio secreti tuendi"],
  tl: ["Mga Tuntunin at Kundisyon", "Patakaran sa Privacy"],
  vi: ["Điều khoản và Điều kiện", "Chính sách quyền riêng tư"],
  ko: ["약관", "개인정보 처리방침"],
  zh: ["条款和条件", "隐私政策"],
};

type Page = (props: { searchParams: Promise<{ text?: string }> }) => Promise<React.ReactElement>;

async function open(page: Page, language: Locale, text?: string) {
  cleanup();
  locale = language;
  return render(await page({ searchParams: Promise.resolve(text ? { text } : {}) }));
}

const partIds = (container: HTMLElement) =>
  [...container.querySelectorAll(".vf-agreement-part-heading")].map((h) => h.id);

afterEach(cleanup);

describe("the two pages together", () => {
  it("show every part of the Agreement once, in every language", () => {
    for (const language of SUPPORTED_LOCALES) {
      const ids = agreementDocument(language).parts.map((part) => part.id);
      expect([...TERMS_PART_IDS, ...PRIVACY_PART_IDS].sort(), language).toEqual([...ids].sort());
    }
  });
});

describe.each(SUPPORTED_LOCALES)("/terms and /privacy in %s", (language) => {
  const [terms, privacy] = NAMES[language];
  const t = createTranslator(language);

  it("is the opening, Part 1 and Part 3, with a link to the Privacy Policy at the top", async () => {
    const { container } = await open(TermsPage as Page, language);
    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveTextContent(terms);
    expect(title).not.toHaveAttribute("lang");
    expect(partIds(container)).toEqual(["terms-of-use", "giving"]);

    // The opening: the points that matter most, in this language's own text.
    const doc = agreementDocument(language);
    const first = doc.preamble.find((block) => block.kind === "list")!;
    const point = (first as { items: { text: string }[][] }).items[0]!.map((r) => r.text).join("");
    expect(container.querySelector(".vf-agreement")!.textContent).toContain(point);

    // Under the title, before anything else: the Privacy Policy, one link away.
    const header = container.querySelector("header")!;
    const link = within(header).getAllByRole("link")[0]!;
    expect(link).toHaveAttribute("href", "/privacy");
    const line = link.closest("p")!;
    expect(line.textContent).toBe(t("terms.includesPrivacy").replace(/[[\]]/g, ""));
    expect(line.textContent).not.toMatch(/[[\]{}]/);

    // The contents name all three parts; Part 2 is a link to its own page.
    const contents = screen.getByRole("navigation", { name: t("agreement.contents") });
    const top = [...contents.querySelectorAll(":scope > ul > li > a")];
    expect(top.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      [doc.parts[0]!.heading, "#terms-of-use"],
      [doc.parts[1]!.heading, "/privacy"],
      [doc.parts[2]!.heading, "#giving"],
    ]);
    // Every address in the contents is on this page or a page of its own.
    for (const a of contents.querySelectorAll("a[href^='#']")) {
      expect(document.getElementById(a.getAttribute("href")!.slice(1)), a.outerHTML).not.toBeNull();
    }
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is Part 2 alone, with a link back to the Terms & Conditions", async () => {
    const { container } = await open(PrivacyPolicyPage as Page, language);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(privacy);
    expect(partIds(container)).toEqual(["privacy-policy"]);
    const header = container.querySelector("header")!;
    const link = within(header).getAllByRole("link")[0]!;
    expect(link).toHaveAttribute("href", "/terms");
    const line = link.closest("p")!;
    expect(line.textContent).toBe(t("terms.privacyPart").replace(/[[\]]/g, ""));
    expect(line.textContent).not.toMatch(/[[\]{}]/);
    // No opening: it is the Terms & Conditions page's.
    expect(container.querySelector(".vf-agreement")!.firstElementChild!.tagName).toBe("NAV");
  });

  it("has a title and a description of its own for each, in the reader's language", async () => {
    locale = language;
    const [a, b] = [await termsMetadata(), await privacyMetadata()];
    expect(a.title).toBe(terms);
    expect(b.title).toBe(privacy);
    expect(a.description).toContain("Via Fidei");
    expect(b.description).toContain("Via Fidei");
    expect(a.description).toContain(terms);
    expect(b.description).toContain(privacy);
    expect(new Set([a.description, b.description]).size).toBe(2);
    expect(a.alternates).toEqual({ canonical: TERMS_PATH });
    expect(b.alternates).toEqual({ canonical: PRIVACY_PATH });
    if (language !== "en") {
      locale = "en";
      expect(a.description).not.toBe((await termsMetadata()).description);
      expect(b.description).not.toBe((await privacyMetadata()).description);
    }
  });
});

describe("the governing English text, for a reader of another language", () => {
  it.each([
    ["/terms", TermsPage as Page, "Terms & Conditions", "/privacy?text=en"],
    ["/privacy", PrivacyPolicyPage as Page, "Privacy Policy", "/terms?text=en"],
  ])(
    "is one link away on %s, and keeps to the English from there",
    async (path, page, name, on) => {
      const own = await open(page, "ko");
      const english = screen.getByRole("link", {
        name: createTranslator("ko")("agreement.readEnglish"),
      });
      expect(english).toHaveAttribute("href", `${path}?text=en`);
      expect(english).toHaveAttribute("hreflang", "en");
      expect(own.container.querySelector("div[lang=ko]")).not.toBeNull();

      const { container } = await open(page, "ko", "en");
      const title = screen.getByRole("heading", { level: 1 });
      expect(title).toHaveTextContent(name);
      expect(title).toHaveAttribute("lang", "en");
      expect(container.querySelector("div[lang=en]")).not.toBeNull();
      expect(
        screen.getByRole("link", { name: createTranslator("ko")("agreement.readTranslation") }),
      ).toHaveAttribute("href", path);
      const line = container.querySelector("header .vf-lede a")!;
      expect(line).toHaveAttribute("href", on);
    },
  );

  it("says nothing of languages to an English reader", async () => {
    const { container } = await open(TermsPage as Page, "en");
    const header = within(container.querySelector("header")!);
    expect(header.queryByText(/English|governs/)).toBeNull();
    expect(header.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual(
      [["Privacy Policy", "/privacy"]],
    );
  });
});

describe("the Privacy Policy's tables", () => {
  // On a phone each row stands by itself (display: block, globals.css), and an element whose
  // display is no longer a table's has no part in a table for a screen reader unless its
  // role says so.
  it("say the role of the table, its rows and every cell, whatever their display", async () => {
    const { container } = await open(PrivacyPolicyPage as Page, "en");
    const tables = [...container.querySelectorAll("table")];
    expect(tables.length).toBeGreaterThan(0);
    const roles = (found: Iterable<Element>) =>
      new Set([...found].map((el) => el.getAttribute("role")));
    expect(roles(tables)).toEqual(new Set(["table"]));
    expect(roles(container.querySelectorAll("tr"))).toEqual(new Set(["row"]));
    expect(roles(container.querySelectorAll("thead th"))).toEqual(new Set(["columnheader"]));
    expect(roles(container.querySelectorAll("tbody th"))).toEqual(new Set(["rowheader"]));
    expect(roles(container.querySelectorAll("td"))).toEqual(new Set(["cell"]));
    const row = screen.getByRole("row", { name: /^vf_session/ });
    expect(within(row).getByRole("rowheader")).toHaveTextContent("vf_session");
    expect(within(row).getAllByRole("cell").length).toBe(2);
  });
});

describe("the addresses that were there before", () => {
  const anchors = (container: HTMLElement) =>
    new Set([...container.querySelectorAll("[id]")].map((el) => el.id));

  it.each(["en", "de", "ko"] as const)("still land on the same words, in %s", async (language) => {
    const privacy = anchors((await open(PrivacyPolicyPage as Page, language)).container);
    for (const id of ["privacy-policy", "section-38", "38-deleting-your-account", "section-37"]) {
      expect(privacy, `/privacy#${id}`).toContain(id);
    }
    const whole = anchors((await open(AgreementRoute as Page, language)).container);
    for (const id of ["giving", "section-21", "section-38", "privacy-policy", "terms-of-use"]) {
      expect(whole, `/agreement#${id}`).toContain(id);
    }
    const terms = anchors((await open(TermsPage as Page, language)).container);
    for (const id of ["terms-of-use", "section-21", "giving"]) {
      expect(terms, `/terms#${id}`).toContain(id);
    }
  });

  it("keep the whole Agreement, opening and all three parts, under its own name", async () => {
    const { container } = await open(AgreementRoute as Page, "en");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Via Fidei Agreement");
    expect(partIds(container)).toEqual(["terms-of-use", "privacy-policy", "giving"]);
    expect(container.querySelector(".vf-agreement")!.firstElementChild).toHaveClass("vf-reading");
    // It is the whole text: no line sends the reader to another page for a part of it.
    expect(
      container.querySelector("header a[href='/privacy'], header a[href='/terms']"),
    ).toBeNull();
  });
});

describe("accessibility", () => {
  it("finds nothing wrong with either page", async () => {
    for (const page of [TermsPage, PrivacyPolicyPage]) {
      const { container } = await open(page as Page, "en");
      expect((await axe(container)).violations).toEqual([]);
    }
  }, 30_000);
});
