/**
 * Downloads for offline (the /api/v1 offline bundle, §4.10): an item page, every prayer it
 * shows, its pray-along playlists and their ready clips, kept until removed. The item's
 * page and playlists are written into the response cache under the same keys the screens
 * ask for, so airplane mode opens and prays them; the bundle is also kept as a file and put
 * back into the cache at each launch (in the language the app is in by then).
 *
 * A download follows the chosen voice: changing it downloads each item again in the new
 * voice (when online). Until that is done, offline pray-along plays the voice it was
 * downloaded in (the player says so); the old voice's clips go once the new set is complete.
 *
 * And the reader's prayer language (1.5): with Latin or Greek chosen, the prayers' playlists and
 * clips come in it too (/offline with `chosen`), beside the reader's own language. Choosing one
 * downloads each item again (when online); until then, offline, a prayer plays in the reader's
 * own language (the player says so).
 *
 * Downloaded while a prayer's audio was still being made (1.5 round 7, iPhone F3), the text is on
 * the phone and the audio is not (audioLater): the page says so, offline Pray along says it will
 * come, and the download is finished by itself, quietly, once the phone is online and the audio is
 * ready (completeDownloads: at launch, back in the app or online again, on the prayer's page, and
 * when the website answers Pray along with every clip of it ready).
 */
import { Directory, File, Paths } from "expo-file-system";
import { AppState } from "react-native";
import { create } from "zustand";

import { getApiClient } from "@/api";
import { ApiError } from "@/api/errors";
import type { ItemDetail } from "@/api/types";
import {
  audioBeingMade,
  playlistProblem,
  prayAlongQuery,
  prayerChosen,
  withChosen,
  type ChosenLanguage,
  type Playlist,
  type PrayAlongTarget,
} from "@/audio";
import { deviceLocaleTags, type Translate } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { persist } from "@/store/phone";
import { useSettings } from "@/store/settings";
import { asDownloaded, forgetDownloaded, keepAsDownloaded, whenAudioReady } from "./asDownloaded";
import { clearPartFiles, deleteClip, downloadClip, localClipFor } from "./clips";
import { offlineNow, useConnection } from "./network";

export type Download = {
  type: string;
  slug: string;
  /** Its title when it was last downloaded (shown when none is known in the reader's language). */
  title: string;
  /**
   * Its title in each language it has been read in (the API's, as its page shows it): the list
   * says the reader's. Downloads from before 1.1 build 4 have none until the list is opened.
   */
  titles?: Record<string, string>;
  savedAt: string;
  bytes: number;
  clips: string[];
  /** Every clip of every playlist is on the phone (false: some were not ready yet). */
  complete: boolean;
  voice: "female" | "male";
  /** The Latin or Greek its prayers were downloaded in too (the reader's prayer language then). */
  chosen?: ChosenLanguage;
  /**
   * 1.5.1: the language it was downloaded in (the app's then, the API's `lang`). Its playlists are
   * kept under that language's keys only, so Pray along finds it while the app is in it, and its box
   * says "Downloaded" only then (downloadedHere). Absent: downloaded before 1.5.1, read from its
   * bundle at the next launch.
   */
  language?: string;
  /**
   * 1.5 round 7: the text is on the phone, and the pray-along audio of one of its prayers is not
   * (being made when it was downloaded): no copy of it with every clip on the phone. It downloads
   * by itself once it is ready (completeDownloads). Absent: nothing waits.
   */
  audioLater?: true;
};

/** The language the API is asked in now (the client's own choice: the app's, or the phone's). */
function readerLocale(): string {
  return resolveLocale(useSettings.getState().locale, deviceLocaleTags());
}

/**
 * Pure and tested (1.5.1, iPhone r7 nit 4, Pixel r7 O5): the download is one for `locale`, the
 * language the app is in now. Pray along finds its prayers only then (they are kept under the keys
 * of the language they were downloaded in, also after a relaunch), so only then does its box say
 * "Downloaded"; in another language the box offers Download again, in this one, and offline Pray
 * along says that it is not downloaded: the two agree, with no relaunch, and agree again as soon
 * as the app is back in the download's language. Unknown (before 1.5.1, not read yet): this one's.
 */
export function downloadedHere(d: Pick<Download, "language">, locale: string): boolean {
  return !d.language || d.language === locale;
}

