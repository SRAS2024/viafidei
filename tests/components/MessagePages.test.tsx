/**
 * @vitest-environment jsdom
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { ErrorPageLabelsProvider, type ErrorPageLabels } from "@/components/layout/ErrorPageLabels";
import { createTranslator } from "@/lib/i18n/translator";

vi.mock("@/lib/i18n/server", () => ({
  getTranslator: async () => ({ t: createTranslator("en") }),
}));

import RootError from "@/app/error";
import NotFound from "@/app/not-found";
import PrayersError from "@/app/prayers/error";
import PrayerNotFound from "@/app/prayers/[slug]/not-found";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the site's message pages", () => {
  it("names a missing page in a heading and offers the way home", async () => {
    render(await NotFound());
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return home" })).toHaveAttribute("href", "/");
  });

  it("offers the way back to a collection, its arrow silent to a screen reader", async () => {
    render(await PrayerNotFound());
    expect(screen.getByRole("heading", { level: 1, name: "Prayer not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Prayers" })).toHaveAttribute(
      "href",
      "/prayers",
    );
  });

  it("offers a retry and the way home when something has gone wrong", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reset = vi.fn();
    const error = Object.assign(new Error("boom"), { digest: "abc123" });
    render(<RootError error={error} reset={reset} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Something went wrong");
    expect(screen.getByText("Reference: abc123")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("says what has gone wrong in the reader's language, on the site's page and a section's", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const t = createTranslator("ko");
    const labels: ErrorPageLabels = {
      title: t("errorPage.title"),
      body: t("errorPage.body"),
      tryAgain: t("parishes.locate.tryAgain"),
      home: t("nav.home"),
      reference: t("errorPage.reference"),
    };
    const error = Object.assign(new Error("boom"), { digest: "abc123" });
    for (const Page of [RootError, PrayersError]) {
      const { container } = render(
        <ErrorPageLabelsProvider labels={labels}>
          <Page error={error} reset={() => {}} />
        </ErrorPageLabelsProvider>,
      );
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(labels.title);
      expect(screen.getByRole("button", { name: labels.tryAgain })).toBeInTheDocument();
      expect(container.textContent).toContain(labels.body);
      expect(container.textContent).toContain(labels.reference.replace("{code}", "abc123"));
      expect(container.textContent!.replace("abc123", "")).not.toMatch(/[a-z]{3,}/i);
      cleanup();
    }
  });

  it("has no words of its own in any section's error page", () => {
    const app = join(process.cwd(), "src/app");
    // Admin's is for the one person who runs the site, in English.
    const files = readdirSync(app, { recursive: true, encoding: "utf8" }).filter(
      (file) => /(^|\/)error\.tsx$/.test(file) && !file.startsWith("admin/"),
    );
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) {
      const source = readFileSync(join(app, file), "utf8");
      expect(source, file).toMatch(/<RouteError \{\.\.\.props\} \/>|useErrorPageLabels\(\)/);
    }
  });
});
