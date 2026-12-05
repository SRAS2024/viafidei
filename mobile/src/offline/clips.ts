/**
 * Pray-along clips kept on the phone for offline praying (Documents/clips, excluded from
 * nothing: they are re-downloadable, but kept until the download is removed).
 * A clip URL with `?v=` is immutable, so its file never needs checking again.
 */
import { Directory, File, Paths } from "expo-file-system";

/** Pure and tested: a stable file name for a clip URL (two 32-bit FNV-1a hashes). */
export function clipFileName(url: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < url.length; i++) {
    const c = url.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x811c9dc5) >>> 0;
  }
  return `${a.toString(16).padStart(8, "0")}${b.toString(16).padStart(8, "0")}.m4a`;
}

function dir(): Directory {
  const d = new Directory(Paths.document, "clips");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/** The downloaded file for a clip, or null. */
export function localClipFor(url: string): string | null {
  try {
    const f = new File(Paths.document, "clips", clipFileName(url));
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

/** Downloads one ready clip (idempotent); the size in bytes. */
export async function downloadClip(url: string): Promise<number> {
  const f = new File(dir(), clipFileName(url));
  if (f.exists) return f.size ?? 0;
  const tmp = new File(dir(), `${clipFileName(url)}.part`);
  if (tmp.exists) tmp.delete();
  const got = await File.downloadFileAsync(url, tmp, { idempotent: true });
  // The move finishes in the background on both systems: until it has, the clip is not at
  // its place (Android then read its size as 0, so Downloads said "7 KB" for a prayer with
  // audio). A fresh handle after it: the moved one may still report the partial file's size.
  await got.move(f);
  return new File(dir(), clipFileName(url)).size ?? 0;
}

export function deleteClip(url: string): void {
  try {
    const f = new File(Paths.document, "clips", clipFileName(url));
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}
