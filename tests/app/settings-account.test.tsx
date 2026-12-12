/**
 * @vitest-environment jsdom
 */
/**
 * Settings, the Account section: change the password, log out of every device, delete the
 * account, in that order, and logging out everywhere names the member whose page it is. A
 * form of it pressed before the page had loaded brings the member back with a word about it.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({ id: "member-1", emailVerifiedAt: new Date(0) }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/profile/settings",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return { getTranslator: async () => ({ t: createTranslator("en"), locale: "en" }) };
});
vi.mock("@/lib/i18n/rite-cookie", () => ({ getChurchCookieValue: async () => "roman" }));
vi.mock("@/lib/i18n/theme-cookie", () => ({ getThemeCookieValue: async () => "light" }));
vi.mock("@/lib/calendar/preference", () => ({ calendarChoiceFor: async () => null }));
vi.mock("@/lib/data/profile", () => ({ getProfileForUser: async () => null }));

import SettingsPage from "@/app/profile/settings/page";

async function showSettings(searchParams: { notice?: string | string[] } = {}) {
  render(await SettingsPage({ searchParams: Promise.resolve(searchParams) }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings, the Account section", () => {
  it("changes the password, logs out of every device, or deletes the account, in that order", async () => {
    await showSettings();
    const account = screen.getByRole("region", { name: "Account" });
    expect(
      within(account)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Change password", "Log out of every device", "Delete account"]);
  });

  it("has a heading that takes the focus, for the links that open Settings at it", async () => {
    await showSettings();
    const heading = screen.getByRole("heading", { level: 2, name: "Account" });
    expect(heading.id).toBe("account-heading");
    // What Next's router does with the element an address names.
    heading.focus();
    expect(heading).toHaveFocus();
    // Reached by those links alone: it is no stop for the Tab key.
    expect(heading).toHaveAttribute("tabindex", "-1");
    for (const page of ["agreement/accept/page.tsx", "account-deletion/page.tsx"]) {
      const source = readFileSync(join(process.cwd(), "src/app", page), "utf8");
      expect(source, page).toContain(`/profile/settings#${heading.id}`);
    }
  });

  it("asks for this member's own account to be logged out everywhere", async () => {
    const sent = vi.fn((_to: string, _init: RequestInit) => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", sent);
    const user = userEvent.setup();
    await showSettings();
    await user.click(screen.getByRole("button", { name: "Log out of every device" }));
    const dialog = screen.getByRole("dialog", { name: "Log out of every device?" });
    expect(dialog).toHaveAccessibleDescription(
      "You will be logged out in this browser too. To log in again, you will need your email address and password.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Log out of every device" }));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    const [to, init] = sent.mock.calls[0]!;
    expect(to).toBe("/api/account/logout-all");
    expect(init).toMatchObject({ method: "POST", body: JSON.stringify({ account: "member-1" }) });
  });

  it("says that nothing was changed by a form pressed before the page had loaded", async () => {
    await showSettings({ notice: "not_ready" });
    const notice = screen.getByText(
      "This page had not finished loading, so nothing was changed. Please try again.",
    );
    expect(notice).toHaveFocus();
  });

  it.each([undefined, "", "constructor", ["not_ready", "x"]])(
    "says nothing of it for ?notice=%s",
    async (notice) => {
      await showSettings({ notice });
      expect(screen.queryByText(/had not finished loading/)).toBeNull();
      expect(document.body).toHaveFocus();
    },
  );
});