/** readerLocale, for a component: it draws again when the app's language changes. */
export function useReaderLocale(): string {
  return useSettings((s) => resolveLocale(s.locale, deviceLocaleTags()));
}

/**
 * The language the API client asks in now, as its cache keys carry it: the one a download's
 * playlists are kept under (in the app, readerLocale; read from the client so the two never part).
 */
function askedIn(): string {
  const lang = /[?&]lang=([^&]*)/.exec(getApiClient().cacheKey("/"))?.[1];
  return lang ? decodeURIComponent(lang) : readerLocale();
}

/** Pure: a short language code as it was stored, else none. */
const cleanLanguage = (v: unknown): string | undefined =>
  typeof v === "string" && /^[a-z]{2,3}$/.test(v) ? v : undefined;

/** Pure and tested: a download's title in `locale`, as its page shows it; else the one it came with. */
export function downloadTitle(d: Pick<Download, "title" | "titles">, locale: string): string {
  return d.titles?.[locale] || d.title;
}

/** Pure: only short language codes and their titles survive what was stored. */
function cleanTitles(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [lang, title] of Object.entries(v as Record<string, unknown>)) {
    if (/^[a-z]{2,3}$/.test(lang) && typeof title === "string" && title) {
      out[lang] = title.slice(0, 300);
    }
  }
  return Object.keys(out).length ? out : undefined;
}

type BundleAudio = { target: PrayAlongTarget & { kind: string }; playlist: Playlist | null }[];
type BundleClips = { url: string; ready: boolean }[];

type Bundle = {
  item: ItemDetail;
  prayers?: unknown[];
  audio?: BundleAudio;
  clips?: BundleClips;
  voice?: "female" | "male";
  /**
   * The same prayers' playlists and clips in the reader's Latin or Greek (the app's own, 1.5: the
   * answer of /offline with `chosen`), kept in the bundle's file to be put back at each launch.
   */
  also?: { chosen: ChosenLanguage; audio?: BundleAudio; clips?: BundleClips };
};

