/**
 * What an app sends about the member and the device (docs/api-v1.md §7.2): kept as the
 * database can keep it, so that a character no reader can see is never a server error.
 */
import { describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => {
  const gone = vi.fn(async ({ where }: { where: { id: string } }) => {
    // Postgres does not even look for a text with a NUL in it.
    if (where.id.includes("\0")) throw new Error("invalid byte sequence: 0x00");
    return { count: 0 };
  });
  return { appSession: { deleteMany: gone }, session: { deleteMany: gone } };
});
vi.mock("@/lib/db", () => ({ prisma }));
vi.mock("@/lib/db/client", () => ({ prisma }));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/security/rate-limit")>()),
  rateLimit: async () => ({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 }),
}));
vi.mock("@/lib/auth/app-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/app-session")>()),
  authenticateAccessToken: async () => ({ user: { id: "u1" }, session: { id: "s1" } }),
}));

import { NextRequest } from "next/server";

import { DELETE as endSession } from "@/app/api/v1/me/sessions/[id]/route";
import {
  AGREEMENT_ACCEPT_BODY,
  LOGIN_BODY,
  ME_PATCH,
  REGISTER_BODY,
} from "@/lib/api-v1/auth-schemas";
import { cleanDeviceName } from "@/lib/auth/app-session";

const ACCEPTANCE = {
  version: "2026-12-12",
  sha256: "a".repeat(64),
  consents: { agreement: true, faith: true },
};
const REGISTER = {
  email: "emma@example.com",
  password: "Dilexit-nos-24",
  firstName: "Emma",
  lastName: "Dawson",
  registrationToken: "r1.note",
  agreement: ACCEPTANCE,
  device: { platform: "ios", appVersion: "1.4.0 (9)" },
};

describe("a member's name from an app", () => {
  it("is kept without a NUL or half of an emoji, and refused when nothing in it shows", () => {
    const odd = { firstName: " Em\0ma ", lastName: "Daw\ud83dson" };
    const kept = { firstName: "Emma", lastName: "Daw�son" };
    expect(ME_PATCH.parse(odd)).toEqual(kept);
    expect(REGISTER_BODY.parse({ ...REGISTER, ...odd })).toMatchObject(kept);
    for (const nothing of ["", " ", "\0", "​", "⠀"]) {
      expect(ME_PATCH.safeParse({ firstName: nothing }).success).toBe(false);
      expect(REGISTER_BODY.safeParse({ ...REGISTER, lastName: nothing }).success).toBe(false);
    }
  });
});

describe("an app's version and its device's name", () => {
  it("are kept as the database can", () => {
    const appVersion = "1.4\0.0\ud83d";
    const device = { platform: "ios", appVersion };
    const credentials = { email: REGISTER.email, password: REGISTER.password };
    expect(LOGIN_BODY.parse({ ...credentials, device }).device.appVersion).toBe("1.4.0�");
    const acceptance = {
      version: "2026-12-12",
      sha256: "a".repeat(64),
      consents: { agreement: true, faith: true },
    };
    expect(AGREEMENT_ACCEPT_BODY.parse({ ...acceptance, appVersion }).appVersion).toBe("1.4.0�");
    expect(LOGIN_BODY.safeParse({ ...credentials, device: { platform: "ios" } }).success).toBe(
      true,
    );
  });

  it("cuts a long device name between two characters, never through one", () => {
    const name = cleanDeviceName(`${"a".repeat(79)}😀😀`, "ios");
    expect(name).toBe(`${"a".repeat(79)}😀`);
    expect(name.isWellFormed()).toBe(true);
    expect(cleanDeviceName("Emma's\0 iPhone\ud83d", "ios")).toBe("Emma's iPhone");
  });
});

describe("a login to end", () => {
  it("is nobody's when the database would refuse to look for it", async () => {
    for (const id of ["\0", "a\0b", "nothing"]) {
      const req = new NextRequest("http://localhost/api/v1/me/sessions/x", {
        method: "DELETE",
        headers: { authorization: "Bearer vfa_emma" },
      });
      const res = await endSession(req, { params: Promise.resolve({ id }) });
      expect(res.status).toBe(404);
    }
  });
});
