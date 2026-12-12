/**
 * @vitest-environment jsdom
 *
 * A screen reader lists a page's landmarks by name, and its reader goes from one to the next.
 * The header's two were called "Primary" and "Mobile navigation" in all twelve languages.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/prayers" }));

import { HeaderMobileMenu } from "@/components/layout/HeaderMobileMenu";
import { HeaderNav } from "@/components/layout/HeaderNav";
import { createTranslator } from "@/lib/i18n";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

afterEach(cleanup);

const english = createTranslator("en");

describe("the header's landmarks", () => {
  it.each(SUPPORTED_LOCALES)("are named in the reader's language: %s", (locale) => {
    const t = createTranslator(locale);
    render(
      <>
        <HeaderNav t={t} />
        <HeaderMobileMenu
          navItems={[{ href: "/prayers", label: t("nav.prayers") }]}
          signInItem={null}
          openLabel={t("nav.menu.open")}
          closeLabel={t("nav.menu.close")}
          menuLabel={t("nav.landmark.menu")}
        />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: t("nav.menu.open") }));

    const names = screen.getAllByRole("navigation").map((nav) => nav.getAttribute("aria-label"));
    expect(names).toEqual([t("nav.landmark.tabs"), t("nav.landmark.menu")]);
    expect(new Set(names).size).toBe(2);
    if (locale === "en") return;
    expect(names).not.toContain(english("nav.landmark.tabs"));
    expect(names).not.toContain(english("nav.landmark.menu"));
  });
});
