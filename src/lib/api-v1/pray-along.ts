/**
 * Pray-along playlists for the apps (docs/api-v1.md §4.11): the website's scripts and
 * clips, with the language, voice and speed given as parameters (part 2 adds a bearer
 * token for a member's saved choices; cookies are never read), absolute clip URLs, the
 * pauses exactly as the script holds them (the 3,000 ms intention pause marked), and a
 * lock-screen title in the reader's language.
 */
import type { MysterySetKey } from "@/lib/content-shared/rosary";
import { getPublishedBySlug } from "@/lib/data/published";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { toAudioLang } from "@/lib/pray-along/languages";
import type { Rate } from "@/lib/pray-along/rate";
import {
  scriptForGuide,
  scriptForNovenaDay,
  scriptForPrayer,
  scriptForRosary,
  type BuiltScript,
} from "@/lib/pray-along/server";
import { INTENTION_PAUSE_MS } from "@/lib/pray-along/speech-text";
import { buildManifest } from "@/lib/pray-along/store";
import type { Voice } from "@/lib/pray-along/voice-choice";
import { displayItem } from "@/lib/translation/display";
import { localizeItem } from "@/lib/translation/localize";

import { notFound } from "./http";
import { absoluteUrl } from "./types";

export interface PlaylistRequest {
  kind: "prayer" | "novena" | "rosary" | "guide";
  slug?: string;
  /** Novena day, 1-based. */
  day?: number;
  set?: MysterySetKey | null;
  chosen?: string | null;
  locale: Locale;
  voice: Voice;
  rate: Rate;
}

/**
 * A clip or a pause. A clip carries the part of the prayer it belongs to (0, 1, 2, … in the
 * order said; script.ts ScriptItem), numbered alike in every language, so an app that
 * changes the prayer language mid-prayer goes on at the start of the same part, as the
 * website's player does (docs/api-v1.md §4.11).
 */
export type PlaylistItem =
  | { type: "clip"; url: string; ready: boolean; missing?: true; part?: number }
  | { type: "pause"; ms: number; reason?: "intention" };

export interface Playlist {
  title: string;
  /** What the title belongs to, for the lock screen's second line ("Divine Mercy Novena"). */
  album: string | null;
  lang: string;
  voice: Voice;
  rate: Rate;
  total: number;
  ready: number;
  missing: number;
  items: PlaylistItem[];
}

/** A clip URL on the public site, versioned when the clip is made. */
export function clipUrl(key: string, version: string | null): string {
  const path = `/api/pray-along/clip/${key}`;
  return absoluteUrl(version ? `${path}?v=${version}` : path);
}

const ENGLISH_DAY = /^Day (\d+)$/;

/** The playlist for one target; 404 when the item has no audio at all. */
export async function buildPlaylist(req: PlaylistRequest): Promise<Playlist> {
  const t = createTranslator(req.locale);
  const pageLang = toAudioLang(req.locale) ?? "en";
  const chosen = req.chosen ?? null;
  let built: BuiltScript | null = null;
  let album: string | null = null;
  if (req.kind === "prayer") {
    built = await scriptForPrayer(req.slug!, chosen, pageLang, req.locale);
  } else if (req.kind === "novena") {
    built = await scriptForNovenaDay(req.slug!, (req.day ?? 1) - 1, chosen, pageLang, req.locale);
    if (built) {
      const novena = await getPublishedBySlug("NOVENA", req.slug!);
      const shown = novena ? await localizeItem(novena, { locale: req.locale }) : null;
      album = shown ? displayItem(shown).title : null;
      const plainDay = ENGLISH_DAY.exec(built.title);
      if (plainDay)
        built = { ...built, title: t("api.prayAlong.novenaDay", { day: plainDay[1]! }) };
    }
  } else if (req.kind === "rosary") {
    built = await scriptForRosary(req.set ?? "joyful", chosen, pageLang, req.locale);
    if (built) built = { ...built, title: t("api.prayAlong.rosaryTitle") };
  } else {
    built = await scriptForGuide(req.slug!, chosen, pageLang, req.set ?? null, req.locale);
    if (built) {
      // A Rosary guide's script carries the guide's stored English title.
      const guide = await getPublishedBySlug("GUIDE", req.slug!);
      const shown = guide ? await localizeItem(guide, { locale: req.locale }) : null;
      if (shown) built = { ...built, title: displayItem(shown).title };
    }
  }
  if (!built || built.script.items.length === 0) throw notFound("No audio exists for this text.");

  const manifest = await buildManifest(built.script, req.voice);
  return {
    title: built.title,
    album,
    lang: manifest.lang,
    voice: manifest.voice,
    rate: req.rate,
    total: manifest.total,
    ready: manifest.ready,
    missing: manifest.missing,
    items: manifest.items.map((item) =>
      item.type === "pause"
        ? item.ms === INTENTION_PAUSE_MS
          ? { type: "pause", ms: item.ms, reason: "intention" as const }
          : { type: "pause", ms: item.ms }
        : {
            type: "clip",
            url: clipUrl(item.key, item.version),
            ready: item.ready,
            ...(item.missing ? { missing: true as const } : {}),
            // Its part of the prayer: a change of language goes on at the same part.
            ...(item.part !== undefined ? { part: item.part } : {}),
          },
    ),
  };
}
