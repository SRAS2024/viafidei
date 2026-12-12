/**
 * Events a browser reports (source "client": the admin pages' tamper detector) cannot be
 * confirmed by the server. Before 2026-12-05 anyone could post them, a new `route` on
 * every post passed the 5-minute dedup, and each one emailed the administrator. These
 * tests pin what holds now, whoever sends them:
 *
 *   * they are deduplicated by kind alone (the route is the browser's word);
 *   * their emails share one site-wide hourly allowance, and past it the event is still
 *     recorded but not mailed;
 *   * a Breach-classified one never carries a ban link;
 *   * server-seen events are unchanged (route still part of the key, no allowance).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

const sendSuspiciousActivityAlertMock = vi.fn().mockResolvedValue({ ok: true, delivery: "sent" });
const sendSecurityBreachAlertMock = vi.fn().mockResolvedValue({ ok: true, delivery: "sent" });
vi.mock("@/lib/email", () => ({
  sendSuspiciousActivityAlert: sendSuspiciousActivityAlertMock,
  sendSecurityBreachAlert: sendSecurityBreachAlertMock,
  readAdminEmail: vi.fn().mockReturnValue("admin@example.com"),
}));

const rateLimitMock = vi.fn();
vi.mock("@/lib/security/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/rate-limit")>(
    "@/lib/security/rate-limit",
  );
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimitMock(...args) };
});

import {
  _resetSecurityEventDedupForTests,
  reportSecurityBreach,
  reportSuspiciousActivity,
} from "@/lib/security/security-events";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

function allowance(ok: boolean) {
  rateLimitMock.mockResolvedValue({ ok, remaining: ok ? 1 : 0, resetAt: Date.now() + 3_600_000 });
}

beforeEach(() => {
  resetPrismaMock();
  _resetSecurityEventDedupForTests();
  sendSuspiciousActivityAlertMock.mockClear();
  sendSecurityBreachAlertMock.mockClear();
  rateLimitMock.mockReset();
  allowance(true);
  process.env.SESSION_SECRET = "test-session-secret-must-be-32-chars-long";
  prismaMock.securityEvent.create.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => ({
      id: `evt_${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date(),
      ...data,
    }),
  );
  prismaMock.securityEvent.update.mockResolvedValue({});
  prismaMock.errorLog.create.mockResolvedValue({});
});

const clientEvent = (route: string) => ({
  kind: "client_dom_tamper",
  summary: "Unexpected mutation of the admin chrome was detected.",
  ipAddress: "203.0.113.5",
  route,
  deviceCredential: "admin-browser-device",
  source: "client" as const,
});

describe("a browser's reports", () => {
  it("are deduplicated by kind, so a new route on every report sends one email", async () => {
    for (let i = 0; i < 25; i += 1) {
      await reportSuspiciousActivity(clientEvent(`/x-${i}`));
    }
    expect(sendSuspiciousActivityAlertMock).toHaveBeenCalledTimes(1);
    expect(prismaMock.securityEvent.create).toHaveBeenCalledTimes(1);
  });

  it("take each email from the site-wide hourly allowance", async () => {
    await reportSuspiciousActivity(clientEvent("/admin"));
    expect(rateLimitMock).toHaveBeenCalledWith(
      "security-alerts:client",
      RATE_POLICIES.clientSecurityAlerts,
    );
    expect(RATE_POLICIES.clientSecurityAlerts.max).toBeLessThanOrEqual(5);
    expect(RATE_POLICIES.clientSecurityAlerts.windowMs).toBe(60 * 60_000);
  });

  it("are still recorded once the allowance is used, but not mailed", async () => {
    allowance(false);
    await reportSuspiciousActivity(clientEvent("/admin"));
    expect(prismaMock.securityEvent.create).toHaveBeenCalledTimes(1);
    expect(sendSuspiciousActivityAlertMock).not.toHaveBeenCalled();
  });

  it("are not mailed when the allowance cannot be read", async () => {
    rateLimitMock.mockRejectedValue(new Error("database down"));
    await reportSuspiciousActivity(clientEvent("/admin"));
    expect(prismaMock.securityEvent.create).toHaveBeenCalledTimes(1);
    expect(sendSuspiciousActivityAlertMock).not.toHaveBeenCalled();
  });

  it("never carry a ban link, even classified as a Breach with a device credential", async () => {
    await reportSecurityBreach(clientEvent("/admin"));
    expect(sendSecurityBreachAlertMock).toHaveBeenCalledTimes(1);
    const sent = sendSecurityBreachAlertMock.mock.calls[0]![0] as { banDeviceUrl?: string };
    expect(sent.banDeviceUrl).toBeUndefined();
  });
});

describe("events the server itself saw are unchanged", () => {
  it("still dedupe per route, take nothing from the allowance, and keep the ban link", async () => {
    const serverEvent = (route: string) => ({
      kind: "csrf_violation",
      summary: "CSRF check failed",
      ipAddress: "203.0.113.5",
      route,
      deviceCredential: "attacker-device",
    });
    await reportSecurityBreach(serverEvent("/api/admin/users"));
    await reportSecurityBreach(serverEvent("/api/admin/media"));
    expect(sendSecurityBreachAlertMock).toHaveBeenCalledTimes(2);
    expect(rateLimitMock).not.toHaveBeenCalled();
    const sent = sendSecurityBreachAlertMock.mock.calls[0]![0] as { banDeviceUrl?: string };
    expect(sent.banDeviceUrl).toMatch(/\/api\/security\/ban-device\//);
  });
});

// The site-wide wrong-password alarm (src/lib/auth/login-guard.ts) can be raised every 15
// minutes through a long credential-stuffing run; it names an allowance of its own.
describe("server events that name an allowance of their own", () => {
  const alarm = () => ({
    kind: "member_sign_in_failures_site_wide",
    summary: "50 wrong passwords at member accounts across the site within 15 minutes.",
    route: "/api/auth/login",
    emailAllowance: { key: "security-alerts:login-site", policy: "loginSiteAlarmEmails" as const },
  });

  it("take each email from that allowance", async () => {
    await reportSuspiciousActivity(alarm());
    expect(rateLimitMock).toHaveBeenCalledWith(
      "security-alerts:login-site",
      RATE_POLICIES.loginSiteAlarmEmails,
    );
    expect(sendSuspiciousActivityAlertMock).toHaveBeenCalledTimes(1);
  });

  it("are still recorded once it is used, but not mailed", async () => {
    allowance(false);
    await reportSuspiciousActivity(alarm());
    expect(prismaMock.securityEvent.create).toHaveBeenCalledTimes(1);
    expect(sendSuspiciousActivityAlertMock).not.toHaveBeenCalled();
  });
});

// A warning allowed once a day was lost for the whole day when its one email failed: the
// allowance was spent, and nobody had been told.
describe("the allowance of an email that did not go out", () => {
  const ALLOWANCE = { key: "security-alerts:new-accounts:1", policy: "newAccountsAlarmEmails" };
  const warning = () => ({
    kind: "many_new_accounts_in_a_day",
    summary: "At least 100 new accounts were made within 24 hours.",
    emailAllowance: ALLOWANCE as { key: string; policy: "newAccountsAlarmEmails" },
  });
  const givenBack = () =>
    prismaMock.rateLimitBucket.updateMany.mock.calls.map(
      ([args]) => (args as { where: { bucketKey: string } }).where.bucketKey,
    );

  it.each([
    ["the email service refused it", async () => ({ ok: false, reason: "delivery_failed" })],
    ["the email service could not be reached", async () => Promise.reject(new Error("no route"))],
    ["no email service is set up", async () => ({ ok: true, delivery: "skipped" })],
  ])("goes back when %s", async (_name, send) => {
    sendSuspiciousActivityAlertMock.mockImplementationOnce(send);
    await reportSuspiciousActivity(warning());
    expect(givenBack()).toEqual([ALLOWANCE.key]);

    sendSecurityBreachAlertMock.mockImplementationOnce(send);
    await reportSecurityBreach(warning());
    expect(givenBack()).toEqual([ALLOWANCE.key, ALLOWANCE.key]);

    sendSuspiciousActivityAlertMock.mockImplementationOnce(send);
    await reportSuspiciousActivity(clientEvent("/admin"));
    expect(givenBack().at(-1)).toBe("security-alerts:client");
    // The event is recorded each time, and nothing says that it was mailed.
    expect(prismaMock.securityEvent.create).toHaveBeenCalledTimes(3);
    expect(prismaMock.securityEvent.update).not.toHaveBeenCalled();
  });

  it("is kept once the email is sent, and an event without one gives nothing back", async () => {
    await reportSuspiciousActivity(warning());
    expect(sendSuspiciousActivityAlertMock).toHaveBeenCalledTimes(1);
    sendSuspiciousActivityAlertMock.mockResolvedValueOnce({ ok: false, reason: "delivery_failed" });
    await reportSuspiciousActivity({ kind: "csrf_violation", summary: "CSRF check failed" });
    expect(sendSuspiciousActivityAlertMock).toHaveBeenCalledTimes(2);
    expect(givenBack()).toEqual([]);
  });

  it("is not given back when it was full and nothing was sent", async () => {
    allowance(false);
    await reportSuspiciousActivity(warning());
    expect(sendSuspiciousActivityAlertMock).not.toHaveBeenCalled();
    expect(givenBack()).toEqual([]);
  });
});
