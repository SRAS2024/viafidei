import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const requireUserMock = vi.fn();
const openVerificationLinkMock = vi.fn();
const resendVerificationEmailMock = vi.fn();
const submitEmailCodeMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  requireUser: (...args: unknown[]) => requireUserMock(...args),
}));

vi.mock("@/lib/auth/email-verification", () => ({
  openVerificationLink: (...args: unknown[]) => openVerificationLinkMock(...args),
  resendVerificationEmail: (...args: unknown[]) => resendVerificationEmailMock(...args),
  submitEmailCode: (...args: unknown[]) => submitEmailCodeMock(...args),
}));

import { POST, PUT } from "@/app/api/auth/verify-email/route";
import { POST as codePost } from "@/app/api/auth/verify-email/code/route";
import { POST as resendPost } from "@/app/api/auth/verify-email/resend/route";

const VALID_TOKEN = "v".repeat(40);
const MEMBER = { id: "u1", email: "emma@example.com", emailVerifiedAt: null };

/** Railway's edge appends what it saw; the limits read it from the right (getEdgeClientIp). */
const EDGE = { "x-forwarded-for": "198.51.100.9, 203.0.113.3" };

function json(path: string, method: string, body?: unknown): NextRequest {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...EDGE },
    body: body === undefined ? undefined : JSON.stringify(body),
  }) as unknown as NextRequest;
}

function form(path: string, fields: Record<string, string>): NextRequest {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...EDGE },
    body: new URLSearchParams(fields).toString(),
  }) as unknown as NextRequest;
}

const landing = (res: Response) => new URL(res.headers.get("location") ?? "");

beforeEach(() => {
  requireUserMock.mockReset();
  openVerificationLinkMock.mockReset();
  resendVerificationEmailMock.mockReset();
  submitEmailCodeMock.mockReset();
});

describe("POST /api/auth/verify-email (the link, opened on the website)", () => {
  it("rejects a malformed body without touching the link", async () => {
    const res = await POST(json("/api/auth/verify-email", "POST", { token: "short" }));
    expect(res.status).toBe(400);
    expect(openVerificationLinkMock).not.toHaveBeenCalled();
  });

  it("opens the link with the address Railway's edge saw", async () => {
    openVerificationLinkMock.mockResolvedValue({ ok: true, userId: "u1", alreadyVerified: false });
    const res = await POST(json("/api/auth/verify-email", "POST", { token: VALID_TOKEN }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, verified: true, alreadyVerified: false });
    expect(openVerificationLinkMock).toHaveBeenCalledWith(VALID_TOKEN, "203.0.113.3");
  });

  it("says verified for a link used before when the address is verified", async () => {
    openVerificationLinkMock.mockResolvedValue({ ok: true, userId: "u1", alreadyVerified: true });
    const res = await POST(json("/api/auth/verify-email", "POST", { token: VALID_TOKEN }));
    expect(await res.json()).toMatchObject({ ok: true, verified: true });
  });

  it("answers 429 with the wait when the connection is limited", async () => {
    openVerificationLinkMock.mockResolvedValue({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 120,
    });
    const res = await POST(json("/api/auth/verify-email", "POST", { token: VALID_TOKEN }));
    expect(res.status).toBe(429);
    expect((await res.json()).details).toEqual({ retryAfterSeconds: 120 });
  });

  it("answers not_found for an unknown link, and invalid with the reason otherwise", async () => {
    openVerificationLinkMock.mockResolvedValue({ ok: false, reason: "not_found" });
    expect(
      (await POST(json("/api/auth/verify-email", "POST", { token: VALID_TOKEN }))).status,
    ).toBe(404);
    for (const reason of ["expired", "used"]) {
      openVerificationLinkMock.mockResolvedValue({ ok: false, reason });
      const res = await POST(json("/api/auth/verify-email", "POST", { token: VALID_TOKEN }));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { message: string }).message).toBe(reason);
    }
  });

  it("logs a missing table and answers server_error when the link cannot be read", async () => {
    openVerificationLinkMock.mockRejectedValue(
      new Error('relation "EmailVerificationToken" does not exist'),
    );
    const res = await POST(json("/api/auth/verify-email", "POST", { token: VALID_TOKEN }));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { message: string }).message).toBe("consume_failed");
  });
});

