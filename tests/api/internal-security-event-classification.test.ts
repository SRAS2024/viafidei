/**
 * /api/internal/security-event classification:
 *
 *   * Only a signed-in administrator's browser may report: anyone else
 *     gets 401, and nothing is rate-limited, recorded or mailed (a script
 *     could otherwise have the site email the administrator thousands of
 *     alerts an hour in its own words).
 *   * client_devtools_open is benign on its own — no email fires
 *     for an isolated event.
 *   * Sustained client tamper probing (more than 3
 *     client_devtools_open events from same IP+device within
 *     window) escalates to Suspicious Activity.
 *   * Reported manipulation (DOM tamper, state tamper, ...) is
 *     Suspicious Activity at once: the server cannot confirm a
 *     browser's word, so it is never a Security Breach.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reportSuspiciousActivityMock = vi.fn().mockResolvedValue(undefined);
const reportSecurityBreachMock = vi.fn().mockResolvedValue(undefined);
const rateLimitMock = vi
  .fn()
  .mockResolvedValue({ ok: true, remaining: 10, resetAt: Date.now() + 60_000 });
const evaluateAdminTrustMock = vi.fn();

vi.mock("@/lib/security/security-events", () => ({
  reportSecurityBreach: (...args: unknown[]) => reportSecurityBreachMock(...args),
  reportSuspiciousActivity: (...args: unknown[]) => reportSuspiciousActivityMock(...args),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => rateLimitMock(...args),
  RATE_POLICIES: {
    publicRead: { max: 100, windowMs: 60_000 },
    adminWrite: { max: 60, windowMs: 60_000 },
  },
}));
vi.mock("@/lib/security/admin-trust", () => ({
  evaluateAdminTrust: (...args: unknown[]) => evaluateAdminTrustMock(...args),
}));

import type { NextRequest } from "next/server";
import { _resetTamperCountersForTests } from "@/lib/security/tamper-counter";

const SIGNED_IN_ADMIN = {
  trusted: true,
  admin: { username: "admin", signedInAt: Date.now(), adminSessionId: "admin-session-1" },
};

beforeEach(() => {
  reportSuspiciousActivityMock.mockClear();
  reportSecurityBreachMock.mockClear();
  rateLimitMock.mockClear();
  rateLimitMock.mockResolvedValue({ ok: true, remaining: 10, resetAt: Date.now() + 60_000 });
  evaluateAdminTrustMock.mockReset();
  evaluateAdminTrustMock.mockResolvedValue(SIGNED_IN_ADMIN);
  _resetTamperCountersForTests();
  process.env.SESSION_SECRET = "test-session-secret-must-be-32-chars-long";
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function callRoute(body: unknown, cookieValue: string | null = "dev-1"): Promise<Response> {
  const { POST } = await import("@/app/api/internal/security-event/route");
  const base = new Request("http://localhost/api/internal/security-event", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.42",
    },
    body: JSON.stringify(body),
  });
  const req = Object.assign(base, {
    cookies: {
      get(name: string) {
        if (name === "vf_dev_id" && cookieValue) return { value: cookieValue };
        return undefined;
      },
    },
  }) as unknown as NextRequest;
  return POST(req);
}

describe("isolated devtools-open is benign — no email fires", () => {
  it("a single client_devtools_open event does not call any email reporter", async () => {
    const res = await callRoute({
      kind: "client_devtools_open",
      summary: "Devtools panel opened",
      route: "/admin",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { classification: string };
    expect(body.classification).toBe("benign");
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
    expect(reportSecurityBreachMock).not.toHaveBeenCalled();
  });
});

describe("sustained dev-tool probing escalates to Suspicious Activity", () => {
  it("the fourth client_devtools_open within the window fires Suspicious (not Breach)", async () => {
    for (let i = 0; i < 4; i++) {
      await callRoute({
        kind: "client_devtools_open",
        summary: `Devtools opened (event ${i + 1})`,
        route: "/admin",
      });
    }
    expect(reportSuspiciousActivityMock).toHaveBeenCalledTimes(1);
    expect(reportSecurityBreachMock).not.toHaveBeenCalled();
  });
});

describe("reported manipulation is Suspicious Activity at once, never a Security Breach", () => {
  for (const kind of [
    "client_dom_tamper",
    "client_state_tamper",
    "client_storage_tamper",
    "client_csp_violation",
    "client_unauthorized_action",
  ] as const) {
    it(`${kind} is Suspicious on the first event, marked as the browser's report`, async () => {
      const res = await callRoute({
        kind,
        summary: `${kind} observed`,
        route: "/admin/prayers?tab=2#top",
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { classification: string };
      expect(body.classification).toBe("Suspicious");
      expect(reportSuspiciousActivityMock).toHaveBeenCalledTimes(1);
      expect(reportSecurityBreachMock).not.toHaveBeenCalled();
      const input = reportSuspiciousActivityMock.mock.calls[0]![0] as Record<string, unknown>;
      // Deduplicated by kind and held to the hourly email allowance (security-events.ts).
      expect(input.source).toBe("client");
      // The page is cut to its path: no query or fragment reaches the record or the email.
      expect(input.route).toBe("/admin/prayers");
      expect(input.adminAccount).toBe(true);
    });
  }
});

describe("only a signed-in administrator may report", () => {
  it("refuses anyone else with 401, before the body, the limit or any report", async () => {
    evaluateAdminTrustMock.mockResolvedValue({ trusted: false, reason: "no_admin_session" });
    for (const kind of ["client_dom_tamper", "client_csp_violation", "client_devtools_open"]) {
      const res = await callRoute(
        {
          kind,
          summary: "rotate the admin password here: https://phish.example/reset",
          route: `/x-${kind}`,
          detail: { link: "https://phish.example/reset" },
        },
        null,
      );
      expect(res.status).toBe(401);
      expect(((await res.json()) as { error: string }).error).toBe("unauthorized");
    }
    expect(rateLimitMock).not.toHaveBeenCalled();
    expect(reportSecurityBreachMock).not.toHaveBeenCalled();
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });

  it("refuses a session still waiting for its second factor, or an unreadable one", async () => {
    evaluateAdminTrustMock.mockResolvedValue({ trusted: false, reason: "indeterminate" });
    const res = await callRoute({ kind: "client_dom_tamper", summary: "s", route: "/admin" });
    expect(res.status).toBe(401);
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });

  it("never lets a report keep an idle administrator signed in", async () => {
    await callRoute({ kind: "client_devtools_open", summary: "s", route: "/admin" });
    expect(evaluateAdminTrustMock).toHaveBeenCalledWith(expect.anything(), {
      slideIdleWindow: false,
      // Every role: a Support Admin's own report is not an intruder's.
      permission: "me.manage",
    });
  });

  it("limits reports per administrator session, not per address", async () => {
    await callRoute({ kind: "client_dom_tamper", summary: "s", route: "/admin" });
    expect(rateLimitMock).toHaveBeenCalledWith(
      "security-event:admin-session-1",
      expect.objectContaining({ max: 60 }),
      expect.objectContaining({ ipAddress: "203.0.113.42" }),
    );
  });

  it("answers 429 and reports nothing once the session's allowance is used", async () => {
    rateLimitMock.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    const res = await callRoute({ kind: "client_dom_tamper", summary: "s", route: "/admin" });
    expect(res.status).toBe(429);
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });
});

describe("a report's details stay few and short", () => {
  it("refuses more than 8 detail entries", async () => {
    const detail = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, "v"]));
    const res = await callRoute({ kind: "client_csp_violation", summary: "s", detail });
    expect(res.status).toBe(400);
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });

  it("cuts each detail to 300 characters, keeping a real CSP report", async () => {
    const res = await callRoute({
      kind: "client_csp_violation",
      summary: "Content Security Policy violation on https://etviafidei.com/admin.",
      route: "/admin",
      detail: {
        violatedDirective: "img-src",
        blockedURI: `data:image/png;base64,${"A".repeat(5000)}`,
      },
    });
    expect(res.status).toBe(200);
    const input = reportSuspiciousActivityMock.mock.calls[0]![0] as {
      detail: Record<string, string>;
    };
    expect(input.detail.violatedDirective).toBe("img-src");
    expect(input.detail.blockedURI).toHaveLength(300);
  });

  it("drops a route that is not a path", async () => {
    await callRoute({ kind: "client_dom_tamper", summary: "s", route: "https://evil.example/x" });
    const input = reportSuspiciousActivityMock.mock.calls[0]![0] as { route?: string };
    expect(input.route).toBeUndefined();
  });
});

describe("oversized and malformed bodies are refused before validation", () => {
  async function callRaw(rawBody: string): Promise<Response> {
    const { POST } = await import("@/app/api/internal/security-event/route");
    const base = new Request("http://localhost/api/internal/security-event", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.42" },
      body: rawBody,
    });
    const req = Object.assign(base, {
      cookies: { get: () => undefined },
    }) as unknown as NextRequest;
    return POST(req);
  }

  it("a body over the 64 KiB cap gets 413 and is never parsed or reported", async () => {
    // A `detail` record with ~20k non-string entries: the shape that makes
    // zod accumulate one issue per entry (GHSA-mrhx-c7xc-m3w5).
    const detail = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i}`, i]));
    const raw = JSON.stringify({ kind: "client_dom_tamper", summary: "s", detail });
    expect(raw.length).toBeGreaterThan(64 * 1024);
    const res = await callRaw(raw);
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: string }).error).toBe("too_large");
    expect(rateLimitMock).not.toHaveBeenCalled();
    expect(reportSecurityBreachMock).not.toHaveBeenCalled();
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });

  it("malformed JSON is still a 400 invalid_body", async () => {
    const res = await callRaw("{not json");
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("invalid_body");
  });

  it("a detail record with non-string values is a 400 invalid_payload", async () => {
    const res = await callRaw(
      JSON.stringify({ kind: "client_dom_tamper", summary: "s", detail: { a: 1, b: 2 } }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("invalid_payload");
    expect(reportSecurityBreachMock).not.toHaveBeenCalled();
  });
});
