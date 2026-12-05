/**
 * The member's profile photo in the app API (docs/api-v1.md §7.7): its address in `user`,
 * the photo itself at that address, and the upload `PUT /me/photo` reads.
 *
 * A photo is kept exactly as the website keeps it (src/lib/media/member-photo.ts): a
 * MediaAsset holding the image as a data URL, shown by Profile.avatarMediaId. The apps get
 * an address for it instead of the image itself, so `user` stays small: an https URL that
 * loads without a token or a cookie, made unguessable by a signature over the photo's id
 * (key purpose "profile-photo-url"). Only a member who shows the photo is given it; a photo
 * nobody shows any more (replaced, removed, or its account deleted) is no longer served,
 * whatever the address. Two members who upload the very same image share one stored photo
 * (setProfileAvatarFromDataUrl finds it by checksum), and so one address, which answers
 * until neither shows it.
 */
import crypto from "node:crypto";

import type { NextRequest } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { MEMBER_PHOTOS_ONLY } from "@/lib/media/member-photo";
import { MAX_PHOTO_UPLOAD_BYTES, type PhotoRefusal } from "@/lib/media/profile-photo";
import { getPurposeKey } from "@/lib/security/keys";
import { getPublicOrigin } from "@/lib/security/request";

import { parseWith, V1Error, type V1Context } from "./http";

/** Where the photos are served: `/api/v1/photos/{key}`. */
export const PHOTO_PATH = "/api/v1/photos/";

/** The signature in a photo's address: 32 base64url characters (192 bits) of an HMAC. */
export function photoSignature(assetId: string): string {
  return crypto
    .createHmac("sha256", getPurposeKey("profile-photo-url"))
    .update(`profile-photo:${assetId}`)
    .digest("base64url")
    .slice(0, 32);
}

/** The last segment of a photo's address: `<asset id>.<signature>`. */
export function photoKey(assetId: string): string {
  return `${assetId}.${photoSignature(assetId)}`;
}

const KEY = /^([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{32})$/;

/** The photo's id when `key` is one this server signed, else null. */
export function assetIdFromPhotoKey(key: string): string | null {
  const match = KEY.exec(key);
  if (!match) return null;
  const expected = Buffer.from(photoSignature(match[1]!), "utf8");
  const given = Buffer.from(match[2]!, "utf8");
  return crypto.timingSafeEqual(expected, given) ? match[1]! : null;
}

/** The origin the photo addresses are on: the one the request came to (etviafidei.com). */
export function photoOrigin(req: NextRequest): string {
  return getPublicOrigin(req);
}

/**
 * The address of the member's photo, or null when they have none. A photo uploaded on the
 * website or in an app is served at /api/v1/photos/…; an image from the site's library
 * chosen as the photo (the website's `mediaAssetId` path) keeps its own https address.
 * Never throws: without its answer the app shows the initials.
 */
export async function photoUrlFor(userId: string, origin: string): Promise<string | null> {
  try {
    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { avatarMediaId: true },
    });
    const id = profile?.avatarMediaId;
    if (!id) return null;
    const own = await prisma.mediaAsset.findFirst({
      where: { id, ...MEMBER_PHOTOS_ONLY },
      select: { id: true },
    });
    if (own) return `${origin}${PHOTO_PATH}${photoKey(own.id)}`;
    const library = await prisma.mediaAsset.findUnique({ where: { id }, select: { url: true } });
    const url = library?.url ?? "";
    return /^https:\/\/[^\s]+$/i.test(url) && url.length <= 2048 ? url : null;
  } catch (err) {
    console.error("[api/v1] photo lookup failed:", (err as Error)?.message ?? err);
    return null;
  }
}

const STORED = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * A member's photo for its address: the image's bytes and type, or null when no profile
 * shows it any more (replaced, removed, its account deleted) or it is not a member's photo.
 */
export async function memberPhotoBytes(
  assetId: string,
): Promise<{ bytes: Buffer; mimeType: string; etag: string } | null> {
  const asset = await prisma.mediaAsset.findFirst({
    where: { id: assetId, ...MEMBER_PHOTOS_ONLY, profiles: { some: {} } },
    select: { url: true },
  });
  const match = asset ? STORED.exec(asset.url) : null;
  if (!match) return null;
  return {
    bytes: Buffer.from(match[2]!, "base64"),
    mimeType: match[1]!,
    // The address names one photo for good: its id never names another image.
    etag: `"${photoSignature(assetId).slice(0, 16)}"`,
  };
}