describe("PUT /api/auth/verify-email (Resend, from the notice on Profile and Settings)", () => {
  it("rejects a visitor who is not signed in", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await PUT(json("/api/auth/verify-email", "PUT"));
    expect(res.status).toBe(401);
    expect(resendVerificationEmailMock).not.toHaveBeenCalled();
  });

  it("answers conflict for an address already verified", async () => {
    requireUserMock.mockResolvedValue({ ...MEMBER, emailVerifiedAt: new Date() });
    const res = await PUT(json("/api/auth/verify-email", "PUT"));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { message: string }).message).toBe("already_verified");
  });

  it("sends a new email for the member, from this connection", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockResolvedValue({ ok: true, email: MEMBER.email });
    const res = await PUT(json("/api/auth/verify-email", "PUT"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, requested: true });
    expect(resendVerificationEmailMock).toHaveBeenCalledWith("u1", {
      ip: "203.0.113.3",
      requestId: undefined,
    });
  });

  it.each([
    ["rate_limited", 429, undefined],
    ["token_failed", 500, "token_creation_failed"],
    ["not_configured", 500, "email_not_configured"],
    ["delivery_failed", 500, "delivery_failed"],
  ] as const)("answers %s as the notice expects", async (reason, status, message) => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockResolvedValue({ ok: false, reason, retryAfterSeconds: 60 });
    const res = await PUT(json("/api/auth/verify-email", "PUT"));
    expect(res.status).toBe(status);
    if (message) expect(((await res.json()) as { message: string }).message).toBe(message);
  });
});

describe("POST /api/auth/verify-email/code (the six-digit code)", () => {
  it("needs a signed-in member: 401 to the page's script, the log-in page to a plain post", async () => {
    requireUserMock.mockResolvedValue(null);
    expect(
      (await codePost(json("/api/auth/verify-email/code", "POST", { code: "123456" }))).status,
    ).toBe(401);
    const res = await codePost(form("/api/auth/verify-email/code", { code: "123456" }));
    expect(res.status).toBe(303);
    expect(landing(res).pathname).toBe("/login");
    expect(landing(res).searchParams.get("next")).toBe("/verify-email");
    expect(submitEmailCodeMock).not.toHaveBeenCalled();
  });

  it("verifies with the member's id, the code as typed and the edge's address", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockResolvedValue({ ok: true, alreadyVerified: false });
    const res = await codePost(json("/api/auth/verify-email/code", "POST", { code: "123 456" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, verified: true });
    expect(submitEmailCodeMock).toHaveBeenCalledWith("u1", "123 456", "203.0.113.3");
  });

  it("says a wrong code is wrong, with the tries left", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockResolvedValue({ ok: false, reason: "invalid_code", triesLeft: 3 });
    const res = await codePost(json("/api/auth/verify-email/code", "POST", { code: "000000" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      ok: false,
      error: "invalid",
      message: "invalid_code",
      details: { triesLeft: 3 },
    });
  });

  it.each(["expired", "too_many_tries"] as const)("names %s", async (reason) => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockResolvedValue({ ok: false, reason });
    const res = await codePost(json("/api/auth/verify-email/code", "POST", { code: "000000" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "invalid", message: reason });
  });

  it("answers 429 with the wait", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockResolvedValue({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 300,
    });
    const res = await codePost(json("/api/auth/verify-email/code", "POST", { code: "000000" }));
    expect(res.status).toBe(429);
    expect((await res.json()).details).toEqual({ retryAfterSeconds: 300 });
  });

  it("answers a plain post with the page again, keeping where the member was going", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockResolvedValue({ ok: true, alreadyVerified: false });
    let res = await codePost(
      form("/api/auth/verify-email/code", { code: "123456", next: "/parishes/st-marys" }),
    );
    expect(res.status).toBe(303);
    expect(landing(res).pathname).toBe("/verify-email");
    expect(landing(res).searchParams.get("verified")).toBe("1");
    expect(landing(res).searchParams.get("next")).toBe("/parishes/st-marys");

    submitEmailCodeMock.mockResolvedValue({ ok: false, reason: "invalid_code", triesLeft: 4 });
    res = await codePost(form("/api/auth/verify-email/code", { code: "1", next: "//evil.com" }));
    expect(landing(res).searchParams.get("error")).toBe("invalid_code");
    // An off-site `next` is dropped, never echoed.
    expect(landing(res).searchParams.get("next")).toBeNull();
    expect(res.headers.get("location")).not.toContain("evil.com");
  });
});

