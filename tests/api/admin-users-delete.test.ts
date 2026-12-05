import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

const requireAdminMock = vi.fn();
const verifyAdminCredentialsMock = vi.fn();
const rateLimitMock = vi.fn();
const writeAuditMock = vi.fn();
const eraseSupportMock = vi.fn();

vi.mock("@/lib/auth/admin", () => ({
  requireAdmin: (...args: unknown[]) => requireAdminMock(...args),
  verifyAdminCredentials: (...args: unknown[]) => verifyAdminCredentialsMock(...args),
}));
// The DELETE route now goes through gateAdminApiCall(), which imports
// requireAdmin from @/lib/auth (not @/lib/auth/admin). Mock both
// re-export paths so the gate sees the same admin principal as the
// existing test mocks.
vi.mock("@/lib/auth", () => ({
  requireAdmin: (...args: unknown[]) => requireAdminMock(...args),
  verifyAdminCredentials: (...args: unknown[]) => verifyAdminCredentialsMock(...args),
}));

vi.mock("@/lib/security/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/rate-limit")>(
    "@/lib/security/rate-limit",
  );
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimitMock(...args) };
});

vi.mock("@/lib/audit", () => ({
  writeAudit: (...args: unknown[]) => writeAuditMock(...args),
}));

// Banned-device + security-event hooks for gateAdminApiCall().
vi.mock("@/lib/security/security-event-store", () => ({
  isDeviceBanned: vi.fn().mockResolvedValue(false),
  recordBannedDeviceHit: vi.fn(),
}));
vi.mock("@/lib/security/security-events", () => ({
  reportSecurityBreach: vi.fn(),
  reportSuspiciousActivity: vi.fn(),
}));

// The erase is queued inside the deletion's transaction (eraseAccountRecords returns its
// id) and sent once the account is gone.
vi.mock("@/lib/support/outbox", () => ({
  sendQueuedSupportErase: (...args: unknown[]) => eraseSupportMock(...args),
}));

