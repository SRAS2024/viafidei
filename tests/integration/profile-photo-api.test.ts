// Integration: the profile photo in the app API (docs/api-v1.md §7.7) end to end against a
// real Postgres: an app sets the photo (its metadata gone), GET /me gives its address, the
// photo loads there without a token, a new photo deletes the old one, the website's own data
// shows the same photo, removing it deletes it, and deleting the account from the app erases
// the photo set there.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";
import { getProfileForUser } from "@/lib/data/profile";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { isMemberPhoto } from "@/lib/media/member-photo";

import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { DELETE as meDelete, GET as meGet } from "@/app/api/v1/me/route";
import { DELETE as photoDelete, PUT as photoPut } from "@/app/api/v1/me/photo/route";
import { GET as photoGet } from "@/app/api/v1/photos/[key]/route";

const PREFIX = `int-photo-${randomBytes(3).toString("hex")}`;
const EMAIL = `${PREFIX}@integration.test`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;

const address = () => `198.18.${randomBytes(1)[0]! % 250}.${(randomBytes(1)[0]! % 250) + 1}`;

function call(
  path: string,
  init: { method?: string; json?: unknown; bytes?: Buffer; type?: string; token?: string } = {},
): NextRequest {
  const headers: Record<string, string> = {
    "x-forwarded-for": address(),
    "x-client": "viafidei-ios/3",
  };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  let body: BodyInit | undefined;
  if (init.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.json);
  } else if (init.bytes) {
    headers["content-type"] = init.type ?? "image/jpeg";
    body = new Uint8Array(init.bytes);
  }
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: init.method ?? "GET",
    headers,
    body,
  });
}

const keyOf = (url: string) => url.slice(url.lastIndexOf("/") + 1);
const params = (key: string) => ({ params: Promise.resolve({ key }) });

/** A phone's JPEG, with a GPS position in its EXIF. */
function phoneJpeg(colour: { r: number; g: number; b: number }) {
  return sharp({ create: { width: 1200, height: 900, channels: 3, background: colour } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "30/1 19/1 57/1" } })
    .toBuffer();
}

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { email: { startsWith: PREFIX } },
    select: { profile: { select: { avatarMediaId: true } } },
  });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  const ids = users.map((u) => u.profile?.avatarMediaId).filter((id): id is string => !!id);
  await prisma.mediaAsset.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(cleanup);
afterAll(cleanup);

describe("the profile photo in the app API (real DB)", () => {
  let access = "";
  let userId = "";
  let firstPhotoId = "";

  it("signs a member up in the app (no photo yet)", async () => {
    const note = issueAppRegistrationToken(Date.now() - 5_000);
    const res = await registerPost(
      call("/api/v1/auth/register", {
        method: "POST",
        json: {
          email: EMAIL,
          password: PASSWORD,
          firstName: "Emma",
          lastName: "Dawson",
          registrationToken: note.token,
          device: { name: "Emma's iPhone", platform: "ios", appVersion: "1.1.0 (3)" },
          agreement: {
            version: AGREEMENT_VERSION,
            sha256: englishAgreement().sha256,
            consents: { agreement: true, faith: true },
          },
          birthMonth: 3,
          birthYear: 1987,
        },
      }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.user.photoUrl).toBeNull();
    access = json.tokens.accessToken;
    userId = json.user.id;
  });

  it("sets the photo: stored as the website stores one, without its EXIF", async () => {
    const res = await photoPut(
      call("/api/v1/me/photo", {
        method: "PUT",
        token: access,
        bytes: await phoneJpeg({ r: 40, g: 90, b: 160 }),
      }),
    );
    expect(res.status).toBe(200);
    const { user } = await res.json();
    expect(user.photoUrl).toMatch(/^https:\/\/etviafidei\.com\/api\/v1\/photos\/[^/]+$/);

    // The website reads the same profile and shows the same photo.
    const profile = await getProfileForUser(userId);
    const asset = profile!.avatarMedia!;
    firstPhotoId = asset.id;
    expect(isMemberPhoto(asset)).toBe(true);
    expect(asset.url.startsWith("data:image/jpeg;base64,")).toBe(true);
    const bytes = Buffer.from(asset.url.slice(asset.url.indexOf(",") + 1), "base64");
    const meta = await sharp(bytes).metadata();
    expect([meta.width, meta.height, meta.exif]).toEqual([512, 512, undefined]);

    // The same change as the website's, in the audit log.
    const audit = await prisma.adminAuditLog.findFirst({
      where: { action: "profile.avatar.set", entityId: userId },
      orderBy: { createdAt: "desc" },
    });
    expect(audit?.newValue).toMatchObject({ mediaAssetId: asset.id, via: "app:ios" });

    // GET /me answers the same address, and the photo loads there with no token.
    const me = await (await meGet(call("/api/v1/me", { token: access }))).json();
    expect(me.user.photoUrl).toBe(user.photoUrl);
    const key = keyOf(user.photoUrl);
    const served = await photoGet(call(`/api/v1/photos/${key}`), params(key));
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await served.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it("a new photo replaces the old one, which is deleted at once and no longer served", async () => {
    const oldKey = keyOf(
      (await (await meGet(call("/api/v1/me", { token: access }))).json()).user.photoUrl,
    );
    const png = await sharp({
      create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const res = await photoPut(
      call("/api/v1/me/photo", {
        method: "PUT",
        token: access,
        json: { dataUrl: `data:image/png;base64,${png.toString("base64")}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(await prisma.mediaAsset.count({ where: { id: firstPhotoId } })).toBe(0);
    expect((await photoGet(call(`/api/v1/photos/${oldKey}`), params(oldKey))).status).toBe(404);
  });

  it("removing the photo deletes it", async () => {
    const id = (await getProfileForUser(userId))!.avatarMediaId!;
    const res = await photoDelete(call("/api/v1/me/photo", { method: "DELETE", token: access }));
    expect(res.status).toBe(200);
    expect((await res.json()).user.photoUrl).toBeNull();
    expect(await prisma.mediaAsset.count({ where: { id } })).toBe(0);
  });

  it("deleting the account from the app erases the photo set in the app", async () => {
    await photoPut(
      call("/api/v1/me/photo", {
        method: "PUT",
        token: access,
        bytes: await phoneJpeg({ r: 160, g: 40, b: 90 }),
      }),
    );
    const id = (await getProfileForUser(userId))!.avatarMediaId!;
    expect(await prisma.mediaAsset.count({ where: { id } })).toBe(1);
    const res = await meDelete(
      call("/api/v1/me", { method: "DELETE", token: access, json: { currentPassword: PASSWORD } }),
    );
    expect(res.status).toBe(204);
    expect(await prisma.user.count({ where: { id: userId } })).toBe(0);
    expect(await prisma.mediaAsset.count({ where: { id } })).toBe(0);
  });
});
