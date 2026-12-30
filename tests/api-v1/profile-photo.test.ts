/**
 * The profile photo in the app API (docs/api-v1.md §7.7): PUT /me/photo (the bytes, or JSON
 * { dataUrl }), DELETE /me/photo, `user.photoUrl` in GET /me, the photo at that address,
 * and the photo going with the account when it is deleted from an app. Stored, replaced,
 * limited and audited exactly as the website's own POST /api/profile/avatar.
 */
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

// An in-memory store with the parts of Prisma these routes use (hoisted for the mocks).
const { state, prismaStub } = vi.hoisted(() => {
  type Row = {
    id: string;
    url: string;
    attribution: string | null;
    checksum?: string | null;
    kind?: string;
    altText?: string;
  };
  const state = {
    users: new Map<string, { id: string; email: string; role: string; passwordHash: string }>(),
    avatarByUser: new Map<string, string | null>(),
    assets: new Map<string, Row>(),
    deleted: [] as string[],
    nextId: 1,
  };
  const shownBy = (assetId: string) =>
    [...state.avatarByUser.values()].filter((id) => id === assetId).length;
  const matches = (row: Row, where: Record<string, unknown>) =>
    Object.entries(where).every(([key, want]) => {
      if (key === "profiles") {
        const shown = shownBy(row.id) > 0;
        return (want as { some?: object }).some ? shown : !shown;
      }
      if (want && typeof want === "object" && "startsWith" in want) {
        return String(row[key as keyof Row]).startsWith(
          (want as { startsWith: string }).startsWith,
        );
      }
      return row[key as keyof Row] === want;
    });
  const pick = (row: Row | undefined | null, select?: Record<string, boolean>) =>
    !row
      ? null
      : select
        ? Object.fromEntries(Object.keys(select).map((k) => [k, row[k as keyof Row]]))
        : row;
  const profileRow = (userId: string) => {
    const avatarMediaId = state.avatarByUser.get(userId) ?? null;
    return {
      userId,
      avatarMediaId,
      avatarMedia: avatarMediaId ? (state.assets.get(avatarMediaId) ?? null) : null,
    };
  };
  const stub = {
    // The member's row, taken before their profile is changed (src/lib/db/member.ts).
    $queryRaw: vi.fn(async (_sql: TemplateStringsArray, id: string) =>
      state.users.has(id) ? [{ id }] : [],
    ),
    profile: {
      findUnique: vi.fn(async ({ where }: { where: { userId: string } }) =>
        state.avatarByUser.has(where.userId) ? profileRow(where.userId) : null,
      ),
      create: vi.fn(async ({ data }: { data: { userId: string } }) => {
        state.avatarByUser.set(data.userId, null);
        return profileRow(data.userId);
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { userId: string };
          data: { avatarMediaId: string | null };
        }) => {
          state.avatarByUser.set(where.userId, data.avatarMediaId);
          return profileRow(where.userId);
        },
      ),
      count: vi.fn(async ({ where }: { where: { avatarMediaId: string } }) =>
        shownBy(where.avatarMediaId),
      ),
    },
    entityMediaLink: { count: vi.fn(async () => 0) },
    mediaAsset: {
      findFirst: vi.fn(
        async ({ where, select }: { where: Record<string, unknown>; select?: never }) =>
          pick(
            [...state.assets.values()].find((row) => matches(row, where)),
            select,
          ),
      ),
      findUnique: vi.fn(async ({ where, select }: { where: { id: string }; select?: never }) =>
        pick(state.assets.get(where.id), select),
      ),
      create: vi.fn(async ({ data }: { data: Omit<Row, "id"> }) => {
        const row = { id: `cphoto${state.nextId++}`, ...data };
        state.assets.set(row.id, row);
        return row;
      }),
      deleteMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const row = state.assets.get(where.id as string);
        if (!row || !matches(row, where)) return { count: 0 };
        state.assets.delete(row.id);
        state.deleted.push(row.id);
        return { count: 1 };
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const user = state.users.get(where.id);
        return user ? { ...user, profile: profileRow(user.id) } : null;
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        state.users.delete(where.id);
        state.avatarByUser.delete(where.id); // Profile cascades from User
        return {};
      }),
    },
    adminAuditLog: {
      updateMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async () => ({})),
    },
    memberAction: { updateMany: vi.fn(async () => ({ count: 0 })) },
  };
  const prismaStub = {
    ...stub,
    $transaction: vi.fn(async (fn: (tx: typeof stub) => Promise<unknown>) => fn(stub)),
  };
  return { state, prismaStub };
});

