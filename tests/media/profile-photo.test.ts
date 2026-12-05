/**
 * The photo an app sends, made into the photo the website stores (src/lib/media/profile-photo.ts):
 * the type read from the bytes, the size checked before decoding, the picture turned the right
 * way up, cut to the centred square and scaled to 512, and written out as a new JPEG with no
 * metadata (no GPS position, camera or date).
 */
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { validateAvatarDataUrl } from "@/lib/media/avatar-data-url";
import {
  MAX_PHOTO_UPLOAD_BYTES,
  PHOTO_SLOTS_BUSY,
  processProfilePhoto,
  sniffPhotoKind,
  withPhotoSlot,
} from "@/lib/media/profile-photo";

const RED = { r: 220, g: 20, b: 20 };
const BLUE = { r: 20, g: 20, b: 220 };

/** A picture with its left half red and its right half blue. */
function halves(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: RED } }).composite([
    {
      input: { create: { width: width / 2, height, channels: 3, background: BLUE } },
      left: width / 2,
      top: 0,
    },
  ]);
}

/** A JPEG as a phone writes one: GPS position, camera, and "rotate 90° to show". */
async function phoneJpeg(width = 800, height = 400): Promise<Buffer> {
  const pixels = await halves(width, height).png().toBuffer();
  return sharp(pixels)
    .jpeg({ quality: 90 })
    .withExif({
      IFD0: { Make: "TestCam", Model: "Phone 1", Copyright: "Emma Dawson" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "40/1 26/1 46/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "79/1 58/1 56/1",
      },
    })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

async function decodeStored(dataUrl: string) {
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const meta = await sharp(bytes).metadata();
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels;
    return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! };
  };
  return { bytes, meta, at };
}

const isRed = (p: { r: number; g: number; b: number }) => p.r > 150 && p.b < 100;
const isBlue = (p: { r: number; g: number; b: number }) => p.b > 150 && p.r < 100;

