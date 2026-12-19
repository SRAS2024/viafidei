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

/** Each clip being downloaded (by URL): asked for again meanwhile, the same download is given. */
const underWay = new Map<string, Promise<number>>();
/** The part files being written into now (by name): never cleared from under a download. */
const writing = new Set<string>();
let parts = 0;

/**
 * Downloads one ready clip (idempotent); the size in bytes. A second ask while it is downloaded
 * (another item that says the same line, a second look at the downloads) waits for the same one.
 */
export function downloadClip(url: string): Promise<number> {
  const running = underWay.get(url);
  if (running) return running;
  const download = fetchClip(url).finally(() => underWay.delete(url));
  underWay.set(url, download);
  return download;
}

async function fetchClip(url: string): Promise<number> {
  const name = clipFileName(url);
  const f = new File(dir(), name);
  if (f.exists) return f.size ?? 0;
  // A part file of its own: Android writes the download straight into it, so one shared with
  // another download could be deleted or moved from under it (1.5 review, PA-2).
  const part = `${name}.part-${(++parts).toString(36)}-${Date.now().toString(36)}`;
  const tmp = new File(dir(), part);
  writing.add(part);
  try {
    const got = await File.downloadFileAsync(url, tmp, { idempotent: true });
    // The move finishes in the background on both systems: until it has, the clip is not at
    // its place (Android then read its size as 0, so Downloads said "7 KB" for a prayer with
    // audio). A fresh handle after it: the moved one may still report the partial file's size.
    await got.move(f);
  } finally {
    writing.delete(part);
    // Not moved (the download or the move failed): nothing half-written is left behind.
    try {
      if (tmp.exists) tmp.delete();
    } catch {
      // Gone already.
    }
  }
  return new File(dir(), name).size ?? 0;
}

/**
 * At launch: the part files of downloads cut short (the app closed while they ran) are deleted;
 * one being written into now is left alone.
 */
export function clearPartFiles(): void {
  try {
    for (const entry of dir().list()) {
      if (entry instanceof File && /\.part(?:-|$)/.test(entry.name) && !writing.has(entry.name)) {
        entry.delete();
      }
    }
  } catch {
    // Nothing to clear, or it cannot be listed: the next launch tries again.
  }
}

export function deleteClip(url: string): void {
  try {
    const f = new File(Paths.document, "clips", clipFileName(url));
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}
