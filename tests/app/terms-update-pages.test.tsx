/**
 * @vitest-environment jsdom
 */
/**
 * How a member meets an update of the Terms & Conditions on the website, on a simulated
 * day: a material version sends them to the acceptance page, which says what changed first
 * and asks with the one box; a later non-material one only shows a notice on Profile. The
 * pages are the real ones, with the real standing rules, over simulated versions.
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AgreementDay } from "../helpers/agreement-versions";

const day = vi.hoisted(() => ({ versions: [], acceptances: [], broken: [] }) as AgreementDay);
vi.mock("@/lib/legal/agreement", async (importOriginal) =>
  (await import("../helpers/agreement-versions")).simulatedAgreement(
    await importOriginal<typeof import("@/lib/legal/agreement")>(),
    day,
  ),
);
vi.mock("@/lib/db/client", async () => ({
  prisma: {
    ...(await import("../helpers/agreement-versions")).agreementDb(day),
    journalEntry: { count: async () => 0 },
    userSavedContent: { count: async () => 0 },
  },
}));

const member = vi.hoisted(() => ({ signedIn: true, locale: "en" as "en" | "de" | "ko" }));
vi.mock("@/lib/auth", () => ({
  requireUser: async () =>
    member.signedIn
      ? {
          id: "emma",
          email: "emma@example.com",
          firstName: "Emma",
          lastName: "Dawson",
          emailVerifiedAt: new Date("2026-11-01"),
        }
      : null,
}));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({ t: createTranslator(member.locale), locale: member.locale }),
  };
});
class Redirected extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/profile",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/data/profile", () => ({
  getProfileCounts: async () => ({
    journalCount: 0,
    prayersSaved: 0,
    saintsSaved: 0,
    apparitionsSaved: 0,
    devotionsSaved: 0,
    goalsCount: 0,
    completedGoalsCount: 0,
    milestonesCount: 0,
  }),
  getProfileForUser: async () => null,
  listBadgesForUser: async () => [],
}));
vi.mock("@/app/_actions/auth", () => ({ logoutAction: async () => undefined }));
vi.mock("@/components/profile/ProfileAvatar", () => ({ ProfileAvatar: () => null }));
vi.mock("@/lib/observability/page-errors", () => ({ logPageError: vi.fn() }));
vi.mock("@/lib/observability", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import AgreementAcceptPage, {
  generateMetadata as acceptMetadata,
} from "@/app/agreement/accept/page";
import ProfilePage from "@/app/profile/page";
import { createTranslator } from "@/lib/i18n/translator";
import { termsNoticeAccount } from "@/lib/legal/changes";
import { forgetTermsToldSinceLoad, TERMS_READ_STORAGE_KEY } from "@/lib/legal/terms-notice-store";

const FIRST = { version: "2026-12-04", material: true, summary: null };
const LABELS = { version: "2026-12-06", material: false, summary: "The exact labels are used." };
const ASKED = {
  version: "2026-12-12",
  material: true,
  summary: {
    en: "Agreeing is now also agreeing to the Privacy Policy.",
    de: "Die Zustimmung gilt nun auch für die Datenschutzerklärung.",
    ko: "이제 개인정보 처리방침에도 동의하게 됩니다.",
  },
};
const SMALL = {
  version: "2027-02-01",
  material: false,
  summary: { en: "A new support address.", de: "Eine neue Adresse.", ko: "새 문의 주소입니다." },
};

const agreedTo = (version: string) => {
  day.acceptances = [{ userId: "emma", version, platform: "web" }];
};

async function showAcceptance(params: { next?: string; error?: string } = {}) {
  return render(await AgreementAcceptPage({ searchParams: Promise.resolve(params) }));
}

/** Where a page sends the reader instead of showing itself. */
async function sentTo(page: Promise<unknown>): Promise<string> {
  const error = await page.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(Redirected);
  return (error as Error).message;
}

const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  day.versions = [FIRST, LABELS, ASKED];
  day.acceptances = [];
  day.broken = [];
  member.signedIn = true;
  member.locale = "en";
  window.localStorage.clear();
  forgetTermsToldSinceLoad();
});

afterEach(() => cleanup());