vi.mock("@/lib/db", () => ({ prisma: prismaStub }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaStub }));

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});

const authenticateAccessToken = vi.fn();
vi.mock("@/lib/auth/app-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/app-session")>();
  return { ...actual, authenticateAccessToken: (...a: unknown[]) => authenticateAccessToken(...a) };
});

const agreementRequired = { value: false };
vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return {
    ...actual,
    agreementStatusFor: async () => ({
      version: "2026-12-04",
      sha256: "a".repeat(64),
      required: agreementRequired.value,
      accepted: null,
      acceptedOnPlatform: !agreementRequired.value,
    }),
    lastAcceptance: async () => null,
    markAgreementRecordsAccountDeleted: vi.fn(async () => 0),
  };
});
vi.mock("@/lib/legal/opt-out", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/opt-out")>();
  return { ...actual, markOptOutsAccountDeleted: vi.fn(async () => 0) };
});
vi.mock("@/lib/auth/erase-hooks", () => ({
  eraseSupportConversations: vi.fn(async () => 0),
}));
vi.mock("@/lib/auth/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/password")>();
  return {
    ...actual,
    verifyPassword: vi.fn(async (_hash: string, password: string) => password === "right-password"),
  };
});

const writeAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ writeAudit: (...a: unknown[]) => writeAudit(...a) }));

import { NextRequest } from "next/server";

import { DELETE as photoDelete, PUT as photoPut } from "@/app/api/v1/me/photo/route";
import { DELETE as meDelete, GET as meGet } from "@/app/api/v1/me/route";
import { GET as photoGet } from "@/app/api/v1/photos/[key]/route";
import { MAX_PHOTO_JSON_BYTES } from "@/lib/api-v1/photo";
import { setProfileAvatar } from "@/lib/data/profile";
import { MAX_PHOTO_UPLOAD_BYTES } from "@/lib/media/profile-photo";
import { MEMBER_PHOTO_ATTRIBUTION } from "@/lib/media/member-photo";

const USER = {
  id: "u1",
  email: "emma@example.com",
  emailVerifiedAt: new Date("2026-11-02"),
  firstName: "Emma",
  lastName: "Dawson",
  language: "en",
  createdAt: new Date("2026-11-01"),
};
const SESSION = { id: "s1", platform: "ios", userId: "u1" };
const BEARER = { authorization: "Bearer vfa_test", "x-client": "viafidei-ios/3" };

function put(body: BodyInit | null, headers: Record<string, string> = {}) {
  return new NextRequest(
    new Request("http://localhost/api/v1/me/photo", {
      method: "PUT",
      headers: { ...BEARER, ...headers },
      body,
      ...(body instanceof ReadableStream ? { duplex: "half" } : {}),
    } as RequestInit),
  );
}
const call = (method: string, path: string, headers: Record<string, string> = BEARER) =>
  new NextRequest(new Request(`http://localhost${path}`, { method, headers }));
const params = (key: string) => ({ params: Promise.resolve({ key }) });
const keyOf = (photoUrl: string) => photoUrl.slice(photoUrl.lastIndexOf("/") + 1);

