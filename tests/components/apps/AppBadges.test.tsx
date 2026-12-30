/**
 * @vitest-environment jsdom
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { AppBadges } from "@/components/apps/AppBadges";
import { createTranslator } from "@/lib/i18n/translator";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

afterEach(cleanup);

describe("the app badges", () => {
  it("are two links, the App Store first, each named in whole", () => {
    render(<AppBadges t={createTranslator("en")} />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => [l.getAttribute("aria-label"), l.getAttribute("href")])).toEqual([
      ["Download on the App Store", "/download/ios"],
      ["Get it on Google Play", "/download/android"],
    ]);
  });

  it.each([...SUPPORTED_LOCALES])("%s: every word shown is in the link's name", (locale) => {
    const t = createTranslator(locale);
    render(<AppBadges t={t} />);
    for (const link of screen.getAllByRole("link")) {
      const name = link.getAttribute("aria-label")!;
      for (const words of link.querySelectorAll(".vf-app-badge-words > span")) {
        expect(name).toContain(words.textContent);
      }
      expect(name).not.toMatch(/^appBadges\./);
    }
  });

  it("stand in two places only: the end of Home and the end of Profile", () => {
    const users: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (/\.tsx$/.test(entry.name) && /<AppBadges\b/.test(readFileSync(file, "utf8"))) {
          users.push(file);
        }
      }
    };
    walk("src");
    expect(users.sort()).toEqual(["src/app/page.tsx", "src/app/profile/page.tsx"]);
    expect(readFileSync("src/app/page.tsx", "utf8")).toMatch(
      /<HomeMission t=\{t\} \/>\s*<AppBadges t=\{t\} \/>\s*<\/div>/,
    );
  });
});