type DownloadsState = {
  items: Download[];
  busy: string[];
  put: (d: Download) => void;
  drop: (type: string, slug: string) => void;
  setBusy: (key: string, on: boolean) => void;
  /** Its title in one more language (the item's page in that language says it). */
  setTitle: (type: string, slug: string, locale: string, title: string) => void;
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
      setTitle: (type, slug, locale, title) =>
        set({
          items: get().items.map((x) =>
            downloadKey(x.type, x.slug) === downloadKey(type, slug)
              ? { ...x, titles: { ...x.titles, [locale]: title } }
              : x,
          ),
        }),
    }),
    {
      name: "viafidei-downloads",
      version: 1,
      partialize: (s) => ({ items: s.items }),
      same: { items: (d) => downloadKey(d.type, d.slug) },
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
          items: items.map((d) => ({
            ...d,
            clips: Array.isArray(d.clips) ? d.clips : [],
            titles: cleanTitles(d.titles),
            chosen: prayerChosen(d.chosen),
            language: cleanLanguage(d.language),
          })),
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

type BundlePlaylists = { query: ReturnType<typeof prayAlongQuery>; playlist: Playlist }[];

/**
 * 1.5.1: the cache's options for a download's playlist under the language it was downloaded in
 * (`lang`), whatever the app's language is now; none known: the app's, as before.
 */
function inLanguage(query: ReturnType<typeof prayAlongQuery>, lang?: string) {
  return lang ? { query: { ...query, lang }, noLang: true } : { query };
}

/** A bundle's pray-along playlists, each with the query Pray along asks for it with. */
function playlistsOf(b: Bundle, voice: "female" | "male"): BundlePlaylists {
  const playlists: BundlePlaylists = [];
  for (const a of b.audio ?? []) {
    if (!a.playlist) continue;
    playlists.push({
      query: prayAlongQuery(a.target as PrayAlongTarget, voice),
      playlist: a.playlist,
    });
  }
  // In the reader's Latin or Greek: under the key Pray along asks with it.
  const chosen = prayerChosen(b.also?.chosen);
  for (const a of (chosen && b.also?.audio) || []) {
    if (!a.playlist) continue;
    const query = prayAlongQuery(withChosen(a.target as PrayAlongTarget, chosen), voice);
    playlists.push({ query, playlist: a.playlist });
  }
  return playlists;
}

/**
 * The download's playlists as they were downloaded, where the website's answers do not take their
 * place (asDownloaded.ts), under the cache's keys. `complete`: every clip of the new set is on the
 * phone, and the clips of the set before go (fetchItem): the new playlists take the place of all
 * those kept before. Not complete, the set before keeps its clips on the phone, and its playlists
 * stay here: a new one takes the place of the one kept under its key only once every clip of it is
 * on the phone. So a refresh while the website makes a newer text leaves the prayer as it was
 * downloaded, which Pray along prays meanwhile (1.5, round 4).
 */
function keepPlaylists(
  download: string,
  playlists: BundlePlaylists,
  complete: boolean,
  lang?: string,
): void {
  const client = getApiClient();
  if (complete) forgetDownloaded(download);
  for (const { query, playlist } of playlists) {
    const key = client.cacheKey("/pray-along", inLanguage(query, lang));
    const whole = playlistProblem(playlist, localClipFor, true) === null;
    if (complete || whole || !asDownloaded(key)) keepAsDownloaded(download, key, playlist);
  }
}

/**
 * The cache keys the screens ask for. `atLaunch`, the page is put back only where the phone has no
 * copy of it: one that is there came with the download or after it, perhaps in another language.
 * The playlists always are: theirs are the clips that are on the phone. At launch they are also
 * kept as they were downloaded (keepPlaylists); a download keeps them once its clips are on the
 * phone (fetchItem).
 *
 * 1.5.1: the playlists go under the keys of the language they were downloaded in (`lang`), at
 * launch too: a relaunch in another language no longer prays them as that language's (the box says
 * they are not downloaded in it, downloadedHere). The page is put back as before.
 */
async function fillCache(
  b: Bundle,
  voice: "female" | "male",
  atLaunch = false,
  lang?: string,
): Promise<void> {
  const client = getApiClient();
  const { type, slug } = b.item;
  const path = `/items/${type}/${encodeURIComponent(slug)}`;
  const playlists = playlistsOf(b, voice);
  if (atLaunch) keepPlaylists(downloadKey(type, slug), playlists, false, lang);
  if (atLaunch && (await client.cached(path))) await client.keep(path);
  else await client.store(path, { keep: true }, b.item);
  for (const { query, playlist } of playlists) {
    await client.store("/pray-along", { ...inLanguage(query, lang), keep: true }, playlist);
  }
}

/**
 * The item's prayers in the reader's Latin or Greek too (/offline with `chosen`), or null when it
 * could not be had: the download is then not complete, and is finished at the next launch.
 */
async function bundleIn(
  path: string,
  voice: "female" | "male",
  chosen: ChosenLanguage,
): Promise<Bundle["also"] | null> {
  try {
    const { data, why } = await getApiClient().get<Bundle>(path, {
      query: { voice, chosen },
      keep: true,
    });
    if (why) return null;
    return { chosen, audio: data.audio, clips: data.clips };
  } catch {
    return null;
  }
}

type Asked = { type: string; slug: string; title: string };

/**
 * Each item being downloaded (by key), as it was asked for: asked for again meanwhile, the same
 * download is given. A first download is here before it is saved, so a look at the downloads finds
 * it too (downloadEach).
 */
const underWay = new Map<string, { it: Asked; download: Promise<Download> }>();

/**
 * Downloads (or refreshes) one item for offline use. Resolves with the saved record; rejects when
 * the website could not be asked, also when the phone has the bundle of an earlier download. One
 * at a time for each item: asked again while it runs (a press while the downloads are looked at
 * again), the download under way is given, never a second beside it (1.5 review, PA-2).
 */
export function downloadItem(it: Asked): Promise<Download> {
  const key = downloadKey(it.type, it.slug);
  const running = underWay.get(key);
  if (running) return running.download;
  const download = fetchItem(it, key).finally(() => underWay.delete(key));
  underWay.set(key, { it: { type: it.type, slug: it.slug, title: it.title }, download });
  return download;
}

async function fetchItem(it: Asked, key: string): Promise<Download> {
  const st = useDownloads.getState();
  st.setBusy(key, true);
  try {
    const voice = useSettings.getState().voice;
    const chosen = prayerChosen(useSettings.getState().prayerLanguage);
    // The bundle comes in the reader's language: its title is kept as that language's.
    const lang = readerLocale();
    // The language it is asked in, the one its playlists are kept under (Download.language, 1.5.1).
    const asked = askedIn();
    const path = `/items/${it.type}/${encodeURIComponent(it.slug)}/offline`;
    const { data: own, why } = await getApiClient().get<Bundle>(path, {
      query: { voice },
      keep: true,
    });
    if (why) throw why;
    const also = chosen ? await bundleIn(path, voice, chosen) : null;
    const b: Bundle = also ? { ...own, also } : own;
    // Under the language it was asked in, also when the app's changed while it came (1.5.1).
    await fillCache(b, voice, false, asked);
    let bytes = 0;
    const urls: string[] = [];
    // Not all there while the prayers in the reader's Latin or Greek could not be had.
    let complete = !chosen || Boolean(also);
    // Each clip once: the two languages share the lines they say alike.
    const clips = new Map<string, boolean>();
    for (const c of [...(own.clips ?? []), ...(also?.clips ?? [])]) {
      clips.set(c.url, (clips.get(c.url) ?? false) || c.ready);
    }
    for (const [url, ready] of clips) {
      if (!ready) {
        complete = false;
        continue;
      }
      try {
        bytes += await downloadClip(url);
        urls.push(url);
      } catch {
        complete = false;
      }
    }
    // Kept as downloaded now that its clips are on the phone: in the place of all of the set before
    // only when the new set is complete (keepPlaylists), as the clips of the set before stay on the
    // phone until then.
    keepPlaylists(downloadKey(b.item.type, b.item.slug), playlistsOf(b, voice), complete, asked);
    const audioLater = waitsForAudio(b, voice, asked);
    const text = JSON.stringify(b);
    try {
      bundleFile(it.type, it.slug).write(text);
    } catch {
      // The cache has it all the same; the next refresh writes the file.
    }
    const prev = useDownloads.getState().items.find((x) => downloadKey(x.type, x.slug) === key);
    const sentIn = b.item.language?.requested ?? lang;
    const d: Download = {
      type: b.item.type ?? it.type,
      slug: b.item.slug ?? it.slug,
      title: b.item.title || it.title,
      titles: b.item.title ? { ...prev?.titles, [sentIn]: b.item.title } : prev?.titles,
      savedAt: new Date().toISOString(),
      bytes: bytes + text.length,
      // Not complete, the clips of the set before stay on the phone (and its playlists are prayed,
      // keepPlaylists): still this download's, so they go with it, or once a new set is complete.
      clips: complete || !prev ? urls : [...new Set([...urls, ...prev.clips])],
      complete,
      voice,
      language: asked,
      ...(also ? { chosen: also.chosen } : {}),
      ...(audioLater ? { audioLater: true as const } : {}),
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

/**
 * A prayer of the download has no copy as downloaded with every clip on the phone because its audio
 * is being made: the bundle's playlists, as kept now (keepPlaylists keeps a whole copy before a
 * newer one that is not, so a newer text being made with the older audio on the phone waits for
 * nothing). A line neither voice can say (missing) is not waited for: no audio is coming for it,
 * and the box would promise it for good, downloading again each minute (1.5 round 7 repair).
 */
function waitsForAudio(b: Bundle, voice: "female" | "male", lang?: string): boolean {
  const client = getApiClient();
  return playlistsOf(b, voice).some(({ query }) => {
    const p = asDownloaded(client.cacheKey("/pray-along", inLanguage(query, lang)));
    return !p || audioBeingMade(p, localClipFor);
  });
}

/** How long a download whose audio waits is left before it is looked at again by itself. */
export const COMPLETE_GAP_MS = 60_000;
/** When each download whose audio waits was last looked at by itself (by downloadKey). */
const lookedAt = new Map<string, number>();

/**
 * Downloads whose audio waits (audioLater), downloaded again quietly while the phone is online:
 * all of them, or `only` that item. Each at most once a minute (COMPLETE_GAP_MS), unless `ready`:
 * the website has just answered with every clip of its prayer ready. Nothing is said: the page's
 * Download box says "Downloaded" once the audio is on the phone (1.5 round 7, iPhone F3).
 */
export function completeDownloads(
  only?: { type: string; slug: string },
  ready = false,
): Promise<void> {
  if (offlineNow()) return Promise.resolve();
  const waits = useDownloads
    .getState()
    .items.some(
      (d) =>
        d.audioLater &&
        (!only || downloadKey(d.type, d.slug) === downloadKey(only.type, only.slug)),
    );
  if (!waits) return Promise.resolve();
  return downloadAgain((d) => {
    const key = downloadKey(d.type, d.slug);
    if (!d.audioLater || (only && key !== downloadKey(only.type, only.slug))) return false;
    const now = Date.now();
    if (!ready && now - (lookedAt.get(key) ?? -Infinity) < COMPLETE_GAP_MS) return false;
    lookedAt.set(key, now);
    return true;
  });
}

let completing = false;

/**
 * Once per run (restoreDownloads): a download whose audio waits is finished by itself when the app
 * is back in front, when the phone is online again, and when the website answers Pray along with
 * every clip of one of its prayers ready (src/audio/index.ts, asDownloaded.ts audioReady).
 */
export function completeByItself(): void {
  if (completing) return;
  completing = true;
  AppState.addEventListener("change", (state) => {
    if (state === "active") void completeDownloads();
  });
  useConnection.subscribe((s, prev) => {
    if (prev.offline && !s.offline) void completeDownloads();
  });
  whenAudioReady((download) => {
    const d = useDownloads.getState().items.find((x) => downloadKey(x.type, x.slug) === download);
    if (d?.audioLater) void completeDownloads(d, true);
  });
}

/**
 * Pure and tested: why an item could not be downloaded, as the reader is told it. "Check your
 * connection" only while the phone is offline (`offline`, src/offline/network.ts); online it could
 * not be had from Via Fidei, which did not answer or failed (round 4, round 2).
 */
export function downloadFailure(
  t: Translate,
  title: string,
  e: unknown,
  offline = offlineNow(),
): string {
  if (e instanceof ApiError && e.code === "rate_limited") return t("site:auth.error.rateLimited");
  return t(offline ? "downloads.failed" : "noAnswer.downloadFailed", { title });
}

const naming = new Set<string>();

/**
 * Each download's title in the reader's language, for the list (as the item's page shows it):
 * from this phone's copy of the page in that language, else asked of the API (a light page
 * request, revalidated like any other). Offline, or for a copy that is not in that language,
 * nothing changes and the title it came with is shown.
 */
export async function nameDownloadsInReadersLanguage(): Promise<void> {
  const lang = readerLocale();
  const client = getApiClient();
  for (const d of useDownloads.getState().items) {
    const key = `${lang}|${downloadKey(d.type, d.slug)}`;
    if (d.titles?.[lang] || naming.has(key)) continue;
    naming.add(key);
    try {
      const path = `/items/${d.type}/${encodeURIComponent(d.slug)}`;
      // A downloaded copy is put back under every language's key: only one in `lang` counts.
      const inLang = (item: ItemDetail | null | undefined) =>
        item?.title && item.language?.requested === lang ? item.title : null;
      let title = inLang(await client.cached<ItemDetail>(path));
      if (!title) {
        const r = await client.get<ItemDetail>(path, { keep: true });
        title = inLang(r.data) ?? (r.source !== "cache" && !r.data.language ? r.data.title : null);
      }
      if (title && readerLocale() === lang)
        useDownloads.getState().setTitle(d.type, d.slug, lang, title);
    } catch {
      // Offline or gone: the title it came with stays.
    } finally {
      naming.delete(key);
    }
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
  forgetDownloaded(downloadKey(type, slug));
  useDownloads.getState().drop(type, slug);
}

/** At launch: put every download back into the cache; finish ones that waited for clips. */
export async function restoreDownloads(): Promise<void> {
  clearPartFiles();
  for (const d of useDownloads.getState().items) {
    try {
      const f = bundleFile(d.type, d.slug);
      if (!f.exists) continue;
      const b = JSON.parse(await f.text()) as Bundle;
      // 1.5.1: put back under the language it was downloaded in, not the app's now (downloadedHere);
      // one from before 1.5.1 learns it from its bundle (the language the API was asked in).
      const lang = d.language ?? cleanLanguage(b.item.language?.requested);
      if (lang && !d.language) knowLanguage(d, lang);
      await fillCache(b, d.voice, true, lang);
    } catch {
      // A damaged file is replaced by the next refresh.
    }
  }
  followVoice();
  followPrayerLanguage();
  completeByItself();
  const week = 7 * 86_400_000;
  // Clips that were not ready yet, another voice or Latin or Greek chosen since, and a weekly
  // look for changes (an unchanged bundle is a 304).
  await downloadAgain(
    (d) =>
      !d.complete ||
      inOtherVoice(d) ||
      lacksPrayerLanguage(d) ||
      Date.now() - Date.parse(d.savedAt) > week,
  );
}

/** A download from before 1.5.1 learns its language, in its place in the list (1.5.1). */
function knowLanguage(d: Download, language: string): void {
  const key = downloadKey(d.type, d.slug);
  useDownloads.setState((s) => ({
    items: s.items.map((x) => (downloadKey(x.type, x.slug) === key ? { ...x, language } : x)),
  }));
}

const inOtherVoice = (d: Download) => d.voice !== useSettings.getState().voice;

/** Latin or Greek is chosen, and the download's prayers are not in it (yet). */
const lacksPrayerLanguage = (d: Download) => {
  const chosen = prayerChosen(useSettings.getState().prayerLanguage);
  return chosen !== undefined && d.chosen !== chosen;
};

/** The look at the downloads under way (one at a time), and what is to be looked for after it. */
let looking: Promise<void> | null = null;
let lookFor: ((d: Download) => boolean)[] = [];

/**
 * Those downloads once more, one after another: all at once, many of them would crowd the phone
 * and the server would refuse the rest. One look at a time (1.5 review, PA-2): asked again while
 * one runs (the voice or the prayer language changed again), it looks once more when that ends,
 * as the settings are then; the promise ends with the last look.
 */
function downloadAgain(which: (d: Download) => boolean): Promise<void> {
  lookFor.push(which);
  looking ??= (async () => {
    try {
      while (lookFor.length) {
        const checks = lookFor;
        lookFor = [];
        await downloadEach((d) => checks.some((check) => check(d)));
      }
    } finally {
      looking = null;
    }
  })();
  return looking;
}

/**
 * Each download that `which` picks, as it is when its turn comes (it may be gone): the saved ones,
 * and one being downloaded for the first time (not saved yet). That one began in the voice and
 * prayer language of its press: changed while it runs, it is downloaded again in the new ones as
 * soon as it ends, not at the next launch (1.5 polish), also when it ended before its turn.
 */
async function downloadEach(which: (d: Download) => boolean): Promise<void> {
  // By key: a first download keeps its own download, which tells where it was saved (the website's
  // own address, perhaps not the one asked for) even once it has ended.
  const each = new Map<string, { it: Asked; first?: Promise<Download> }>();
  for (const d of useDownloads.getState().items) each.set(downloadKey(d.type, d.slug), { it: d });
  for (const [key, { it, download }] of underWay) {
    if (!each.has(key)) each.set(key, { it, first: download });
  }
  for (const [key, { it, first }] of each) {
    // Being downloaded meanwhile (a press, a first download): that is waited for, and the item
    // looked at as it is then, so it is never downloaded twice at once nor left in a voice or a
    // language no longer chosen. A first download is saved under the website's own address.
    const got = await (underWay.get(key)?.download ?? first)?.catch(() => undefined);
    const at = got ?? it;
    const d = useDownloads.getState().items.find((x) => x.type === at.type && x.slug === at.slug);
    if (d && which(d)) await downloadItem(d).catch(() => undefined);
  }
}

let following = false;

/** Once per run: a change of voice downloads every item again in the new voice. */
export function followVoice(): void {
  if (following) return;
  following = true;
  useSettings.subscribe((s, prev) => {
    if (s.voice !== prev.voice) void downloadAgain(inOtherVoice);
  });
}

let followingLanguage = false;

/**
 * Once per run: choosing Latin or Greek as the prayer language downloads every item again with its
 * prayers in it too (when online). Back to the reader's own language nothing is asked: the other
 * clips go at the item's next refresh.
 */
export function followPrayerLanguage(): void {
  if (followingLanguage) return;
  followingLanguage = true;
  useSettings.subscribe((s, prev) => {
    if (s.prayerLanguage !== prev.prayerLanguage && prayerChosen(s.prayerLanguage)) {
      void downloadAgain(lacksPrayerLanguage);
    }
  });
}
