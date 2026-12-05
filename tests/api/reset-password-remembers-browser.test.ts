/**
 * Wrong passwords are now also counted per connection at every account together
 * (src/lib/auth/login-guard.ts), so a member who shares a connection with someone
 * guessing (a phone network, public Wi-Fi) could be held on a new device. The way back is
 * a password reset: the browser that completes one has shown it reads the account's
 * email, so it is remembered for the account and may sign in while the connection is held.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const consumePasswordResetTokenMock = vi.fn();
const rememberResetDeviceMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    rateLimit: vi.fn().mockResolvedValue({ ok: true, remaining: 4, resetAt: Date.now() + 60_000 }),
  };
});
vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/schemas")>("@/lib/auth/schemas");
  return {
    ...actual,
    consumePasswordResetToken: (...args: unknown[]) => consumePasswordResetTokenMock(...args),
  };
});
vi.mock("@/lib/auth/login-guard", () => ({
  rememberResetDevice: (...args: unknown[]) => rememberResetDeviceMock(...args),
}));

import { POST } from "@/app/api/auth/reset-password/route";

const PASSWORD = "Newp4ss!Strong";

function post(device: string | null): NextRequest {
  const req = new Request("http://localhost/api/auth/reset-password", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.2" },
    body: JSON.stringify({ token: "a".repeat(40), password: PASSWORD, passwordConfirm: PASSWORD }),
  });
  return Object.assign(req, {
    cookies: {
      get: (name: string) => (name === "vf_dev_id" && device ? { value: device } : undefined),
    },
  }) as unknown as NextRequest;
}

beforeEach(() => {
  consumePasswordResetTokenMock.mockReset();
  rememberResetDeviceMock.mockClear();
});

describe("a completed password reset", () => {
  it("remembers the browser that made it, for that account", async () => {
    consumePasswordResetTokenMock.mockResolvedValue({ ok: true, userId: "u1" });
    const res = await POST(post("browser-1"));
    expect(res.status).toBe(200);
    expect(rememberResetDeviceMock).toHaveBeenCalledWith("u1", {
      kind: "web",
      credential: "browser-1",
    });
  });

  it("remembers nothing when the link was refused", async () => {
    consumePasswordResetTokenMock.mockResolvedValue({ ok: false, reason: "expired" });
    await POST(post("browser-1"));
    expect(rememberResetDeviceMock).not.toHaveBeenCalled();
  });
});
