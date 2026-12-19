/**
 * @vitest-environment jsdom
 */
/**
 * The sacraments a member has received, under their name on /profile: one centred line of
 * the owner's drawings in their gold-ringed medallions, in the Catechism's order, heard as
 * one line ("Sacraments: Baptism, Confirmation") and nothing for a member with none. Then the
 * page itself: the line sits right under the name.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { afterEach, describe, expect, it, vi } from "vitest";

const member = vi.hoisted(() => ({
  locale: "en" as "en" | "fr" | "zh",
  milestones: [] as { id: string; slug: string; tier: string; title: string }[],
}));
vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({
    id: "emma",
    email: "emma@example.com",
    firstName: "Emma",
    lastName: "Dawson",
    emailVerifiedAt: new Date("2026-11-01"),
  }),
}));
vi.mock("@/lib/legal/web-gate", () => ({ requireAgreementForPage: async () => ({}) }));
vi.mock("@/lib/legal/changes", () => ({
  changesToTell: async () => [],
  termsNoticeAccount: () => "emma",
}));
vi.mock("@/lib/db/client", () => ({
  prisma: {
    journalEntry: { count: async () => 0 },
    userSavedContent: { count: async () => 0 },
  },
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
    milestonesCount: member.milestones.length,
  }),
  getProfileForUser: async () => null,
  listBadgesForUser: async () =>
    member.milestones.map((m) => ({
      ...m,
      description: null,
      earnedAt: new Date("2026-12-01"),
      templateSlug: null,
    })),
}));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({ t: createTranslator(member.locale), locale: member.locale }),
  };
});
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/profile",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/_actions/auth", () => ({ logoutAction: async () => undefined }));
vi.mock("@/components/profile/ProfileAvatar", () => ({ ProfileAvatar: () => null }));
vi.mock("@/lib/observability/page-errors", () => ({ logPageError: vi.fn() }));

import ProfilePage from "@/app/profile/page";
import { SacramentLine } from "@/components/profile/SacramentLine";
import { receivedSacraments } from "@/lib/sacraments/received";

const m = (slug: string, tier = "SACRAMENT") => ({ id: `id-${slug}`, slug, tier, title: slug });

afterEach(() => {
  cleanup();
  member.locale = "en";
  member.milestones = [];
});

describe("SacramentLine", () => {
  const line = (slugs: string[], names: string[], locale = "en", label = "Sacraments") =>
    render(
      <SacramentLine
        received={receivedSacraments(slugs.map((slug) => m(slug)))}
        names={names}
        label={label}
        locale={locale}
      />,
    );

  it("is heard as one line, and its drawings are seen only", async () => {
    const { container } = line(
      ["baptism", "confirmation", "holy-orders-priest"],
      ["Baptism", "Confirmation", "Holy Orders: Priest"],
    );
    const paragraph = container.querySelector("p.vf-sacrament-line")!;
    expect(paragraph.textContent).toBe("Sacraments: Baptism, Confirmation, Holy Orders: Priest");
    const medallions = [...paragraph.querySelectorAll(".vf-medallion")];
    expect(medallions.map((el) => el.getAttribute("aria-hidden"))).toEqual([
      "true",
      "true",
      "true",
    ]);
    expect(medallions.map((el) => el.getAttribute("title"))).toEqual([
      "Baptism",
      "Confirmation",
      "Holy Orders: Priest",
    ]);
    const images = [...paragraph.querySelectorAll("img")];
    expect(images.map((img) => img.getAttribute("src"))).toEqual([
      "/sacrament-medallions/baptism-48.webp",
      "/sacrament-medallions/confirmation-48.webp",
      "/sacrament-medallions/priest-48.webp",
    ]);
    expect(images.every((img) => img.getAttribute("alt") === "")).toBe(true);
    expect(images[0]).toHaveAttribute("sizes", "1.5rem");
    expect(screen.queryAllByRole("img")).toEqual([]);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("joins the names as each language does", () => {
    const { container, unmount } = line(
      ["baptism", "confirmation"],
      ["洗礼", "坚振"],
      "zh",
      "圣事",
    );
    expect(container.textContent).toBe("圣事：洗礼，坚振");
    unmount();
    const fr = line(["baptism"], ["Baptême"], "fr", "Sacrements");
    expect(fr.container.textContent).toBe("Sacrements\u00a0: Baptême");
  });

  it("draws nothing for a member who has recorded none", () => {
    const { container } = line([], []);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("a medallion's look", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const rule = (selector: string) => {
    const at = css.indexOf(`\n  ${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  };

  it("is round and black with a thin liturgical-gold ring, the line's 24px growing with the text", () => {
    const medallion = rule(".vf-medallion");
    expect(medallion).toMatch(/border: 1px solid var\(--eucharist-gold\);/);
    expect(medallion).toMatch(/border-radius: 50%;/);
    expect(medallion).toMatch(/background: #000000;/);
    expect(medallion).toMatch(/width: 1\.5rem;/);
    // The same gold on the paper and on the charcoal.
    expect(css.match(/--eucharist-gold: #b68d40;/g)).toHaveLength(2);
    expect(rule(".vf-sacrament-line")).toMatch(/justify-content: center;/);
  });
});

describe("the profile page", () => {
  it("shows the sacraments received right under the name, the highest order of Holy Orders", async () => {
    member.milestones = [
      m("holy-orders-deacon"),
      m("matrimony"),
      m("retreat", "SPIRITUAL"),
      m("holy-orders-bishop"),
      m("baptism"),
    ];
    render(await ProfilePage());
    const name = screen.getByRole("heading", { level: 1, name: "Emma Dawson" });
    const next = name.nextElementSibling!;
    expect(next).toHaveClass("vf-sacrament-line");
    expect(next.textContent).toBe("Sacraments: Baptism, Holy Orders: Bishop, Matrimony");
    expect(next.nextElementSibling).toHaveTextContent("emma@example.com");
  });

  it("leaves the name and the email together when none is recorded", async () => {
    member.milestones = [m("retreat", "SPIRITUAL")];
    render(await ProfilePage());
    const name = screen.getByRole("heading", { level: 1, name: "Emma Dawson" });
    expect(name.nextElementSibling).toHaveTextContent("emma@example.com");
    expect(document.querySelector(".vf-sacrament-line")).toBeNull();
  });

  it("speaks the reader's language: zh", async () => {
    member.locale = "zh";
    member.milestones = [m("first-communion"), m("reconciliation")];
    render(await ProfilePage());
    expect(document.querySelector(".vf-sacrament-line")!.textContent).toBe(
      "圣事：初领圣体，初办告解",
    );
  });
});
