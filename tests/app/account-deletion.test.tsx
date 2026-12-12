/**
 * @vitest-environment jsdom
 */
/**
 * /account-deletion, the public page that explains how to delete an account, and where the
 * browser lands once one has been. "Your account has been deleted." was then a live region
 * that was on the page from its first moment, which says nothing, under a title and a main
 * heading that still read "Delete your Via Fidei account".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const here = vi.hoisted(() => ({ locale: "en", loggedIn: false }));
vi.mock("@/lib/auth", () => ({
  requireUser: async () => {
    if (!here.loggedIn) throw new Error("not logged in");
    return { id: "member-1" };
  },
}));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator: translator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({
      t: translator(here.locale as Locale),
      locale: here.locale,
    }),
  };
});

import AccountDeletionPage, { generateMetadata } from "@/app/account-deletion/page";

const EN = createTranslator("en");

async function open(searchParams: Record<string, string | string[]> = {}) {
  const props = { searchParams: Promise.resolve(searchParams) };
  render(await AccountDeletionPage(props));
  return generateMetadata(props);
}

afterEach(() => {
  cleanup();
  here.locale = "en";
  here.loggedIn = false;
});

describe("/account-deletion after an account was deleted", () => {
  it("says so by focus, under a title and a heading that say it too", async () => {
    const metadata = await open({ deleted: "1" });
    expect(
      screen.getByText("Your account has been deleted. Thank you for praying with Via Fidei."),
    ).toHaveFocus();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(metadata.title).toBe("Account deleted");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Account deleted$/);
  });

  it("explains no more how to do it, and still says what is kept", async () => {
    const metadata = await open({ deleted: "1" });
    for (const key of [
      "account.deletion.title",
      "account.deletion.lede",
      "account.deletion.howHeading",
      "account.deletion.webSteps",
      "account.deletion.when",
    ]) {
      expect(screen.queryByText(EN(key))).not.toBeInTheDocument();
    }
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(metadata.description).toBeUndefined();
    expect(screen.getByText(EN("account.deletion.kept"))).toBeInTheDocument();
  });

  it.each(SUPPORTED_LOCALES)("has its own title in %s", async (locale) => {
    here.locale = locale;
    const t = createTranslator(locale);
    const { title } = await open({ deleted: "1" });
    expect(title).toBe(t("account.deletion.doneTitle"));
    expect(title).not.toBe(t("account.deletion.title"));
    expect(screen.getByText(t("account.deletion.done"))).toHaveFocus();
  });
});

describe("/account-deletion for everybody else", () => {
  it("explains how to delete an account, to a visitor", async () => {
    const metadata = await open();
    expect(metadata.title).toBe("Delete your Via Fidei account");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Delete your Via Fidei account",
    );
    expect(screen.getByRole("heading", { name: "How to delete it" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: EN("account.deletion.signInCta") })).toHaveAttribute(
      "href",
      "/login?next=/profile/settings",
    );
    expect(document.body).toHaveFocus();
  });

  // The address stays in the browser's history; the next account is not gone.
  it("says nothing of a deletion to a member who is logged in", async () => {
    here.loggedIn = true;
    const metadata = await open({ deleted: "1" });
    expect(metadata.title).toBe("Delete your Via Fidei account");
    expect(screen.queryByText(EN("account.deletion.done"))).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: EN("account.deletion.signedInCta") })).toHaveAttribute(
      "href",
      "/profile/settings#account-heading",
    );
  });
});
