import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import { hashOpaqueToken, issueOpaqueToken } from "@/lib/auth/opaque-token";
import { deviceCredentialFingerprint } from "@/lib/security/hash";
import {
  createWebSession,
  revokeWebSession,
  userForSession,
  WEB_SESSION_TTL_MS,
} from "@/lib/auth/web-session";

const user = { id: "u1", role: "USER", credentialVersion: "v1" };

beforeEach(() => resetPrismaMock());

describe("a website sign-in is a server-side row", () => {
  it("stores only the hash of the id the cookie carries, and a short device label", async () => {
    prismaMock.session.create.mockResolvedValue({});
    const now = new Date("2026-11-28T12:00:00Z");
    const raw = await createWebSession(
      "u1",
      { userAgent: "Mozilla/5.0 (Macintosh) Version/19 Safari/605", deviceCredential: null },
      now,
    );
    expect(raw).toMatch(/^vfw_[A-Za-z0-9_-]{43}$/);
    const data = prismaMock.session.create.mock.calls[0]![0].data;
    expect(data).toEqual({
      userId: "u1",
      tokenHash: hashOpaqueToken(raw),
      expiresAt: new Date(now.getTime() + WEB_SESSION_TTL_MS),
      lastSeenAt: now,
      deviceLabel: "Safari on Mac",
    });
    expect(JSON.stringify(data)).not.toContain(raw);
  });

  it("records the browser's device credential as its HMAC, so banning the device ends it", async () => {
    prismaMock.session.create.mockResolvedValue({});
    const credential = "vf-device-credential-0123456789";
    await createWebSession("u1", { userAgent: null, deviceCredential: credential });
    const data = prismaMock.session.create.mock.calls[0]![0].data;
    // The same fingerprint the signed ban link carries and revokes by.
    expect(data.deviceCredentialHash).toBe(deviceCredentialFingerprint(credential));
    expect(JSON.stringify(data)).not.toContain(credential);
  });

  it("speaks for the account only while its row exists, is the account's, and is unexpired", async () => {
    const raw = issueOpaqueToken("webSession");
    const now = new Date();
    const row = {
      id: "s1",
      userId: "u1",
      expiresAt: new Date(now.getTime() + 60_000),
      lastSeenAt: now,
      user,
    };
    const cookie = { userId: "u1", role: "USER" as const, webSessionId: raw };

    prismaMock.session.findUnique.mockResolvedValue(row);
    expect(await userForSession(cookie, now)).toBe(user);
    expect(prismaMock.session.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: hashOpaqueToken(raw) },
      include: { user: true },
    });

    prismaMock.session.findUnique.mockResolvedValue(null); // signed out elsewhere
    expect(await userForSession(cookie, now)).toBeNull();

    prismaMock.session.findUnique.mockResolvedValue({ ...row, userId: "someone-else" });
    expect(await userForSession(cookie, now)).toBeNull();

    prismaMock.session.findUnique.mockResolvedValue({
      ...row,
      expiresAt: new Date(now.getTime() - 1),
    });
    expect(await userForSession(cookie, now)).toBeNull();

    // A credential version from before a reset does not matter to a row: deleting rows is what ends it.
    prismaMock.session.findUnique.mockResolvedValue(row);
    expect(await userForSession({ ...cookie, credentialVersion: "old" }, now)).toBe(user);
  });

  it("refuses a malformed session id without asking the database", async () => {
    expect(
      await userForSession({ userId: "u1", role: "USER", webSessionId: "vfa_nope" }),
    ).toBeNull();
    expect(prismaMock.session.findUnique).not.toHaveBeenCalled();
  });

  it("keeps a cookie from before server-side sessions working under the credential version", async () => {
    prismaMock.user.findUnique.mockResolvedValue(user);
    expect(await userForSession({ userId: "u1", role: "USER", credentialVersion: "v1" })).toBe(
      user,
    );
    expect(
      await userForSession({ userId: "u1", role: "USER", credentialVersion: "v0" }),
    ).toBeNull();
    expect(await userForSession({ userId: "u1", role: "ADMIN" })).toBeNull();
  });
});

describe("signing out ends the sign-in on the server", () => {
  it("deletes this cookie's row", async () => {
    const raw = issueOpaqueToken("webSession");
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    await revokeWebSession({ userId: "u1", role: "USER", webSessionId: raw });
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({
      where: { tokenHash: hashOpaqueToken(raw), userId: "u1" },
    });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("ends a pre-change cookie with a new credential version", async () => {
    prismaMock.user.update.mockResolvedValue({});
    await revokeWebSession({ userId: "u1", role: "USER" });
    const call = prismaMock.user.update.mock.calls[0]![0];
    expect(call.where).toEqual({ id: "u1" });
    expect(call.data.credentialVersion).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("does nothing for a visitor or an administrator's cookie", async () => {
    await revokeWebSession({});
    await revokeWebSession({ userId: "admin", role: "ADMIN" });
    expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});
