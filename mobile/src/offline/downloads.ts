/**
 * Downloads for offline (the /api/v1 offline bundle, §4.10): an item page, every prayer it
 * shows, its pray-along playlists and their ready clips, kept until removed. The item's
 * page and playlists are written into the response cache under the same keys the screens
 * ask for, so airplane mode opens and prays them; the bundle is also kept as a file and put
 * back into the cache at each launch (the cache's own limits never drop a download).
 *
 * A download follows the chosen voice: changing it downloads each item again in the new
 * voice (when online). Until that is done, offline pray-along plays the voice it was
 * downloaded in (the player says so); the old voice's clips go once the new set is complete.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { getApiClient } from "@/api";
import type { ItemDetail } from "@/api/types";
import { prayAlongQuery, type Playlist, type PrayAlongTarget } from "@/audio";
import { useSettings } from "@/store/settings";
import { deleteClip, downloadClip } from "./clips";

export type Download = {
  type: string;
  slug: string;
  title: string;
  savedAt: string;
  bytes: number;
  clips: string[];
  /** Every clip of every playlist is on the phone (false: some were not ready yet). */
  complete: boolean;
  voice: "female" | "male";
};

type Bundle = {
  item: ItemDetail;
  prayers?: unknown[];
  audio?: { target: PrayAlongTarget & { kind: string }; playlist: Playlist | null }[];
  clips?: { url: string; ready: boolean }[];
  voice?: "female" | "male";
};

type DownloadsState = {
  items: Download[];
  busy: string[];
  put: (d: Download) => void;
  drop: (type: string, slug: string) => void;
  setBusy: (key: string, on: boolean) => void;
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
export const downloadKey = (type: string, slug: string) => `${type}:${slug}`;

export const useDownloads = create<DownloadsState>()(
  persist(
    (set, get) => ({
      items: [],
      busy: [],
      put: (d) =>
        set({
          items: [
            d,
            ...get().items.filter(
              (x) => downloadKey(x.type, x.slug) !== downloadKey(d.type, d.slug),
            ),
          ],
        }),
      drop: (type, slug) =>
        set({
          items: get().items.filter((x) => downloadKey(x.type, x.slug) !== downloadKey(type, slug)),
        }),
      setBusy: (key, on) =>
        set({
          busy: on ? [...new Set([...get().busy, key])] : get().busy.filter((k) => k !== key),
        }),
    }),
    {
      name: "viafidei-downloads",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items }),
      merge: (persisted, current) => {
        const raw = (persisted as { items?: unknown })?.items;
        const items = Array.isArray(raw)
          ? (raw as Download[]).filter(
              (d) =>
                d && typeof d.type === "string" && SLUG.test(d.slug) && typeof d.title === "string",
            )
          : [];
        return {
          ...current,
          items: items.map((d) => ({ ...d, clips: Array.isArray(d.clips) ? d.clips : [] })),
        };
      },
    },
  ),
);

function bundleFile(type: string, slug: string): File {
  const dir = new Directory(Paths.document, "bundles");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${type}--${slug}.json`);
}

/** The cache keys the screens ask for (guides draw today's Rosary set: one copy per weekday). */
async function fillCache(b: Bundle, voice: "female" | "male"): Promise<void> {
  const client = getApiClient();
  const { type, slug } = b.item;
  const path = `/items/${type}/${encodeURIComponent(slug)}`;
  if (type === "guide") {
    for (let weekday = 0; weekday < 7; weekday++) {
      await client.store(path, { query: { weekday } }, b.item);
    }
  } else await client.store(path, {}, b.item);
  for (const a of b.audio ?? []) {
    if (!a.playlist) continue;
    const target = a.target as PrayAlongTarget;
    await client.store("/pray-along", { query: prayAlongQuery(target, voice) }, a.playlist);
  }
}

/** Downloads (or refreshes) one item for offline use. Resolves with the saved record. */
export async function downloadItem(it: {
  type: string;
  slug: string;
  title: string;
}): Promise<Download> {
  const key = downloadKey(it.type, it.slug);
  const st = useDownloads.getState();
  st.setBusy(key, true);
  try {
    const voice = useSettings.getState().voice;
    const r = await getApiClient().get<Bundle>(
      `/items/${it.type}/${encodeURIComponent(it.slug)}/offline`,
      { query: { voice }, keep: true },
    );
    const b = r.data;
    await fillCache(b, voice);
    let bytes = 0;
    const urls: string[] = [];
    let complete = true;
    for (const c of b.clips ?? []) {
      if (!c.ready) {
        complete = false;
        continue;
      }
      try {
        bytes += await downloadClip(c.url);
        urls.push(c.url);
      } catch {
        complete = false;
      }
    }
    const text = JSON.stringify(b);
    try {
      bundleFile(it.type, it.slug).write(text);
    } catch {
      // The cache copy still works until it is evicted; the next refresh writes the file.
    }
    const prev = useDownloads.getState().items.find((x) => downloadKey(x.type, x.slug) === key);
    const d: Download = {
      type: b.item.type ?? it.type,
      slug: b.item.slug ?? it.slug,
      title: b.item.title || it.title,
      savedAt: new Date().toISOString(),
      bytes: bytes + text.length,
      clips: urls,
      complete,
      voice,
    };
    useDownloads.getState().put(d);
    // Clips this item no longer uses (another voice, a changed text): only once the new set
    // is all on the phone, so offline praying never loses its last complete copy.
    if (prev && complete) {
      const keep = new Set([...urls, ...useDownloads.getState().items.flatMap((o) => o.clips)]);
      for (const url of prev.clips) if (!keep.has(url)) deleteClip(url);
    }
    return d;
  } finally {
    useDownloads.getState().setBusy(key, false);
  }
}

export function removeDownload(type: string, slug: string): void {
  const d = useDownloads
    .getState()
    .items.find((x) => downloadKey(x.type, x.slug) === downloadKey(type, slug));
  const others = useDownloads.getState().items.filter((x) => x !== d);
  const stillUsed = new Set(others.flatMap((o) => o.clips));
  for (const url of d?.clips ?? []) if (!stillUsed.has(url)) deleteClip(url);
  try {
    const f = bundleFile(type, slug);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
  useDownloads.getState().drop(type, slug);
}

/** At launch: put every download back into the cache; finish ones that waited for clips. */
export async function restoreDownloads(): Promise<void> {
  for (const d of useDownloads.getState().items) {
    try {
      const f = bundleFile(d.type, d.slug);
      if (f.exists) await fillCache(JSON.parse(await f.text()) as Bundle, d.voice);
    } catch {
      // A damaged file is replaced by the next refresh.
    }
  }
  const week = 7 * 86_400_000;
  const voice = useSettings.getState().voice;
  for (const d of useDownloads.getState().items) {
    // Clips that were not ready yet, another voice chosen since, and a weekly look for
    // changes (an unchanged bundle is a 304).
    if (!d.complete || d.voice !== voice || Date.now() - Date.parse(d.savedAt) > week) {
      void downloadItem(d).catch(() => undefined);
    }
  }
  followVoice();
}

let following = false;

/** Once per run: a change of voice downloads every item again in the new voice. */
export function followVoice(): void {
  if (following) return;
  following = true;
  useSettings.subscribe((s, prev) => {
    if (s.voice === prev.voice) return;
    for (const d of useDownloads.getState().items) {
      if (d.voice !== s.voice) void downloadItem(d).catch(() => undefined);
    }
  });
}
