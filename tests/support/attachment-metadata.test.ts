import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { looksLikeHeic, MAX_IMAGE_PIXELS } from "@/lib/support/attachment-rules";
import { cleanOutboundFile, stripGifExtras } from "@/lib/support/outbound-files";

/**
 * What an admin attaches to a reply or a note leaves without the file's metadata: a photo's
 * position, camera, colour profile and comments (src/lib/support/outbound-files.ts).
 */

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } });

/** A 40 x 20 picture that says it is to be shown turned, with a camera and a position. */
const withPosition = (format: "jpeg" | "png" | "webp") =>
  picture(40, 20)
    .withMetadata({
      icc: "srgb",
      orientation: 6,
      exif: {
        IFD0: { Model: "PocketCam" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "38/1 50/1 0/1" },
      },
    })
    .toFormat(format)
    .toBuffer();

const chunk = (...bytes: number[]) => Buffer.from(bytes);
const GIF_HEAD = Buffer.concat([
  Buffer.from("GIF89a", "latin1"),
  chunk(1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255),
]);
const GIF_LOOP = Buffer.concat([
  chunk(0x21, 0xff, 0x0b),
  Buffer.from("NETSCAPE2.0", "latin1"),
  chunk(3, 1, 0, 0, 0),
]);
const GIF_XMP = Buffer.concat([
  chunk(0x21, 0xff, 0x0b),
  Buffer.from("XMP DataXMP", "latin1"),
  chunk(6),
  Buffer.from("Secret", "latin1"),
  chunk(0),
]);
const GIF_COMMENT = Buffer.concat([
  chunk(0x21, 0xfe, 7),
  Buffer.from("Comment", "latin1"),
  chunk(0),
]);
const GIF_IMAGE = chunk(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 0x01, 0, 0x3b);

describe("a picture an admin attaches", () => {
  it.each(["jpeg", "png", "webp"] as const)(
    "%s: is written again the right way up, with nothing about where or how it was taken",
    async (format) => {
      const original = await withPosition(format);
      const before = await sharp(original).metadata();
      expect(before.exif).toBeDefined();
      expect(before.orientation).toBe(6);
      expect(original.includes("PocketCam")).toBe(true);

      const clean = await cleanOutboundFile(format, original);
      if (!clean.ok) throw new Error(clean.error);
      const after = await sharp(clean.bytes).metadata();
      expect(after).toMatchObject({ format, width: 20, height: 40 });
      expect([after.exif, after.icc, after.xmp, after.iptc]).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
      expect(clean.bytes.includes("PocketCam")).toBe(false);
    },
  );

  it("GIF: loses its comments and what other programs wrote, and keeps its loop", async () => {
    const original = Buffer.concat([GIF_HEAD, GIF_LOOP, GIF_XMP, GIF_COMMENT, GIF_IMAGE]);
    expect(stripGifExtras(original)).toEqual(Buffer.concat([GIF_HEAD, GIF_LOOP, GIF_IMAGE]));
    // One whose blocks cannot be followed is kept as it is.
    const broken = Buffer.concat([GIF_HEAD, chunk(0x99, 1, 2)]);
    expect(await cleanOutboundFile("gif", broken)).toEqual({ ok: true, bytes: broken });
  });

  it("is refused when it cannot be read, or is far too large to open", async () => {
    expect(await cleanOutboundFile("png", Buffer.from("not a picture"))).toEqual({
      ok: false,
      error: "unreadable",
    });
    const side = Math.ceil(Math.sqrt(MAX_IMAGE_PIXELS)) + 1;
    const huge = await picture(side, side).png({ compressionLevel: 9 }).toBuffer();
    expect(await cleanOutboundFile("png", huge)).toEqual({ ok: false, error: "too_many_pixels" });
  });

  it("anything that is not a picture is kept as it is", async () => {
    const pdf = Buffer.from("%PDF-1.7\n");
    expect(await cleanOutboundFile("pdf", pdf)).toEqual({ ok: true, bytes: pdf });
  });

  it("an iPhone's HEIC is told apart, to say how to send it instead", () => {
    expect(looksLikeHeic("IMG_1.HEIC", "")).toBe(true);
    expect(looksLikeHeic("photo", "image/heif")).toBe(true);
    expect(looksLikeHeic("photo.jpg", "image/jpeg")).toBe(false);
  });
});