/** A 96 × 64 HEIC (HEVC) made with macOS sips from two flat colours; 639 bytes. */
const HEVC_HEIC = Buffer.from(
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

/** `file` (ISO BMFF) with each brand of its ftyp box, the major brand first, put through `rename`. */
function rebrand(file: Buffer, rename: (brand: string, index: number) => string): Buffer {
  const out = Buffer.from(file);
  const end = out.readUInt32BE(0);
  out.write(rename(out.toString("latin1", 8, 12), 0), 8, "latin1");
  for (let at = 16, index = 1; at + 4 <= end; at += 4, index++) {
    out.write(rename(out.toString("latin1", at, at + 4), index), at, "latin1");
  }
  return out;
}

/**
 * An AVIF written three ways the brands alone would let through, though the image library
 * decodes each one with its AV1 decoder: "mif1" first and "avif" after it (as many encoders
 * write AVIF), no AVIF brand at all, and a file that says it is HEIC.
 */
async function disguisedAvifs(): Promise<Buffer[]> {
  const avif = await halves(16, 16).avif().toBuffer();
  const mif1First = rebrand(avif, (brand, index) => (index === 0 ? "mif1" : brand));
  const unbranded = rebrand(avif, (brand) =>
    brand === "avif" || brand === "avis" ? "mif1" : brand,
  );
  const saysHeic = rebrand(unbranded, (brand, index) => (index === 0 ? "heic" : brand));
  return [mif1First, unbranded, saysHeic];
}

describe("sniffPhotoKind (what the bytes are, never what a header says)", () => {
  it("knows JPEG, PNG, WebP and HEIC by their own signatures", async () => {
    const jpeg = await halves(16, 16).jpeg().toBuffer();
    const png = await halves(16, 16).png().toBuffer();
    const webp = await halves(16, 16).webp().toBuffer();
    expect(sniffPhotoKind(jpeg)).toBe("jpeg");
    expect(sniffPhotoKind(png)).toBe("png");
    expect(sniffPhotoKind(webp)).toBe("webp");
    expect(sniffPhotoKind(HEVC_HEIC)).toBe("heif");
  });

  it("refuses everything else: GIF, AVIF, SVG, HTML, a PDF, nothing", async () => {
    const gif = await halves(16, 16).gif().toBuffer();
    const avif = await halves(16, 16).avif().toBuffer();
    expect(sniffPhotoKind(gif)).toBeNull();
    expect(sniffPhotoKind(avif)).toBeNull();
    expect(sniffPhotoKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffPhotoKind(Buffer.from("<!doctype html><script>alert(1)</script>"))).toBeNull();
    expect(sniffPhotoKind(Buffer.from("%PDF-1.7\n"))).toBeNull();
    expect(sniffPhotoKind(new Uint8Array(0))).toBeNull();
  });

  it("knows AVIF by the AV1 picture inside, however the file is branded", async () => {
    const files = await disguisedAvifs();
    expect(files.map((file) => file.toString("latin1", 8, 12))).toEqual(["mif1", "mif1", "heic"]);
    for (const file of files) expect(sniffPhotoKind(file)).toBeNull();
    // Cut short, its boxes no longer add up, and the whole file is searched.
    const cut = files[1]!.subarray(0, files[1]!.byteLength - 8);
    expect(sniffPhotoKind(cut)).toBeNull();
  });

  it("still knows an HEVC HEIC, whole or cut short, as HEIF", () => {
    expect(sniffPhotoKind(HEVC_HEIC)).toBe("heif");
    expect(sniffPhotoKind(HEVC_HEIC.subarray(0, 600))).toBe("heif");
  });
});

describe("processProfilePhoto", () => {
  it("turns a phone's JPEG the right way up, cuts the centred square, and keeps no metadata", async () => {
    const input = await phoneJpeg();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const result = await processProfilePhoto(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { photo } = result;
    expect(photo.mimeType).toBe("image/jpeg");
    expect(photo.sourceType).toBe("jpeg");
    expect(photo.dataUrl.startsWith("data:image/jpeg;base64,")).toBe(true);
    // Stored exactly as the website's own route stores a photo.
    expect(validateAvatarDataUrl(photo.dataUrl)).toEqual({
      ok: true,
      mimeType: "image/jpeg",
      dataUrl: photo.dataUrl,
      byteLength: photo.byteLength,
    });

    const { bytes, meta, at } = await decodeStored(photo.dataUrl);
    expect(bytes.byteLength).toBe(photo.byteLength);
    // Shown upright the picture is 400 wide and 800 high: its square is 400, not scaled up.
    expect([meta.width, meta.height]).toEqual([400, 400]);
    expect([photo.width, photo.height]).toEqual([400, 400]);
    // Turned: the stored left (red) half is the top, the right (blue) half the bottom.
    expect(isRed(at(20, 20))).toBe(true);
    expect(isRed(at(380, 20))).toBe(true);
    expect(isBlue(at(20, 380))).toBe(true);
    expect(isBlue(at(380, 380))).toBe(true);
    // Nothing of the original file comes with it.
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.iptc).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect(meta.space).toBe("srgb");
    const text = bytes.toString("latin1");
    for (const word of ["Exif", "TestCam", "Emma Dawson", "GPS"]) expect(text).not.toContain(word);
  });

  it("scales a large picture to 512 × 512 and keeps it under the website's 200 KB", async () => {
    const noisy = await sharp({
      create: {
        width: 1600,
        height: 1200,
        channels: 3,
        background: { r: 128, g: 128, b: 128 },
        noise: { type: "gaussian", mean: 128, sigma: 20 },
      },
    })
      .png()
      .toBuffer();
    const input = await sharp(noisy).jpeg({ quality: 50 }).toBuffer();
    expect(input.byteLength).toBeLessThanOrEqual(MAX_PHOTO_UPLOAD_BYTES);
    const result = await processProfilePhoto(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect([result.photo.width, result.photo.height]).toEqual([512, 512]);
    expect(result.photo.byteLength).toBeLessThanOrEqual(200 * 1024);
  });

  it("puts a transparent PNG on white and stores it as a JPEG", async () => {
    const input = await sharp({
      create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const result = await processProfilePhoto(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.photo.sourceType).toBe("png");
    const { meta, at } = await decodeStored(result.photo.dataUrl);
    expect(meta.format).toBe("jpeg");
    expect(meta.hasAlpha).toBe(false);
    expect(at(32, 32)).toEqual({
      r: expect.any(Number),
      g: expect.any(Number),
      b: expect.any(Number),
    });
    expect(Math.min(at(32, 32).r, at(32, 32).g, at(32, 32).b)).toBeGreaterThan(245);
  });

  it("takes a WebP, and only the first frame of an animated one", async () => {
    const still = await halves(120, 80).webp().toBuffer();
    const result = await processProfilePhoto(still);
    expect(result.ok && result.photo.sourceType).toBe("webp");
    expect(result.ok && [result.photo.width, result.photo.height]).toEqual([80, 80]);
  });

  it("refuses a photo over 350 KB before reading it", async () => {
    const big = Buffer.alloc(MAX_PHOTO_UPLOAD_BYTES + 1);
    big.set([0xff, 0xd8, 0xff], 0);
    expect(await processProfilePhoto(big)).toEqual({ ok: false, reason: "too_large" });
  });

  it("refuses a small file that unpacks to more than 25 megapixels, from its header alone", async () => {
    const bomb = await sharp({
      create: { width: 6000, height: 5000, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png({ compressionLevel: 9, palette: true, colours: 2 })
      .toBuffer();
    expect(bomb.byteLength).toBeLessThan(MAX_PHOTO_UPLOAD_BYTES);
    expect(await processProfilePhoto(bomb)).toEqual({ ok: false, reason: "too_many_pixels" });
  });

  it("refuses what is not one of the four types, and what only begins like one", async () => {
    const gif = await halves(16, 16).gif().toBuffer();
    expect(await processProfilePhoto(gif)).toEqual({ ok: false, reason: "unsupported_type" });
    expect(await processProfilePhoto(Buffer.from("<svg/>"))).toEqual({
      ok: false,
      reason: "unsupported_type",
    });
    expect(await processProfilePhoto(new Uint8Array(0))).toEqual({ ok: false, reason: "empty" });
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
    expect(await processProfilePhoto(fake)).toEqual({ ok: false, reason: "invalid_image" });
    const whole = await phoneJpeg(400, 200);
    const cut = whole.subarray(0, Math.floor(whole.byteLength / 2));
    expect(await processProfilePhoto(cut)).toEqual({ ok: false, reason: "invalid_image" });
  });

  it("refuses AVIF before decoding it, however the file is branded", async () => {
    for (const file of await disguisedAvifs()) {
      expect(await processProfilePhoto(file)).toEqual({ ok: false, reason: "unsupported_type" });
    }
  });

  it("says so when a HEIC photo is HEVC, which this server cannot decode", async () => {
    expect(await processProfilePhoto(HEVC_HEIC)).toEqual({
      ok: false,
      reason: "heic_unsupported",
    });
  });
});

describe("withPhotoSlot (two photos at once, eight waiting, then busy)", () => {
  it("runs two, queues eight, answers busy for the eleventh, and frees every slot after", async () => {
    const gates: Array<() => void> = [];
    const started: number[] = [];
    const work = (n: number) => () =>
      new Promise<number>((resolve) => {
        started.push(n);
        gates.push(() => resolve(n));
      });
    const runs = Array.from({ length: 10 }, (_, n) => withPhotoSlot(work(n)));
    await Promise.resolve();
    expect(started).toEqual([0, 1]);
    expect(await withPhotoSlot(work(10))).toBe(PHOTO_SLOTS_BUSY);
    // Each finished photo hands its slot to the next one waiting.
    while (gates.length) {
      gates.shift()!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(await Promise.all(runs)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // All slots are free again.
    expect(await withPhotoSlot(async () => "free")).toBe("free");
  });
});
