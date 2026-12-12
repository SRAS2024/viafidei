/**
 * @vitest-environment jsdom
 */
/**
 * The page at /download as it ships, with Google Play live and the App Store not yet, in
 * every site language: what can be had now, what is coming, and one store link, so nobody is
 * sent to a listing that does not exist.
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
  it.each(SUPPORTED_LOCALES)("%s: offers Google Play and says the rest is coming", async (l) => {
    locale = l;
    const words = DICTIONARIES[l]!;
    render(await DownloadPage());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(words["download.title"]!);
    expect(screen.getByText(words["download.googlePlayOnly"]!)).toBeInTheDocument();
    expect(links()).toEqual([
      [
        words["download.googlePlay"],
        "https://play.google.com/store/apps/details?id=com.averentium.viafidei",
      ],
      [words["download.continue"], "/"],
    ]);
    expect((await generateMetadata()).description).toBe(words["download.googlePlayOnly"]);
  });

  it("offers both stores once the App Store link is filled in, and promises nothing more", async () => {
    locale = "en";
    STORE_LINKS.appStore = "https://apps.apple.com/app/id1";
    render(await DownloadPage());
    expect(screen.getByText("The Via Fidei app for iPhone, iPad and Android.")).toBeInTheDocument();
    expect(links()).toEqual([
      ["Download Via Fidei on the App Store", "https://apps.apple.com/app/id1"],
      ["Get Via Fidei on Google Play", shipped.googlePlay],
      ["Go to Via Fidei", "/"],
    ]);
    expect(screen.queryByText(/coming soon/)).toBeNull();
  });

  it("shows no store link at all while there is no listing", async () => {
    locale = "en";
    STORE_LINKS.googlePlay = "";
    render(await DownloadPage());
    expect(screen.getByText(DICTIONARIES.en!["download.comingSoon"]!)).toBeInTheDocument();
    expect(links()).toEqual([["Go to Via Fidei", "/"]]);
  });
});
