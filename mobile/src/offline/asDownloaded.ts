/**
 * The pray-along playlists as they were downloaded (downloads.ts), under the response cache's own
 * keys (ApiClient.cacheKey: the playlist's query and the language the app is read in). The cache
 * has them too, but the website's answers are kept there under the same keys: one that says the
 * prayer's clips are being made (a newer text) took the download's place for the rest of the
 * session, and the prayer on the phone was no longer found to pray in its place (1.5, round 4).
 * Here each stays as it was downloaded until its download is downloaded again whole or removed:
 * downloaded again while the website makes a newer text, the one before stays (its clips stay on
 * the phone) until every clip of the new one is there too (downloads.ts keepPlaylists). Pray along
 * looks here first for the prayer as it was downloaded (src/audio/index.ts).
 *
 * In memory: filled with the cache at each launch (restoreDownloads) and at each download.
 */
import type { Playlist } from "@/audio/engine";

/** By cache key: the playlist, and the download it came with (downloadKey). */
const playlists = new Map<string, { download: string; playlist: Playlist }>();

/** `playlist` came with the download `download` (downloadKey), under the cache key `key`. */
export function keepAsDownloaded(download: string, key: string, playlist: Playlist): void {
  playlists.set(key, { download, playlist });
}

/** The download `download` (downloadKey) is downloaded again whole or removed: its playlists go. */
export function forgetDownloaded(download: string): void {
  for (const [key, kept] of playlists) if (kept.download === download) playlists.delete(key);
}

/** The playlist as it was downloaded under the cache key `key`, or null. */
export function asDownloaded(key: string): Playlist | null {
  return playlists.get(key)?.playlist ?? null;
}
