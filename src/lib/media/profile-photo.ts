/**
 * A profile photo sent by the apps (PUT /api/v1/me/photo), made into the photo the website
 * itself stores. The website's picker does this in the browser (image-optimizer.ts): a
 * centred square, at most 512 pixels a side, as a JPEG of about 200 KB at most. Here the
 * server does it, and trusts nothing it is sent:
 *
 *   - the type is read from the bytes themselves (JPEG, PNG, WebP or HEIC/HEIF), never from
 *     a Content-Type header or a data URL's label;
 *   - the size is checked from the image's header before anything is decoded, and decoding
 *     is held to MAX_PHOTO_INPUT_PIXELS, so a small file that unpacks to a huge picture
 *     never fills the server's memory;
 *   - the picture is turned the right way up (EXIF orientation), cut to the centred square,
 *     scaled down (never up), put on white where it was transparent, and written out as a
 *     brand-new sRGB JPEG from its pixels alone: no EXIF (so no GPS position, camera or
 *     date), XMP, IPTC, ICC profile or comment from the original survives.
 *
 * The result is the `AvatarDataUrlOk` the website's own route stores
 * (setProfileAvatarFromDataUrl), so a photo set in an app is kept, shown, replaced and
 * deleted exactly like one set on the website.
 *
 * HEIC: the image library here (sharp's prebuilt libvips) reads the HEIF container and
 * AV1-coded HEIF, but has no HEVC decoder (left out for patent licensing), and an iPhone's
 * HEIC is HEVC. Such a photo is refused as `heic_unsupported`; the apps send JPEG, which
 * iOS and Android make on the device (docs/api-v1.md §7.7). Should the library ever read
 * HEVC, those photos are taken with no change here.
 */
import type { Metadata } from "sharp";

import type { AvatarDataUrlOk } from "./avatar-data-url";
import { MAX_AVATAR_DATA_URL_BYTES, validateAvatarDataUrl } from "./avatar-data-url";

/** The largest photo taken, in bytes: the website's own limit for a stored photo (350 KB). */
export const MAX_PHOTO_UPLOAD_BYTES = MAX_AVATAR_DATA_URL_BYTES;
/** The most pixels (width × height) a photo may unpack to: 25 megapixels. */
export const MAX_PHOTO_INPUT_PIXELS = 25_000_000;
/** The side of the stored square, as the website's picker (DEFAULT_MAX_EDGE). */
export const PHOTO_EDGE = 512;
/** The size the JPEG is brought under by lowering its quality, as the website's picker. */
const PHOTO_TARGET_BYTES = 200 * 1024;
/** JPEG qualities tried in turn (the website starts at 0.85 and steps down to 0.5). */
const QUALITY_STEPS = [85, 75, 65, 55, 50] as const;
/** How long decoding and scaling one photo may take. */
const PROCESS_TIMEOUT_SECONDS = 10;

export type PhotoKind = "jpeg" | "png" | "webp" | "heif";

/** Why a photo was not taken (docs/api-v1.md §7.7 names each). */
export type PhotoRefusal =
  | "empty"
  | "too_large"
  | "unsupported_type"
  | "heic_unsupported"
  | "too_many_pixels"
  | "invalid_image"
  | "busy"
  | "unavailable";

export type ProcessedPhoto = AvatarDataUrlOk & {
  width: number;
  height: number;
  /** What the bytes sent were. */
  sourceType: PhotoKind;
};

export type ProcessPhotoResult =
  | { ok: true; photo: ProcessedPhoto }
  | { ok: false; reason: PhotoRefusal };

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

/** HEIF brands that mean HEVC-coded images (Apple's HEIC among them). */
const HEIC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs"]);
/** Brands any HEIF image may carry as its major brand. */
const HEIF_BRANDS = new Set(["mif1", "msf1", "mif2"]);
/** AVIF (AV1 in HEIF) is not one of the four types taken. */
const AVIF_BRANDS = new Set(["avif", "avis"]);

/**
 * What the bytes are, by their own signature, or null for anything but the four types
 * taken (GIF, SVG, BMP, TIFF, AVIF, HTML, a PDF, …).
 */
export function sniffPhotoKind(bytes: Uint8Array): PhotoKind | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    ascii(bytes, 1, 4) === "PNG" &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    return "webp";
  }
  if (bytes.length >= 16 && ascii(bytes, 4, 8) === "ftyp") {
    const boxSize = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
    const major = ascii(bytes, 8, 12);
    if (AVIF_BRANDS.has(major)) return null;
    const end = Math.min(bytes.length, Math.max(16, boxSize));
    const brands = [major];
    for (let at = 16; at + 4 <= end; at += 4) brands.push(ascii(bytes, at, at + 4));
    if (HEIF_BRANDS.has(major) || brands.some((brand) => HEIC_BRANDS.has(brand))) return "heif";
  }
  return null;
}

/** The decoder's name for each type, to check that the bytes really are what they begin as. */
const DECODER_FORMAT: Record<PhotoKind, string> = {
  jpeg: "jpeg",
  png: "png",
  webp: "webp",
  heif: "heif",
};

type Sharp = (typeof import("sharp"))["default"];
let sharpModule: Promise<Sharp | null> | null = null;

