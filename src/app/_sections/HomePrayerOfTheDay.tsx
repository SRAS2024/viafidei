"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { usePrayerLanguageSetup } from "@/components/ui/PrayerLanguageChips";
import { useLocalToday } from "@/components/ui/useLocalToday";
import {
  canonicalPrayerCategory,
  prayerCategoryLabel,
} from "@/lib/content-shared/prayer-categories";

import { SkeletonLine } from "./SkeletonLine";
import type { TodayWords } from "./today-words";

type Prayer = {
  slug: string;
  title: string;
  subtitle: string | null;
  category: string;
  excerpt: string;
};

type State = { kind: "loading" } | { kind: "loaded"; prayer: Prayer | null } | { kind: "error" };

/**
 * Homepage "Prayer of the Day" block. The visitor's local date is computed on
 * the client (device timezone) and handed to the API, which picks the day's
 * prayer deterministically from the published library — so the prayer changes
 * at the visitor's midnight, is the same for everyone on the same date, and
 * keeps cycling whether or not the Admin Worker is running.
 */
export function HomePrayerOfTheDay({
  loadingLabel,
  categoryLabels,
  words,
}: {
  loadingLabel: string;
  /**
   * Each prayer category's label in the reader's language, by value
   * (`prayerCategoryLabels`); without them, the English label.
   */
  categoryLabels?: Readonly<Record<string, string>>;
  /** The part's heading and links in the page's language (todayWords); English without. */
  words?: TodayWords;
}) {
  // A label in the page's language, or the English it stands for without the words.
  const word = (key: string, english: string) => words?.[key] ?? english;
  const [state, setState] = useState<State>({ kind: "loading" });
  const today = useLocalToday();

  useEffect(() => {
    if (!today) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/prayers/today?date=${today}`, { cache: "no-store" });
        if (!res.ok) {
          if (!cancelled) setState({ kind: "error" });
          return;
        }
        const data = (await res.json()) as { prayer: Prayer | null };
        if (!cancelled) setState({ kind: "loaded", prayer: data.prayer ?? null });
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [today]);

  const prayer = state.kind === "loaded" ? state.prayer : null;
  const { readerLanguage } = usePrayerLanguageSetup();
  const category = canonicalPrayerCategory(prayer?.category);
  const categoryLabel = categoryLabels?.[category];

  return (
    // The prayer's title is the part's one link, stretched over the whole part.
    <div className="vf-card vf-entry vf-home-part">
      <h3 className="vf-subhead">{word("home.prayerOfDay.title", "Prayer of the Day")}</h3>
      <p role="status" className="sr-only">
        {state.kind === "loading" ? loadingLabel : ""}
      </p>
      {/* The placeholder stays under the prayer once it has come, unseen, so the part
          keeps at least its room: a prayer with a one-line title and a short excerpt
          drew the part some 50px shorter, and the saints and the featured prayers under
          it jumped up as it arrived. */}
      <div className="vf-home-part-body vf-home-part-hold">
        <div className="vf-home-part-reserve" aria-hidden="true">
          <p className="vf-entry-title">
            <SkeletonLine className="w-11/12" />
            <SkeletonLine className="w-3/5" />
          </p>
          <p className="vf-entry-meta">
            <SkeletonLine className="w-1/4" />
          </p>
          <p className="vf-entry-summary">
            <SkeletonLine />
            <SkeletonLine />
            <SkeletonLine className="w-11/12" />
            <SkeletonLine className="w-3/4" />
          </p>
        </div>
        {state.kind === "loading" ? null : prayer ? (
          // The prayer is shown as published, in English: said so on a page in another language.
          <div lang={readerLanguage === "en" ? undefined : "en"}>
            <p className="vf-entry-title font-display font-medium text-ink">
              <Link href={`/prayers/${prayer.slug}`} className="vf-entry-link">
                {prayer.title}
              </Link>
            </p>
            {/* "General" names no type. The category is in the reader's language, unlike
                the prayer around it. */}
            {category !== "general" ? (
              <p
                className="vf-entry-meta"
                lang={categoryLabel && readerLanguage !== "en" ? readerLanguage : undefined}
              >
                {categoryLabel ?? prayerCategoryLabel(category)}
              </p>
            ) : null}
            {prayer.excerpt ? (
              <p
                className="vf-entry-summary vf-clamp italic"
                style={{ "--clamp": 4 } as React.CSSProperties}
              >
                {prayer.excerpt}
              </p>
            ) : null}
          </div>
        ) : (
          <div>
            <p className="font-serif text-ink-soft">
              <Link href="/prayers" className="vf-link">
                {word("home.prayerOfDay.browse", "Browse the prayer library")}
              </Link>
              .
            </p>
          </div>
        )}
      </div>
      {state.kind === "error" || (state.kind === "loaded" && !prayer) ? null : (
        <div className="vf-home-part-actions">
          <p className="vf-entry-action" aria-hidden="true">
            {word("home.prayerOfDay.prayInFull", "Pray it in full")} <span>→</span>
          </p>
        </div>
      )}
    </div>
  );
}
