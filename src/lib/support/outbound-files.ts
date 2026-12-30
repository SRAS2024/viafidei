import { MAX_ATTACHMENT_BYTES, MAX_IMAGE_PIXELS, type AttachmentKind } from "./attachment-rules";
import type { SupportError } from "./outcomes";

/**
 * What an admin attaches leaves without anything the file says about where and how it was
 * made: a photo taken on a phone carries its GPS position, the camera and the moment. Before
 * a file is stored on a draft:
 *
 *   - JPEG, PNG and WebP are decoded and written again in the same format, turned the right
 *     way up, with every piece of metadata left behind;
 *   - GIF, which has no EXIF, loses its comment blocks and every application block but the
 *     loop count (`stripGifExtras`); one whose blocks cannot be followed is kept as it is;
 *   - everything else (PDF, text, Word, Excel) is kept as it is.
 */

export type OutboundFile =
  | { ok: true; bytes: Buffer }
  | { ok: false; error: Extract<SupportError, "too_large" | "too_many_pixels" | "unreadable"> };

const PROCESS_TIMEOUT_SECONDS = 20;

export async function cleanOutboundFile(
  kind: AttachmentKind,
  bytes: Buffer,
): Promise<OutboundFile> {
  if (kind === "gif") return { ok: true, bytes: stripGifExtras(bytes) ?? bytes };
  if (kind !== "jpeg" && kind !== "png" && kind !== "webp") return { ok: true, bytes };
  // Loaded only when a picture is attached, as in @/lib/media/profile-photo.
  const { default: sharp } = await import("sharp");
  try {
    const open = () =>
      sharp(bytes, { limitInputPixels: MAX_IMAGE_PIXELS, animated: kind === "webp" });
    // From the header, before anything is decoded.
    const { width, height } = await sharp(bytes, { limitInputPixels: false }).metadata();
    if (!width || !height) return { ok: false, error: "unreadable" };
    if (width * height > MAX_IMAGE_PIXELS) return { ok: false, error: "too_many_pixels" };
    const picture = open().rotate().timeout({ seconds: PROCESS_TIMEOUT_SECONDS });
    const clean = await (
      kind === "jpeg"
        ? picture.jpeg({ quality: 90 })
        : kind === "png"
          ? picture.png()
          : picture.webp({ quality: 90 })
    ).toBuffer();
    if (clean.length > MAX_ATTACHMENT_BYTES) return { ok: false, error: "too_large" };
    return { ok: true, bytes: clean };
  } catch {
    return { ok: false, error: "unreadable" };
  }
}

/** The application blocks a GIF keeps: the loop count browsers read for an animation. */
const KEPT_GIF_APPLICATIONS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0"]);

/** Bytes in a colour table whose size field (the low three bits of `flags`) is given, when its flag (the top bit) is set. */
function colourTableBytes(flags: number): number {
  return flags & 0x80 ? 3 * (1 << ((flags & 0x07) + 1)) : 0;
}

/**
 * A GIF without its comment blocks (`0x21 0xFE`) and its application blocks
 * other than the loop count (XMP, IPTC, ICC and the like), and without
 * anything after its trailer: the image blocks, their graphic controls and
 * the colour tables are copied as they are, so the picture and its
 * animation are the same. Null when the structure cannot be followed (the
 * caller keeps the file as it was); a file whose bytes end between blocks,
 * without the trailer, is given one.
 */
export function stripGifExtras(bytes: Buffer): Buffer | null {
  if (bytes.length < 13) return null;
  const signature = bytes.subarray(0, 6).toString("latin1");
  if (signature !== "GIF87a" && signature !== "GIF89a") return null;
  let at = 13 + colourTableBytes(bytes[10]!);
  if (at > bytes.length) return null;
  const kept: Buffer[] = [bytes.subarray(0, at)];

  /** Where a run of data sub-blocks starting at `from` ends, after its zero-length terminator; null when the bytes end first. */
  const afterSubBlocks = (from: number): number | null => {
    let i = from;
    while (i < bytes.length) {
      const size = bytes[i]!;
      i += 1;
      if (size === 0) return i;
      i += size;
    }
    return null;
  };

  while (at < bytes.length) {
    const introducer = bytes[at];
    if (introducer === 0x3b) {
      kept.push(bytes.subarray(at, at + 1));
      return Buffer.concat(kept);
    }
    if (introducer === 0x2c) {
      // An image: its descriptor (ten bytes with the separator), its own
      // colour table, the LZW code size, then the pixels' sub-blocks.
      if (at + 10 > bytes.length) return null;
      const start = at + 10 + colourTableBytes(bytes[at + 9]!) + 1;
      if (start > bytes.length) return null;
      const end = afterSubBlocks(start);
      if (end === null) return null;
      kept.push(bytes.subarray(at, end));
      at = end;
      continue;
    }
    if (introducer === 0x21) {
      if (at + 2 > bytes.length) return null;
      const label = bytes[at + 1];
      const end = afterSubBlocks(at + 2);
      if (end === null) return null;
      let keep = label === 0xf9 || label === 0x01; // a graphic control, plain text drawn on the picture
      if (label === 0xff) {
        const identifier =
          bytes[at + 2] === 11 ? bytes.subarray(at + 3, at + 14).toString("latin1") : "";
        keep = KEPT_GIF_APPLICATIONS.has(identifier);
      }
      if (keep) kept.push(bytes.subarray(at, end));
      at = end;
      continue;
    }
    return null;
  }
  kept.push(Buffer.from([0x3b]));
  return Buffer.concat(kept);
}