/** A phone's JPEG: GPS position and camera in its EXIF. */
async function phoneJpeg(width = 900, height = 600) {
  return sharp({ create: { width, height, channels: 3, background: { r: 40, g: 90, b: 160 } } })
    .jpeg()
    .withExif({
      IFD0: { Make: "TestCam" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 26/1 46/1" },
    })
    .toBuffer();
}

/** A real JPEG brought to about `size` bytes by application segments any decoder skips. */
async function jpegOfSize(size: number) {
  const jpeg = await phoneJpeg(64, 64);
  const parts = [jpeg.subarray(0, 2)]; // the start-of-image marker
  for (let left = size - jpeg.byteLength; left >= 4; ) {
    const length = Math.min(0xffff, left - 2); // counts its own two bytes, not the marker
    const segment = Buffer.alloc(2 + length, 0x20);
    segment.writeUInt16BE(0xffef, 0); // APP15
    segment.writeUInt16BE(length, 2);
    parts.push(segment);
    left -= segment.byteLength;
  }
  parts.push(jpeg.subarray(2));
  return Buffer.concat(parts);
}

function storedPhotoOf(userId: string) {
  const id = state.avatarByUser.get(userId);
  return id ? state.assets.get(id)! : null;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.users.clear();
  state.avatarByUser.clear();
  state.assets.clear();
  state.deleted.length = 0;
  state.nextId = 1;
  state.users.set("u1", { id: "u1", email: USER.email, role: "USER", passwordHash: "hash" });
  agreementRequired.value = false;
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
  authenticateAccessToken.mockResolvedValue({ user: USER, session: SESSION });
});