const eraseAccountRecordsMock = vi.fn();
vi.mock("@/lib/auth/account", () => ({
  eraseAccountRecords: (...args: unknown[]) => eraseAccountRecordsMock(...args),
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

// Add the delete method to the prisma mock surface.
beforeEach(() => {
  resetPrismaMock();
  (prismaMock.user as unknown as { delete: ReturnType<typeof vi.fn> }).delete = vi.fn();
  requireAdminMock.mockReset();
  verifyAdminCredentialsMock.mockReset();
  rateLimitMock.mockReset();
  writeAuditMock.mockReset();
  eraseAccountRecordsMock.mockReset();
  eraseAccountRecordsMock.mockResolvedValue({ supportEraseId: "erase-1" });
  eraseSupportMock.mockReset();
  eraseSupportMock.mockResolvedValue({ outcome: "erased", erased: 0 });
  rateLimitMock.mockResolvedValue({ ok: true, remaining: 10, resetAt: Date.now() + 60_000 });
  requireAdminMock.mockResolvedValue({ username: "admin", signedInAt: Date.now() });
  verifyAdminCredentialsMock.mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

import type { NextRequest } from "next/server";

async function callDelete(id: string, body: unknown): Promise<Response> {
  const { DELETE } = await import("@/app/api/admin/users/[id]/route");
  // Same-origin Origin header so the unified gate's CSRF check passes,
  // plus a minimal cookies API so the banned-device guard can read
  // the device credential without depending on NextRequest internals.
  const base = new Request(`http://localhost/api/admin/users/${id}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "203.0.113.9",
      origin: "http://localhost",
      "x-forwarded-host": "localhost",
      "x-forwarded-proto": "http",
    },
    body: JSON.stringify(body),
  });
  const req = Object.assign(base, {
    cookies: { get: () => undefined },
    nextUrl: new URL(`http://localhost/api/admin/users/${id}`),
  }) as unknown as NextRequest;
  return DELETE(req, { params: { id } });
}

describe("DELETE /api/admin/users/[id]", () => {
  it("rejects non-admin callers with 401 without touching prisma", async () => {
    requireAdminMock.mockResolvedValue(null);
    const res = await callDelete("u1", { password: "p" });
    expect(res.status).toBe(401);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a wrong admin password with 401 password_invalid", async () => {
    verifyAdminCredentialsMock.mockReturnValue(false);
    const res = await callDelete("u1", { password: "nope" });
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.message).toBe("password_invalid");
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("returns 400 invalid when the body is missing the password", async () => {
    const res = await callDelete("u1", {});
    expect(res.status).toBe(400);
  });

  it("returns 404 not_found when the target user does not exist", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    const res = await callDelete("ghost", { password: "p" });
    expect(res.status).toBe(404);
  });

  it("refuses to delete ADMIN-role rows with 403 cannot_delete_admin", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: "admin1",
      email: "a@example.com",
      firstName: "Admin",
      lastName: "User",
      role: "ADMIN",
    });
    const res = await callDelete("admin1", { password: "p" });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { message: string };
    expect(body.message).toBe("cannot_delete_admin");
    expect(eraseAccountRecordsMock).not.toHaveBeenCalled();
    expect(eraseSupportMock).not.toHaveBeenCalled();
  });

  it("erases the account like a member's own deletion and audits it by id alone", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "u@example.com",
      role: "USER",
      profile: { avatarMediaId: "m1" },
    });

    const res = await callDelete("u1", { password: "right" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; deleted: boolean; id: string };
    expect(body).toEqual({ ok: true, deleted: true, id: "u1" });

    // One transaction, through the shared erase: audit scrub, delete, Agreement marks.
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(eraseAccountRecordsMock).toHaveBeenCalledWith(expect.anything(), {
      id: "u1",
      email: "u@example.com",
      avatarMediaId: "m1",
    });
    // Their support conversations at Averentium's desk are erased, after the delete, by the
    // erase queued in the same transaction.
    expect(eraseSupportMock).toHaveBeenCalledWith("erase-1", "u1");
    expect(eraseAccountRecordsMock.mock.invocationCallOrder[0]!).toBeLessThan(
      eraseSupportMock.mock.invocationCallOrder[0]!,
    );
    expect(writeAuditMock).toHaveBeenCalledTimes(1);
    const auditArg = writeAuditMock.mock.calls[0][0] as Record<string, unknown>;
    expect(auditArg.action).toBe("admin.user_account.deleted");
    expect(auditArg.entityType).toBe("User");
    expect(auditArg.entityId).toBe("u1");
    expect(auditArg.actorUsername).toBe("admin");
    // What remains of a deleted account carries no name or email address (section 38).
    expect(auditArg.previousValue).toBeUndefined();
    expect(JSON.stringify(auditArg)).not.toContain("u@example.com");
  });

  it("still deletes when the support erase has to wait for the desk", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u2",
      email: "v@example.com",
      firstName: "Pier",
      lastName: "Frassati",
      role: "USER",
    });
    const userMock = prismaMock.user as unknown as { delete: ReturnType<typeof vi.fn> };
    userMock.delete.mockResolvedValue({});
    eraseSupportMock.mockResolvedValue({ outcome: "queued" });
    const res = await callDelete("u2", { password: "right" });
    expect(res.status).toBe(200);
    expect(eraseSupportMock).toHaveBeenCalledWith("erase-1", "u2");
  });

  it("does not erase support conversations when the delete fails", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u3",
      email: "w@example.com",
      firstName: "Clare",
      lastName: "Assisi",
      role: "USER",
    });
    eraseAccountRecordsMock.mockRejectedValue(new Error("db down"));
    const res = await callDelete("u3", { password: "right" });
    expect(res.status).toBe(500);
    expect(eraseSupportMock).not.toHaveBeenCalled();
  });

  it("returns 429 when the rate limiter rejects", async () => {
    rateLimitMock.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() });
    const res = await callDelete("u1", { password: "p" });
    expect(res.status).toBe(429);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });
});
