/**
 * @vitest-environment jsdom
 */
/**
 * Settings, the Account section: change the password, log out of every device, delete the
 * account, in that order, and logging out everywhere names the member whose page it is.
 */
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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings, the Account section", () => {
  it("changes the password, logs out of every device, or deletes the account, in that order", async () => {
    render(await SettingsPage());
    const account = screen.getByRole("region", { name: "Account" });
    expect(
      within(account)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Change password", "Log out of every device", "Delete account"]);
  });

  it("asks for this member's own account to be logged out everywhere", async () => {
    const sent = vi.fn((_to: string, _init: RequestInit) => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", sent);
    const user = userEvent.setup();
    render(await SettingsPage());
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
});