/** The JSON form of an upload: the photo as a data URL, as the website's own route takes it. */
const DATA_URL_BODY = z.object({ dataUrl: z.string().min(1) }).strict();

/**
 * The largest JSON upload, the limit the website's own route sets for the same body
 * (POST /api/profile/avatar): twice the photo's limit and 4 KB. The base64 is a third
 * larger than the photo, and this leaves room besides for line breaks in it (MIME-style
 * base64 has one every 76 characters) and escaped characters, which the photo's limit
 * does not count: what counts is the photo decoded from it, held to MAX_PHOTO_UPLOAD_BYTES.
 */
export const MAX_PHOTO_JSON_BYTES = MAX_PHOTO_UPLOAD_BYTES * 2 + 4 * 1024;

function tooLarge(): V1Error {
  return new V1Error("too_large", "The photo is larger than 350 KB.", {
    reason: "too_large",
    limitBytes: MAX_PHOTO_UPLOAD_BYTES,
  });
}

/** The request's body, refused once it passes `limit` bytes without reading the rest. */
async function readCapped(req: NextRequest, limit: number): Promise<Uint8Array> {
  const declared = Number.parseInt(req.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declared) && declared > limit) throw tooLarge();
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

const DATA_URL = /^data:[^,;]*(?:;[^,;]*)*;base64,([\s\S]*)$/i;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * The photo's bytes from `PUT /me/photo`: the body itself (any type but JSON and
 * multipart), or the JSON `{ "dataUrl": "data:image/…;base64,…" }`. What the bytes are is
 * read from the bytes later (processProfilePhoto), never from a header or the data URL's
 * label.
 */
export async function readPhotoUpload(ctx: V1Context): Promise<Uint8Array> {
  const type = (ctx.req.headers.get("content-type") ?? "").toLowerCase();
  if (type.startsWith("multipart/")) {
    throw new V1Error("invalid_request", "Send the photo as the body, or as JSON { dataUrl }.", {
      issues: [{ path: "", message: "multipart/form-data is not taken." }],
    });
  }
  if (!/^application\/json\b/.test(type)) return readCapped(ctx.req, MAX_PHOTO_UPLOAD_BYTES);

  const raw = await readCapped(ctx.req, MAX_PHOTO_JSON_BYTES);
  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(raw).toString("utf8"));
  } catch {
    throw new V1Error("invalid_request", "The body is not valid JSON.", {
      issues: [{ path: "", message: "Not valid JSON." }],
    });
  }
  const { dataUrl } = parseWith(DATA_URL_BODY, data);
  const match = DATA_URL.exec(dataUrl.trim());
  const base64 = match ? match[1]!.replace(/\s+/g, "") : null;
  if (base64 === null || !BASE64.test(base64) || base64.length % 4 === 1) {
    throw new V1Error("invalid_request", "dataUrl is not a base64 data URL.", {
      issues: [{ path: "dataUrl", message: "Expected data:image/<type>;base64,<data>." }],
    });
  }
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > MAX_PHOTO_UPLOAD_BYTES) throw tooLarge();
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** The API's answer to a photo that was not taken (docs/api-v1.md §7.7). */
export function photoRefusal(reason: PhotoRefusal): V1Error {
  switch (reason) {
    case "empty":
      return new V1Error("invalid_request", "The photo is missing.", {
        reason: "empty",
        issues: [{ path: "", message: "The body is empty." }],
      });
    case "too_large":
      return tooLarge();
    case "unsupported_type":
      return new V1Error("unprocessable", "Send a JPEG, PNG, WebP or HEIC photo.", {
        reason: "unsupported_type",
      });
    case "heic_unsupported":
      return new V1Error("unprocessable", "This HEIC photo cannot be read here; send it as JPEG.", {
        reason: "heic_unsupported",
      });
    case "too_many_pixels":
      return new V1Error("unprocessable", "The photo has too many pixels.", {
        reason: "too_many_pixels",
      });
    case "invalid_image":
      return new V1Error("unprocessable", "The photo cannot be read.", {
        reason: "invalid_image",
      });
    case "busy":
      return new V1Error("unavailable", "Many photos are being saved; try again in a moment.", {
        reason: "busy",
        retryAfter: 5,
      });
    case "unavailable":
      return new V1Error("unavailable", "Photos cannot be saved right now.", {
        reason: "photo_unavailable",
      });
  }
}