describe("PUT /api/v1/me/photo", () => {
  it("stores the photo as the website does, without its metadata, and answers the user with photoUrl", async () => {
    const res = await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const { user } = await res.json();
    expect(user).toMatchObject({ id: "u1", firstName: "Emma", lastName: "Dawson" });
    expect(user.photoUrl).toMatch(
      /^http:\/\/localhost\/api\/v1\/photos\/cphoto1\.[A-Za-z0-9_-]{32}$/,
    );

    const stored = storedPhotoOf("u1")!;
    expect(stored).toMatchObject({
      kind: "PHOTO",
      altText: "Profile photo",
      attribution: MEMBER_PHOTO_ATTRIBUTION,
    });
    expect(stored.checksum).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.url.startsWith("data:image/jpeg;base64,")).toBe(true);
    const bytes = Buffer.from(stored.url.slice(stored.url.indexOf(",") + 1), "base64");
    const meta = await sharp(bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 512, 512]);
    expect(meta.exif).toBeUndefined();
    expect(bytes.toString("latin1")).not.toContain("TestCam");

    // The website's own limit (one bucket per account for both) and audit record.
    expect(rateLimit).toHaveBeenCalledWith(
      "avatar:u1",
      { windowMs: 60_000, max: 10 },
      { ipAddress: null, userId: "u1" },
    );
    expect(writeAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "profile.avatar.set",
        entityType: "Profile",
        entityId: "u1",
        actorUsername: USER.email,
        newValue: {
          mediaAssetId: "cphoto1",
          mimeType: "image/jpeg",
          bytes: bytes.byteLength,
          sentAs: "jpeg",
          via: "app:ios",
        },
      }),
    );
  });

  it("replaces the photo before it and deletes it at once", async () => {
    await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const first = state.avatarByUser.get("u1")!;
    const png = await sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 200, g: 180, b: 20 } },
    })
      .png()
      .toBuffer();
    const res = await photoPut(put(png, { "content-type": "image/png" }));
    expect(res.status).toBe(200);
    const second = state.avatarByUser.get("u1")!;
    expect(second).not.toBe(first);
    expect(state.assets.has(first)).toBe(false);
    expect(state.deleted).toEqual([first]);
    expect((await res.json()).user.photoUrl).toContain(`/api/v1/photos/${second}.`);
  });

  it("reads the type from the bytes, never from Content-Type or the data URL's label", async () => {
    const png = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 10, g: 200, b: 10 } },
    })
      .png()
      .toBuffer();
    // PNG bytes labelled JPEG, as the body and as a data URL: taken as the PNG they are.
    expect((await photoPut(put(png, { "content-type": "image/jpeg" }))).status).toBe(200);
    const json = JSON.stringify({ dataUrl: `data:image/jpeg;base64,${png.toString("base64")}` });
    const res = await photoPut(put(json, { "content-type": "application/json" }));
    expect(res.status).toBe(200);
    expect(writeAudit).toHaveBeenLastCalledWith(
      expect.objectContaining({ newValue: expect.objectContaining({ sentAs: "png" }) }),
    );
    // HTML and a GIF labelled as a JPEG photo are refused.
    for (const body of [
      Buffer.from("<!doctype html><script>alert(1)</script>"),
      await sharp({
        create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 2, b: 3 } },
      })
        .gif()
        .toBuffer(),
    ]) {
      const refused = await photoPut(put(body, { "content-type": "image/jpeg" }));
      expect(refused.status).toBe(422);
      expect((await refused.json()).error).toMatchObject({
        code: "unprocessable",
        reason: "unsupported_type",
      });
    }
  });

  it("refuses a photo over 350 KB with 413, whether the length is declared or not", async () => {
    const big = Buffer.alloc(MAX_PHOTO_UPLOAD_BYTES + 1, 1);
    const declared = await photoPut(
      put(big, { "content-type": "image/jpeg", "content-length": String(big.byteLength) }),
    );
    expect(declared.status).toBe(413);
    expect((await declared.json()).error).toMatchObject({
      code: "too_large",
      reason: "too_large",
      limitBytes: MAX_PHOTO_UPLOAD_BYTES,
    });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 6; i++) controller.enqueue(new Uint8Array(64 * 1024));
        controller.close();
      },
    });
    expect((await photoPut(put(stream, { "content-type": "image/png" }))).status).toBe(413);
    // As JSON, the photo decoded from it is what counts...
    const json = JSON.stringify({ dataUrl: `data:image/jpeg;base64,${big.toString("base64")}` });
    expect(json.length).toBeLessThan(MAX_PHOTO_JSON_BYTES);
    expect((await photoPut(put(json, { "content-type": "application/json" }))).status).toBe(413);
    // ...and a body past the website's own limit for it is refused without being read.
    const huge = `{"dataUrl":"data:image/jpeg;base64,${"A".repeat(MAX_PHOTO_JSON_BYTES)}"}`;
    for (const headers of [{}, { "content-length": String(huge.length) }]) {
      const res = await photoPut(put(huge, { "content-type": "application/json", ...headers }));
      expect(res.status).toBe(413);
      expect((await res.json()).error).toMatchObject({ code: "too_large", reason: "too_large" });
    }
    expect(state.assets.size).toBe(0);
  });

  it("does not count line breaks in a JSON photo's base64 toward its limit", async () => {
    // 340 KB of image, its base64 written as MIME writes it: a CRLF every 76 characters,
    // which JSON spells as four more characters each.
    const jpeg = await jpegOfSize(340 * 1024);
    expect(jpeg.byteLength).toBeGreaterThan(330 * 1024);
    expect(jpeg.byteLength).toBeLessThanOrEqual(MAX_PHOTO_UPLOAD_BYTES);
    const wrapped = jpeg.toString("base64").replace(/.{76}/g, "$&\r\n");
    const json = JSON.stringify({ dataUrl: `data:image/jpeg;base64,${wrapped}` });
    // Longer than the photo's limit in base64 with room for the envelope (the earlier cap).
    expect(json.length).toBeGreaterThan(Math.ceil(MAX_PHOTO_UPLOAD_BYTES / 3) * 4 + 1024);
    const res = await photoPut(
      put(json, { "content-type": "application/json", "content-length": String(json.length) }),
    );
    expect(res.status).toBe(200);
    expect(writeAudit).toHaveBeenLastCalledWith(
      expect.objectContaining({ newValue: expect.objectContaining({ sentAs: "jpeg" }) }),
    );
  });

  it("refuses a missing photo, bad JSON, a bad data URL and multipart with 400", async () => {
    const cases: Array<[BodyInit | null, string]> = [
      [null, "image/jpeg"],
      ["{", "application/json"],
      [JSON.stringify({ dataUrl: "https://example.com/me.jpg" }), "application/json"],
      [JSON.stringify({ dataUrl: "data:image/jpeg;base64,%%%" }), "application/json"],
      [JSON.stringify({ dataUrl: "data:,x", extra: 1 }), "application/json"],
      ["--x\r\n", "multipart/form-data; boundary=x"],
    ];
    for (const [body, type] of cases) {
      const res = await photoPut(put(body, { "content-type": type }));
      expect(res.status, `${type} ${String(body).slice(0, 30)}`).toBe(400);
      expect((await res.json()).error.code).toBe("invalid_request");
    }
  });

  it("says so when an HEVC HEIC cannot be read here (the apps send JPEG)", async () => {
    // ftyp "heic" and an HEVC item, as an iPhone writes it (see tests/media/profile-photo.test.ts).
    const heic = Buffer.from(
      "AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAABwm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3" +
        "QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAAA4" +
        "aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAABppcmVmAAAAAAAAAA" +
        "5jZHNjAAIAAQABAAAA5WlwcnAAAADEaXBjbwAAABNjb2xybmNseAACAAIABoAAAAAMY2xsaQDLAEAAAAAUaXNwZQAA" +
        "AAAAAABgAAAAQAAAAAlpcm90AAAAABBwaXhpAAAAAAMICAgAAABwaHZjQwEDcAAAALAAAAAAAB7wAPz9+PgAAAsDoA" +
        "ABABdAAQwB//8DcAAAAwCwAAADAAADAB5wJKEAAQAiQgEBA3AAAAMAsAAAAwAAAwAeoBQgQcEPiHuRZVNwICBgCKIA" +
        "AQAJRAHAYXLIRFNkAAAAGWlwbWEAAAAAAAAAAQABBoECAwWGhAAAACxpbG9jAAAAAEQAAAIAAQAAAAEAAAJCAAAAPQ" +
        "ACAAAAAQAAAfYAAABMAAAAAW1kYXQAAAAAAAAAmQAAAAZFeGlmAABNTQAqAAAACAADARoABQAAAAEAAAAyARsABQAA" +
        "AAEAAAA6ASgAAwAAAAEAAgAAAAAAAAAAABkAAAABAAAAGQAAAAEAAAA5KAGvo1dGgXz//lu56/3K//+32EzmJO4nrh" +
        "5/8pM3wg//+uENpQX/+oI8hnyd9HTP0AsRDKOxwDGA",
      "base64",
    );
    const res = await photoPut(put(heic, { "content-type": "image/heic" }));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatchObject({
      code: "unprocessable",
      reason: "heic_unsupported",
    });
  });

  it("needs a token and the accepted Agreement; it shares the website's limit", async () => {
    const jpeg = await phoneJpeg(64, 64);
    authenticateAccessToken.mockResolvedValueOnce(null);
    const noToken = await photoPut(put(jpeg, { "content-type": "image/jpeg" }));
    expect(noToken.status).toBe(401);

    agreementRequired.value = true;
    const held = await photoPut(put(jpeg, { "content-type": "image/jpeg" }));
    expect(held.status).toBe(403);
    expect((await held.json()).error.reason).toBe("agreement_required");
    agreementRequired.value = false;

    rateLimit.mockImplementation(async (key: string) =>
      key.startsWith("avatar:")
        ? { ok: false, remaining: 0, resetAt: Date.now() + 30_000 }
        : { ok: true, remaining: 599, resetAt: Date.now() + 60_000 },
    );
    const limited = await photoPut(put(jpeg, { "content-type": "image/jpeg" }));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(state.assets.size).toBe(0);
  });
});