/**
 * The image library, loaded on first use so a server without it still answers every other
 * request (and this one with 503). Its cache is turned off: every photo is new, and a
 * decoded photo should not stay in memory after its request.
 */
function loadSharp(): Promise<Sharp | null> {
  sharpModule ??= import("sharp")
    .then((mod) => {
      const sharp = (mod.default ?? (mod as unknown as Sharp)) as Sharp;
      sharp.cache(false);
      return sharp;
    })
    .catch((err: unknown) => {
      console.error("[profile-photo] the image library did not load:", (err as Error)?.message);
      sharpModule = null;
      return null;
    });
  return sharpModule;
}

// At most two photos are decoded at once in this process, and eight more wait their turn;
// past that the answer is "busy" (503 with Retry-After), so a burst of uploads cannot take
// the web server's CPU and memory from everyone else.
const MAX_ACTIVE = 2;
const MAX_WAITING = 8;
let active = 0;
const waiting: Array<() => void> = [];
const BUSY = Symbol("busy");

/** Run `work` in one of the photo slots, or answer BUSY when every slot and place is taken. */
export async function withPhotoSlot<T>(work: () => Promise<T>): Promise<T | typeof BUSY> {
  if (active < MAX_ACTIVE) active += 1;
  else if (waiting.length < MAX_WAITING) await new Promise<void>((go) => waiting.push(go));
  else return BUSY;
  try {
    return await work();
  } finally {
    // The slot passes straight to the next waiting photo, or is freed.
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  }
}
export { BUSY as PHOTO_SLOTS_BUSY };

/**
 * Make the stored photo from the bytes an app sent, or say why it cannot be taken.
 * See the head of this file for what is done and why.
 */
export async function processProfilePhoto(input: Uint8Array): Promise<ProcessPhotoResult> {
  if (input.length === 0) return { ok: false, reason: "empty" };
  if (input.length > MAX_PHOTO_UPLOAD_BYTES) return { ok: false, reason: "too_large" };
  const kind = sniffPhotoKind(input);
  if (!kind) return { ok: false, reason: "unsupported_type" };

  const sharp = await loadSharp();
  if (!sharp) return { ok: false, reason: "unavailable" };
  const outcome = await withPhotoSlot(() => makePhoto(sharp, Buffer.from(input), kind));
  return outcome === BUSY ? { ok: false, reason: "busy" } : outcome;
}

/** The refusal for an error from the image library. */
function refusalFor(err: unknown): PhotoRefusal {
  return /pixel limit/i.test((err as Error)?.message ?? "") ? "too_many_pixels" : "invalid_image";
}

async function makePhoto(
  sharp: Sharp,
  input: Buffer,
  kind: PhotoKind,
): Promise<ProcessPhotoResult> {
  const options = {
    failOn: "error",
    limitInputPixels: MAX_PHOTO_INPUT_PIXELS,
    autoOrient: true,
    pages: 1,
  } as const;

  // The header alone (nothing is decoded yet): what the bytes really are, and how big the
  // picture is. The pixel limit is checked here by hand, so its refusal says so.
  let meta: Metadata;
  try {
    meta = await sharp(input, { ...options, limitInputPixels: false }).metadata();
  } catch (err) {
    return { ok: false, reason: refusalFor(err) };
  }
  if (meta.format !== DECODER_FORMAT[kind] || !meta.width || !meta.height) {
    return { ok: false, reason: "invalid_image" };
  }
  if (meta.width * meta.height > MAX_PHOTO_INPUT_PIXELS) {
    return { ok: false, reason: "too_many_pixels" };
  }
  const width = meta.autoOrient?.width ?? meta.width;
  const height = meta.autoOrient?.height ?? meta.height;
  const edge = Math.max(1, Math.min(PHOTO_EDGE, width, height));

  // Decode once, to the pixels of the finished square.
  let pixels: { data: Buffer; info: { width: number; height: number; channels: number } };
  try {
    pixels = await sharp(input, options)
      .resize(edge, edge, { fit: "cover", position: "centre" })
      .flatten({ background: "#ffffff" })
      .toColourspace("srgb")
      .removeAlpha()
      .timeout({ seconds: PROCESS_TIMEOUT_SECONDS })
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch (err) {
    if (kind === "heif" && meta.compression === "hevc") {
      return { ok: false, reason: "heic_unsupported" };
    }
    return { ok: false, reason: refusalFor(err) };
  }

  // A new JPEG from the pixels alone, so nothing of the original file comes with it.
  const { data, info } = pixels;
  const raw = {
    width: info.width,
    height: info.height,
    channels: info.channels as 1 | 2 | 3 | 4,
  };
  let jpeg: Buffer | null = null;
  for (const quality of QUALITY_STEPS) {
    jpeg = await sharp(data, { raw }).jpeg({ quality, chromaSubsampling: "4:2:0" }).toBuffer();
    if (jpeg.length <= PHOTO_TARGET_BYTES) break;
  }
  if (!jpeg) return { ok: false, reason: "invalid_image" };

  // The same check the website's route makes on what it stores.
  const stored = validateAvatarDataUrl(`data:image/jpeg;base64,${jpeg.toString("base64")}`);
  if (!stored.ok) return { ok: false, reason: "too_large" };
  return {
    ok: true,
    photo: { ...stored, width: info.width, height: info.height, sourceType: kind },
  };
}
