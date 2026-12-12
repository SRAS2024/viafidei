/**
 * @vitest-environment jsdom
 */
/**
 * /agreement/{version}: a version that was replaced stays on the website for ever, word for
 * word as it was stored when it went out, whatever the current text says (Agreement section
 * 25; docs/legal/implementation.md §1.8). Members accepted those words, so nothing of the
 * current version may show in them. Its page says that it is an earlier one and links to the
 * current one, and the pages of the current text list the ones before it.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const shown = vi.hoisted(() => ({ locale: "en" as Locale }));
const findUnique = vi.hoisted(() => vi.fn());
const findMany = vi.hoisted(() => vi.fn());

vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({ t: createTranslator(shown.locale), locale: shown.locale }),
}));
vi.mock("@/lib/db", () => ({ prisma: { agreementVersion: { findUnique, findMany } } }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import AgreementRoute from "@/app/agreement/page";
import AgreementVersionRoute, { generateMetadata } from "@/app/agreement/[version]/page";
import PrivacyPolicyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

/** An earlier version as its rows hold it: English and Spanish, with words of its own. */
const EARLIER = "2026-01-02";
const BODIES: Record<string, string> = {
  en: [
    "# Via Fidei Agreement",
    "",
    "Version 2026-01-02. Effective date: January 2, 2026.",
    "",
    "# Part 1. Terms of Use",
    "",
    "## 1. Old words",
    "",
    "The words members accepted in January, and no others.",
    "",
    "# Part 2. Privacy Policy",
    "",
    "## 29. What we kept then",
    "",
    "- (a) a list of one thing",
    "",
  ].join("\n"),
  es: [
    "# Acuerdo de Via Fidei",
    "",
    "Versión 2026-01-02. Fecha de entrada en vigor: 2 de enero de 2026.",
    "",
    "# Parte 1. Condiciones de uso",
    "",
    "## 1. Palabras antiguas",
    "",
    "Las palabras que los miembros aceptaron en enero, y ninguna otra.",
    "",
    "# Parte 2. Política de privacidad",
    "",
    "## 29. Lo que guardábamos entonces",
    "",
    "- (a) una lista de una sola cosa",
    "",
  ].join("\n"),
};

async function open(version: string, locale: Locale, text?: string) {
  cleanup();
  shown.locale = locale;
  return render(
    await AgreementVersionRoute({
      params: Promise.resolve({ version }),
      searchParams: Promise.resolve(text ? { text } : {}),
    }),
  );
}

beforeEach(() => {
  findMany.mockReset().mockResolvedValue([]);
  findUnique.mockReset().mockImplementation(async ({ where }) => {
    const { version, locale } = where.version_locale;
    const body = version === EARLIER ? BODIES[locale] : undefined;
    return body
      ? { version, locale, body, effectiveAt: new Date("2026-01-02T00:00:00.000Z") }
      : null;
  });
});
afterEach(cleanup);