describe("DELETE /api/v1/me/photo", () => {
  it("removes the photo, deletes it, audits it, and works before the Agreement is accepted", async () => {
    await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const id = state.avatarByUser.get("u1")!;
    agreementRequired.value = true;
    const res = await photoDelete(call("DELETE", "/api/v1/me/photo"));
    expect(res.status).toBe(200);
    expect((await res.json()).user.photoUrl).toBeNull();
    expect(state.avatarByUser.get("u1")).toBeNull();
    expect(state.assets.has(id)).toBe(false);
    expect(writeAudit).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: "profile.avatar.clear", entityId: "u1" }),
    );
    // Again: nothing to remove, the same answer.
    expect((await photoDelete(call("DELETE", "/api/v1/me/photo"))).status).toBe(200);
  });
});

describe("user.photoUrl and the photo at that address", () => {
  it("GET /me answers photoUrl null without a photo, and the photo's address with one", async () => {
    expect((await (await meGet(call("GET", "/api/v1/me"))).json()).user.photoUrl).toBeNull();
    await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const { user } = await (await meGet(call("GET", "/api/v1/me"))).json();
    expect(user.photoUrl).toMatch(/^http:\/\/localhost\/api\/v1\/photos\/cphoto1\./);
  });

  it("serves the stored JPEG without a token, privately cached, with an ETag", async () => {
    const put1 = await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const { photoUrl } = (await put1.json()).user;
    const key = keyOf(photoUrl);
    const res = await photoGet(call("GET", `/api/v1/photos/${key}`, {}), params(key));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    const bytes = Buffer.from(await res.arrayBuffer());
    const stored = storedPhotoOf("u1")!.url;
    expect(bytes.equals(Buffer.from(stored.slice(stored.indexOf(",") + 1), "base64"))).toBe(true);
    const etag = res.headers.get("etag")!;
    expect(etag).toMatch(/^"[A-Za-z0-9_-]{16}"$/);
    const again = await photoGet(
      call("GET", `/api/v1/photos/${key}`, { "if-none-match": etag }),
      params(key),
    );
    expect(again.status).toBe(304);
  });

  it("answers 404 for an address it did not sign, and for a photo removed or replaced", async () => {
    const res1 = await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const key = keyOf((await res1.json()).user.photoUrl);
    const [id, sig] = key.split(".");
    const forged = `${id}.${sig!.slice(0, 31)}${sig!.endsWith("A") ? "B" : "A"}`;
    for (const k of [forged, "cphoto1", `cphoto2.${sig}`, "../../etc/passwd"]) {
      const res = await photoGet(call("GET", `/api/v1/photos/x`, {}), params(k));
      expect(res.status).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    }
    await photoDelete(call("DELETE", "/api/v1/me/photo"));
    expect((await photoGet(call("GET", `/api/v1/photos/${key}`, {}), params(key))).status).toBe(
      404,
    );
  });

  it("a photo another member still shows stays served after one of them removes it", async () => {
    const res1 = await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const key = keyOf((await res1.json()).user.photoUrl);
    const shared = state.avatarByUser.get("u1")!;
    state.avatarByUser.set("u2", shared); // the same image, uploaded by another member
    const res = await photoDelete(call("DELETE", "/api/v1/me/photo"));
    expect(res.status).toBe(200);
    expect(state.assets.has(shared)).toBe(true);
    // One image, one address: it answers while any account shows it (docs §7.7), and 404
    // once none does.
    const get = () => photoGet(call("GET", `/api/v1/photos/${key}`, {}), params(key));
    expect((await get()).status).toBe(200);
    state.avatarByUser.set("u2", null);
    expect((await get()).status).toBe(404);
  });

  it("a library image chosen on the website keeps its own https address", async () => {
    state.assets.set("lib1", {
      id: "lib1",
      url: "https://images.example.org/st-joseph.jpg",
      attribution: "Wikimedia Commons",
    });
    await setProfileAvatar("u1", "lib1");
    const { user } = await (await meGet(call("GET", "/api/v1/me"))).json();
    expect(user.photoUrl).toBe("https://images.example.org/st-joseph.jpg");
    // It is no member's photo: never served by the photo address.
    const k = `lib1.${"A".repeat(32)}`;
    expect((await photoGet(call("GET", "/api/v1/photos/x", {}), params(k))).status).toBe(404);
  });
});

describe("deleting the account from an app", () => {
  it("erases the photo set in the app with everything else (eraseAccountRecords)", async () => {
    await photoPut(put(await phoneJpeg(), { "content-type": "image/jpeg" }));
    const id = state.avatarByUser.get("u1")!;
    const req = new NextRequest(
      new Request("http://localhost/api/v1/me", {
        method: "DELETE",
        headers: { ...BEARER, "content-type": "application/json" },
        body: JSON.stringify({ currentPassword: "right-password" }),
      }),
    );
    const res = await meDelete(req);
    expect(res.status).toBe(204);
    expect(state.users.has("u1")).toBe(false);
    expect(state.assets.has(id)).toBe(false);
    expect(state.deleted).toContain(id);
  });
});