describe("the acceptance page, after a material version", () => {
  it("says what changed first, then asks with one box, Continue, and the two ways out", async () => {
    agreedTo("2026-12-06");
    const { container } = await showAcceptance({ next: "/profile/favorites" });
    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveTextContent("The Terms & Conditions were updated");
    const changed = screen.getByRole("region", { name: "What changed" });
    expect(within(changed).getByRole("heading", { level: 2 })).toHaveTextContent("What changed");
    expect(changed).toHaveTextContent("Agreeing is now also agreeing to the Privacy Policy.");
    const box = screen.getByRole("checkbox", { name: "I Agree with Terms & Conditions" });
    expect(screen.getAllByRole("checkbox")).toEqual([box]);
    expect(box).not.toBeChecked();
    const go = screen.getByRole("button", { name: "Continue" });
    const out = screen.getByRole("button", { name: "Log out" });
    const remove = screen.getByRole("link", { name: "Delete my account instead" });
    const order = [title, changed, box, go, out, remove];
    for (let i = 1; i < order.length; i++) expect(follows(order[i - 1]!, order[i]!)).toBe(true);
    expect(remove).toHaveAttribute("href", "/profile/settings#account-heading");
    expect(out.closest("form")).toHaveAttribute("action", "/api/auth/logout");
    // Nothing of the old screen: no lead, key points, second box or English note.
    expect(container.textContent).not.toMatch(
      /Via Fidei Agreement|arbitration|matter most|English text|I consent/,
    );
    expect(container.querySelector<HTMLInputElement>("input[name=next]")!.value).toBe(
      "/profile/favorites",
    );
    expect(container.querySelector<HTMLInputElement>("input[name=agreementVersion]")!.value).toBe(
      "2026-12-12",
    );
    expect((await axe(container)).violations).toEqual([]);
  });

  it("lists each version since the one they agreed to under its day", async () => {
    agreedTo("2026-12-04");
    await showAcceptance();
    const items = within(screen.getByRole("region", { name: "What changed" })).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.textContent)).toEqual([
      "December 12, 2026Agreeing is now also agreeing to the Privacy Policy.",
      "December 6, 2026The exact labels are used.",
    ]);
  });

  it.each(["de", "ko"] as const)("is all in the reader's language, in %s", async (locale) => {
    member.locale = locale;
    agreedTo("2026-12-06");
    await showAcceptance();
    const t = createTranslator(locale);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(t("terms.updatedTitle"));
    expect(screen.getByRole("region", { name: t("terms.changesHeading") })).toHaveTextContent(
      ASKED.summary[locale],
    );
    expect(
      screen.getByRole("checkbox", { name: t("terms.check").replace(/[[\]]/g, "") }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("common.continue") })).toBeInTheDocument();
    expect((await acceptMetadata()).title).toBe(t("terms.title"));
  });

  it("only asks a member who never agreed to any version, when there is nothing to tell", async () => {
    day.versions = [FIRST];
    const { container } = await showAcceptance();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Terms & Conditions");
    expect(container).toHaveTextContent(
      "To keep using your account, please agree to the Terms & Conditions.",
    );
    expect(screen.queryByRole("region", { name: "What changed" })).toBeNull();
    expect(screen.getByRole("checkbox")).toHaveAccessibleName("I Agree with Terms & Conditions");
  });

  it("goes straight on for a member who has agreed, and to log in for a visitor", async () => {
    agreedTo("2026-12-12");
    expect(
      await sentTo(AgreementAcceptPage({ searchParams: Promise.resolve({ next: "/prayers" }) })),
    ).toBe("/prayers");
    // And from there back here, and then to the very page they were on their way to.
    member.signedIn = false;
    const next = "/search?q=rosary&type=prayer";
    const login = new URL(
      await sentTo(AgreementAcceptPage({ searchParams: Promise.resolve({ next }) })),
      "http://localhost",
    );
    const here = new URL(login.searchParams.get("next")!, login);
    expect([login.pathname, here.pathname]).toEqual(["/login", "/agreement/accept"]);
    expect(here.searchParams.get("next")).toBe(next);
  });

  it("still opens, with the box, when the database cannot be read", async () => {
    day.broken = ["versions", "acceptances"];
    agreedTo("2026-12-06");
    await showAcceptance();
    expect(screen.getByRole("checkbox")).toHaveAccessibleName("I Agree with Terms & Conditions");
    expect(screen.getByRole("region", { name: "What changed" })).toHaveTextContent(
      "Agreeing is now also agreeing to the Privacy Policy.",
    );
  });
});

describe("Profile, after a later version that asks no one again", () => {
  beforeEach(() => {
    day.versions = [FIRST, LABELS, ASKED, SMALL];
  });

  const openProfile = async () => render(await ProfilePage());
  const notice = () =>
    screen.queryByRole("region", { name: createTranslator(member.locale)("terms.updatedTitle") });

  it("opens, and tells the member once what changed", async () => {
    agreedTo("2026-12-12");
    const { container } = await openProfile();
    await waitFor(() => expect(notice()).not.toBeNull());
    expect(notice()).toHaveTextContent("February 1, 2027");
    expect(notice()).toHaveTextContent("A new support address.");
    expect(within(notice()!).getByRole("link")).toHaveAttribute("href", "/terms");
    // No box and nothing to agree to.
    expect(screen.queryByRole("checkbox")).toBeNull();
    const heading = screen.getByRole("heading", { level: 1, name: "Emma Dawson" });
    expect(heading).toHaveAttribute("tabindex", "-1");
    expect((await axe(container)).violations).toEqual([]);

    within(notice()!).getByRole("button", { name: "OK" }).click();
    await waitFor(() => expect(notice()).toBeNull());
    expect(heading).toHaveFocus();
    expect(window.localStorage.getItem(TERMS_READ_STORAGE_KEY)).toBe(
      JSON.stringify([[termsNoticeAccount("emma"), "2027-02-01"]]),
    );
  });

  it.each(["de", "ko"] as const)("tells it in the reader's language, in %s", async (locale) => {
    member.locale = locale;
    agreedTo("2026-12-12");
    await openProfile();
    await waitFor(() => expect(notice()).not.toBeNull());
    expect(notice()).toHaveTextContent(SMALL.summary[locale]);
    const t = createTranslator(locale);
    expect(within(notice()!).getByRole("button")).toHaveAccessibleName(t("terms.notice.ok"));
    expect(within(notice()!).getByRole("link")).toHaveAccessibleName(t("terms.notice.read"));
  });

  it("has no place for a notice when the member agreed to the current version", async () => {
    agreedTo("2027-02-01");
    const { container } = await openProfile();
    expect(container.querySelector(".vf-terms-notice")).toBeNull();
  });

  it("sends a member who must agree again to the acceptance page instead", async () => {
    agreedTo("2026-12-06");
    expect(await sentTo(ProfilePage())).toBe("/agreement/accept?next=%2Fprofile");
  });

  it("opens without a notice when the member's standing cannot be read", async () => {
    day.broken = ["acceptances"];
    agreedTo("2026-12-12");
    const { container } = await openProfile();
    expect(screen.getByRole("heading", { level: 1, name: "Emma Dawson" })).toBeInTheDocument();
    expect(container.querySelector(".vf-terms-notice")).toBeNull();
  });
});