describe("POST /api/auth/verify-email/code: the edges", () => {
  it("keeps 'the email could not be sent' through a plain post's answer", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockResolvedValue({ ok: false, reason: "invalid_code", triesLeft: 4 });
    const res = await codePost(
      form("/api/auth/verify-email/code", { code: "000000", next: "/profile", sent: "0" }),
    );
    expect(landing(res).searchParams.get("sent")).toBe("0");
    expect(landing(res).searchParams.get("error")).toBe("invalid_code");
  });

  it("answers anything unexpected with the page again, or a 500 the page's script reads", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    submitEmailCodeMock.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const plain = await codePost(form("/api/auth/verify-email/code", { code: "000000" }));
    expect(plain.status).toBe(303);
    expect(landing(plain).searchParams.get("error")).toBe("error");
    const scripted = await codePost(
      json("/api/auth/verify-email/code", "POST", { code: "000000" }),
    );
    expect(scripted.status).toBe(500);
    expect(((await scripted.json()) as { error: string }).error).toBe("server_error");
  });

  it("sends a signed-out plain post to log in, then back here still going where it was", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await codePost(
      form("/api/auth/verify-email/code", { code: "000000", next: "/parishes/st-marys" }),
    );
    expect(landing(res).pathname).toBe("/login");
    expect(landing(res).searchParams.get("next")).toBe("/verify-email?next=%2Fparishes%2Fst-marys");
  });
});

describe("POST /api/auth/verify-email/resend (Resend on /verify-email)", () => {
  it("sends a new email and names the address", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockResolvedValue({ ok: true, email: MEMBER.email });
    const res = await resendPost(json("/api/auth/verify-email/resend", "POST", {}));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, requested: true, email: MEMBER.email });
  });

  it("answers a plain post with the page again", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockResolvedValue({ ok: true, email: MEMBER.email });
    let res = await resendPost(form("/api/auth/verify-email/resend", { next: "/profile" }));
    expect(landing(res).searchParams.get("resent")).toBe("1");
    expect(landing(res).searchParams.get("next")).toBe("/profile");

    resendVerificationEmailMock.mockResolvedValue({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 60,
    });
    res = await resendPost(form("/api/auth/verify-email/resend", {}));
    expect(landing(res).searchParams.get("resend")).toBe("rate_limited");

    resendVerificationEmailMock.mockResolvedValue({ ok: false, reason: "delivery_failed" });
    res = await resendPost(form("/api/auth/verify-email/resend", {}));
    expect(landing(res).searchParams.get("resend")).toBe("not_sent");
  });

  it("answers JSON refusals the page's script reads", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockResolvedValue({ ok: false, reason: "already_verified" });
    expect((await resendPost(json("/api/auth/verify-email/resend", "POST", {}))).status).toBe(409);
    resendVerificationEmailMock.mockResolvedValue({ ok: false, reason: "not_configured" });
    const res = await resendPost(json("/api/auth/verify-email/resend", "POST", {}));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { message: string }).message).toBe("email_not_configured");
  });

  it("needs a signed-in member", async () => {
    requireUserMock.mockResolvedValue(null);
    expect((await resendPost(json("/api/auth/verify-email/resend", "POST", {}))).status).toBe(401);
    expect(resendVerificationEmailMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/verify-email/resend: the edges", () => {
  it("keeps 'not sent' when this one fails too, and drops it once a new email went out", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockResolvedValue({ ok: false, reason: "delivery_failed" });
    let res = await resendPost(form("/api/auth/verify-email/resend", { sent: "0" }));
    expect(landing(res).searchParams.get("sent")).toBe("0");
    expect(landing(res).searchParams.get("resend")).toBe("not_sent");
    resendVerificationEmailMock.mockResolvedValue({ ok: true, email: MEMBER.email });
    res = await resendPost(form("/api/auth/verify-email/resend", { sent: "0" }));
    expect(landing(res).searchParams.get("sent")).toBeNull();
    expect(landing(res).searchParams.get("resent")).toBe("1");
  });

  it("answers anything unexpected as not sent, never a bare error page", async () => {
    requireUserMock.mockResolvedValue(MEMBER);
    resendVerificationEmailMock.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const plain = await resendPost(form("/api/auth/verify-email/resend", {}));
    expect(landing(plain).searchParams.get("resend")).toBe("not_sent");
    const scripted = await resendPost(json("/api/auth/verify-email/resend", "POST", {}));
    expect(scripted.status).toBe(500);
  });
});
