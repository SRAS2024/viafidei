/**
 * @vitest-environment jsdom
 */
/**
 * The page at /download as it ships, with both stores live, in every site language; and what
 * it says and links to when a store has no listing, so nobody is sent to one that does not
 * exist.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import type { Locale } from "@/lib/i18n/locales";

let locale: Locale = "en";
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return { getTranslator: async () => ({ t: createTranslator(locale), locale }) };
});

import DownloadPage, { generateMetadata } from "@/app/download/page";
import { STORE_LINKS } from "@/lib/download";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const shipped = { ...STORE_LINKS };

afterEach(() => {
  cleanup();
  Object.assign(STORE_LINKS, shipped);
});

/** Every link on the page, its name and where it leads: one that leads nowhere too. */
const links = () =>
  [...document.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);

describe("the download page", () => {
  it.each(SUPPORTED_LOCALES)("%s: offers both stores, the App Store first", async (l) => {
    locale = l;
    const words = DICTIONARIES[l]!;
    render(await DownloadPage());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(words["download.title"]!);
    expect(screen.getByText(words["download.description"]!)).toBeInTheDocument();
    expect(links()).toEqual([
      [words["download.appStore"], "https://apps.apple.com/app/id6843226456"],
      [
        words["download.googlePlay"],
        "https://play.google.com/store/apps/details?id=com.averentium.viafidei",
      ],
      [words["download.continue"], "/"],
    ]);
    expect((await generateMetadata()).description).toBe(words["download.description"]);
  });

  it("links to Google Play alone while the App Store has no listing", async () => {
    locale = "en";
    STORE_LINKS.appStore = "";
    render(await DownloadPage());
    expect(screen.getByText(DICTIONARIES.en!["download.googlePlayOnly"]!)).toBeInTheDocument();
    expect(links()).toEqual([
      ["Get Via Fidei on Google Play", shipped.googlePlay],
      ["Go to Via Fidei", "/"],
    ]);
  });

  it("shows no store link at all while there is no listing", async () => {
    locale = "en";
    STORE_LINKS.appStore = "";
    STORE_LINKS.googlePlay = "";
    render(await DownloadPage());
    expect(screen.getByText(DICTIONARIES.en!["download.comingSoon"]!)).toBeInTheDocument();
    expect(links()).toEqual([["Go to Via Fidei", "/"]]);
  });
});
