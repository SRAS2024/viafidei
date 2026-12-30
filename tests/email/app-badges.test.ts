import { existsSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

const sent = vi.hoisted(() => [] as Array<{ htmlBody?: string; textBody: string }>);
vi.mock("@/lib/email/resend", () => ({
  isEmailConfigured: () => true,
  sendTransactionalEmail: async (email: { htmlBody?: string; textBody: string }) => {
    sent.push(email);
    return { ok: true, delivery: "sent" };
  },
}));

import { showAppBadges } from "@/lib/email/app-badges";
import { renderAdminEmail } from "@/lib/email/admin-templates";
import { appBadgesFor, escapeHtml } from "@/lib/email/layout";
import {
  sendEmailVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
} from "@/lib/email/send";
import { renderThankYouEmail } from "@/lib/email/thank-you";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

/**
 * The store badges close an email to a member only while that member has never signed in to
 * an app (owner, 2026-12-29), and never an admin email.
 */

const site = "https://etviafidei.com";
const expiresAt = new Date("2027-01-01T00:00:00Z");
const account = (firstAppSignInAt: Date | null, appSessions: Array<{ id: string }> = []) =>
  prismaMock.user.findUnique.mockResolvedValue({ firstAppSignInAt, appSessions });

beforeEach(() => {
  resetPrismaMock();
  sent.length = 0;
});

describe("who is shown the badges", () => {
  it("a member who has never signed in to an app", async () => {
    account(null);
    expect(await showAppBadges({ userId: "u1" })).toBe(true);
  });

  it("nobody who has, even when only the signed-in app says so", async () => {
    account(expiresAt);
    expect(await showAppBadges({ userId: "u1" })).toBe(false);
    account(null, [{ id: "a1" }]);
    expect(await showAppBadges({ userId: "u1" })).toBe(false);
  });

  it("an address follows the account that has it, however it was typed", async () => {
    account(expiresAt);
    expect(await showAppBadges({ email: " Emma@Example.com " })).toBe(false);
    expect(prismaMock.user.findUnique.mock.calls[0]![0].where).toEqual({
      email: "emma@example.com",
    });
    prismaMock.user.findUnique.mockResolvedValue(null);
    expect(await showAppBadges({ email: "nobody@example.com" })).toBe(true);
    // An account that is gone is nobody to write to.
    expect(await showAppBadges({ userId: "gone" })).toBe(false);
  });

  it("nobody when the database cannot say", async () => {
    prismaMock.user.findUnique.mockRejectedValue(new Error("down"));
    expect(await showAppBadges({ userId: "u1" })).toBe(false);
  });
});

function expectBadges(email: { htmlBody?: string; textBody: string }, locale: string) {
  const html = email.htmlBody!;
  const words = DICTIONARIES[locale as "en"]!;
  const [ios, android] = appBadgesFor(locale, site);
  expect(ios!.label).toBe(words["appBadges.appStore"]);
  expect(android!.label).toBe(words["appBadges.googlePlay"]);
  for (const badge of [ios!, android!]) {
    expect(html).toContain(`<a href="${badge.url}" target="_blank"`);
    expect(html).toContain(
      `<img src="${badge.image}" width="${badge.width}" height="${badge.height}" alt="${escapeHtml(badge.label)}"`,
    );
    expect(email.textBody).toContain(`${badge.label}: ${badge.url}`);
  }
  expect(html.indexOf(ios!.url)).toBeLessThan(html.indexOf(android!.url));
  // The last thing in the letter, before the foot of the sheet.
  expect(html.indexOf(android!.url)).toBeLessThan(html.indexOf("https://etviafidei.com/give"));
}

function expectNone(email: { htmlBody?: string; textBody: string }) {
  expect(email.htmlBody).not.toContain("/email/badges/");
  expect(email.htmlBody).not.toContain("/download/");
  expect(email.textBody).not.toContain("/download/");
}

const counts = Object.fromEntries(
  [
    "prayers",
    "litanies",
    "devotions",
    "novenas",
    "saints",
    "apparitions",
    "marianTitles",
    "doctors",
    "popes",
    "parishes",
    "spiritualLife",
    "guides",
    "liturgy",
    "rites",
    "history",
    "churchDocuments",
  ].map((key) => [key, 1]),
) as Parameters<typeof renderThankYouEmail>[0]["counts"];

describe("every email to a member", () => {
  const user = (language: string) => ({
    id: "u1",
    email: "emma@example.com",
    firstName: "Emma",
    lastName: "Dawson",
    language,
  });
  const senders = {
    welcome: (language: string) =>
      sendWelcomeEmail({ user: user(language), token: "t", code: "042917", expiresAt }),
    "password reset": (language: string) =>
      sendPasswordResetEmail({ user: user(language), token: "t", expiresAt }),
    verification: (language: string) =>
      sendEmailVerificationEmail({ user: user(language), token: "t", code: "042917", expiresAt }),
  };

  it.each(Object.keys(senders) as Array<keyof typeof senders>)(
    "%s: with them for a member of the website, without for a member of the app",
    async (flow) => {
      for (const locale of SUPPORTED_LOCALES) {
        account(null);
        await senders[flow](locale);
        const html = sent.at(-1)!.htmlBody!;
        const words = DICTIONARIES[locale]!;
        expect(html, locale).toContain(`alt="${escapeHtml(words["appBadges.appStore"]!)}"`);
        expect(html, locale).toContain(`alt="${escapeHtml(words["appBadges.googlePlay"]!)}"`);
        expect(html, locale).toContain(`/email/badges/ios.${locale}.png`);
        account(expiresAt);
        await senders[flow](locale);
        expectNone(sent.at(-1)!);
      }
    },
  );

  it.each([...SUPPORTED_LOCALES])("the thank-you letter in %s, by the same answer", (locale) => {
    const letter = { language: locale, counts, siteUrl: site };
    expectBadges(renderThankYouEmail({ ...letter, appBadges: true }), locale);
    expectNone(renderThankYouEmail({ ...letter, appBadges: false }));
    expectNone(renderThankYouEmail(letter));
  });
});

describe("the pictures", () => {
  it.each([...SUPPORTED_LOCALES])("are drawn for %s at three times their size", (locale) => {
    for (const badge of appBadgesFor(locale, site)) {
      const file = `public${badge.image.slice(site.length)}`;
      expect(existsSync(file), file).toBe(true);
      const png = readFileSync(file);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual([
        badge.width * 3,
        badge.height * 3,
      ]);
    }
  });
});

describe("admin emails", () => {
  it("never carry them", () => {
    const email = renderAdminEmail({
      subject: "Report",
      heading: "Report",
      intro: "The month.",
      sections: [],
      siteUrl: site,
    } as unknown as Parameters<typeof renderAdminEmail>[0]);
    expectNone(email);
  });
});
