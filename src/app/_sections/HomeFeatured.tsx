import { ContentCard } from "@/components/ui/ContentCard";
import type { Translator } from "@/lib/i18n/translator";
import { englishWhereUntranslated, markEnglish } from "@/lib/translation/shown-language";

import { FeaturedCards } from "./FeaturedRail";
import { HomeSectionHead } from "./HomeSectionHead";

/**
 * A card on the homepage's featured rail. `category` is the HUMAN LABEL in the
 * reader's language ("Marian", "Mariana"), or "" for none — never the stored
 * category value. It is rendered verbatim.
 */
export type FeaturedPrayer = { id: string; title: string; category: string; slug: string };

const FALLBACK_PRAYERS: FeaturedPrayer[] = [
  { id: "fallback-1", title: "Pater Noster", category: "Dominical", slug: "pater-noster" },
  { id: "fallback-2", title: "Ave Maria", category: "Marian", slug: "ave-maria" },
  { id: "fallback-3", title: "Anima Christi", category: "Eucharistic", slug: "anima-christi" },
];

export function HomeFeatured({
  t,
  items,
  locale,
}: {
  t: Translator;
  items?: FeaturedPrayer[];
  /** The reader's language: the cards' titles are the stored English. */
  locale?: string;
}) {
  const prayers = items && items.length > 0 ? items : FALLBACK_PRAYERS;
  const fallback = prayers === FALLBACK_PRAYERS;
  return (
    <section className="vf-home-section" aria-labelledby="home-featured-title">
      <HomeSectionHead n={3} id="home-featured-title">
        {t("home.featured.title")}
      </HomeSectionHead>
      <FeaturedCards
        cards={prayers.map((p) => (
          <ContentCard
            key={p.id}
            href={`/prayers/${p.slug}`}
            title={p.title}
            lang={englishWhereUntranslated(locale, p.title, p.title)}
            // The category is in the reader's language; only the fallback cards' are English.
            metaLang={fallback ? markEnglish(locale) : undefined}
            titleAs="h3"
            // "General" names no type, as on the prayer library's own cards.
            meta={[p.category && p.category !== "General" ? p.category : null]}
            action={t("common.open")}
          />
        ))}
      />
    </section>
  );
}