describe("/agreement/{version}", () => {
  it("shows an earlier version's stored words and its own date, with nothing of the current one", async () => {
    const { container } = await open(EARLIER, "en");
    expect(screen.getByText("The words members accepted in January, and no others.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "1. Old words" }).id).toBe("section-1");
    expect(container.textContent).toContain("January 2, 2026");
    expect(container.textContent).not.toContain(AGREEMENT_VERSION);
    expect(container.textContent).not.toContain("Terms & Conditions");
  });

  it.each([
    ["en", "This is an earlier version. Read the current version.", "the current version"],
    [
      "fr",
      "Ceci est une version antérieure. Lisez la version en vigueur.",
      "la version en vigueur",
    ],
    ["ko", "이것은 이전 버전입니다. 현재 버전을 읽어 주세요.", "현재 버전"],
  ] as const)(
    "says that it is an earlier one, and links to the current: %s",
    async (locale, sentence, link) => {
      const { container } = await open(EARLIER, locale);
      const line = [...container.querySelectorAll("header p")].find(
        (p) => p.textContent === sentence,
      );
      expect(line).toBeDefined();
      // In the page's language, not in the language of the old text.
      expect(line!.closest("[lang]")).toBeNull();
      expect(screen.getByRole("link", { name: link })).toHaveAttribute("href", "/agreement");
    },
  );

  it("says no such thing of the current version", async () => {
    const { container } = await open(AGREEMENT_VERSION, "en");
    expect(container.querySelector("header")!.textContent).not.toContain("earlier version");
    expect(screen.queryByRole("link", { name: "the current version" })).toBeNull();
  });

  it("shows it in the reader's language when that version had it, and in English when asked", async () => {
    const { container } = await open(EARLIER, "es");
    expect(container.querySelector('div[lang="es"]')!.textContent).toContain(
      "Las palabras que los miembros aceptaron en enero, y ninguna otra.",
    );
    const english = screen.getByRole("link", {
      name: createTranslator("es")("agreement.readEnglish"),
    });
    expect(english.getAttribute("href")).toBe(`/agreement/${EARLIER}?text=en`);
    const asked = await open(EARLIER, "es", "en");
    expect(asked.container.querySelector('div[lang="en"]')!.textContent).toContain(
      "The words members accepted in January, and no others.",
    );
  });

  it("shows the stored English, which governs, in a language that version did not have", async () => {
    const { container } = await open(EARLIER, "ko");
    expect(container.querySelector('div[lang="en"]')!.textContent).toContain(
      "The words members accepted in January, and no others.",
    );
  });

  it("serves the current version from the code, so it is there before its row is", async () => {
    findUnique.mockRejectedValue(new Error("no database"));
    const { container } = await open(AGREEMENT_VERSION, "en");
    expect(container.textContent).toContain(AGREEMENT_VERSION);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(englishAgreement().title);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("is titled with the version's name, in the reader's language", async () => {
    const titled = async (version: string, locale: Locale) => {
      shown.locale = locale;
      return generateMetadata({ params: Promise.resolve({ version }) });
    };
    expect(await titled(EARLIER, "en")).toEqual({
      title: `Via Fidei Agreement · ${EARLIER}`,
      robots: { index: false },
    });
    expect((await titled(EARLIER, "es")).title).toBe(`Acuerdo de Via Fidei · ${EARLIER}`);
    expect((await titled(AGREEMENT_VERSION, "ko")).title).toBe(
      `Via Fidei 약관 · ${AGREEMENT_VERSION}`,
    );
  });

  it("is titled as the page not found when it names no version", async () => {
    // Without a title here, Next put the front page's in the place of that page's own.
    for (const [locale, title] of [
      ["en", "Page not found"],
      ["fr", "Page introuvable"],
      ["ko", createTranslator("ko")("notFound.page.title")],
    ] as const) {
      shown.locale = locale;
      for (const version of ["2026-01-03", "latest"]) {
        expect(await generateMetadata({ params: Promise.resolve({ version }) })).toEqual({
          title,
          robots: { index: false },
        });
      }
    }
  });

  it("answers not found for a version that never went out, or no version at all", async () => {
    await expect(open("2026-01-03", "en")).rejects.toThrow("NOT_FOUND");
    findUnique.mockClear();
    for (const wrong of ["latest", "2026-1-2", "2026-01-02x", "..%2F"]) {
      await expect(open(wrong, "en")).rejects.toThrow("NOT_FOUND");
    }
    expect(findUnique).not.toHaveBeenCalled();
  });
});

describe("the versions before the current one", () => {
  const PAGES = [
    ["/agreement", AgreementRoute],
    ["/terms", TermsPage],
    ["/privacy", PrivacyPolicyPage],
  ] as const;
  const STORED = [
    { version: "2026-12-06", effectiveAt: new Date("2026-12-06T00:00:00.000Z") },
    { version: "2026-12-04", effectiveAt: new Date("2026-12-04T00:00:00.000Z") },
  ];
  const show = async (Page: (typeof PAGES)[number][1], locale: Locale) => {
    cleanup();
    shown.locale = locale;
    return render(await Page({ searchParams: Promise.resolve({}) }));
  };

  it.each(PAGES)("are listed with their dates at the foot of %s", async (_path, Page) => {
    findMany.mockResolvedValue(STORED);
    const { container } = await show(Page, "en");
    const heading = screen.getByRole("heading", { level: 2, name: "Earlier versions" });
    const links = [...heading.closest("section")!.querySelectorAll("a")];
    expect(links.map((a) => [a.getAttribute("href"), a.textContent])).toEqual([
      ["/agreement/2026-12-06", "Version 2026-12-06. Effective December 6, 2026."],
      ["/agreement/2026-12-04", "Version 2026-12-04. Effective December 4, 2026."],
    ]);
    // The last thing on the page, after all of the text.
    expect(container.querySelector("article")!.lastElementChild).toBe(heading.closest("section"));
  });

  it("are named in the reader's language", async () => {
    findMany.mockResolvedValue(STORED);
    await show(AgreementRoute, "de");
    const heading = screen.getByRole("heading", { level: 2, name: "Frühere Versionen" });
    expect(heading.closest("[lang]")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Version 2026-12-06. Gültig ab 6. Dezember 2026." }),
    ).toHaveAttribute("href", "/agreement/2026-12-06");
  });

  it("are those whose text is stored, so every link opens one", async () => {
    await show(AgreementRoute, "en");
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { locale: "en", version: { lt: AGREEMENT_VERSION } },
        orderBy: { version: "desc" },
      }),
    );
    expect(screen.queryByRole("heading", { name: "Earlier versions" })).toBeNull();
  });

  it("do not keep the current text from being read when the database does not answer", async () => {
    findMany.mockRejectedValue(new Error("no database"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const [, Page] of PAGES) {
      await show(Page, "en");
      expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Earlier versions" })).toBeNull();
    }
  });
});
