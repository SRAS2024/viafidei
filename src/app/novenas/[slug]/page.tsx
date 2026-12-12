import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SaveContentButton } from "@/components/profile";
import { PrayAlongButton } from "@/components/pray-along/PrayAlongButton";
import { Disclosure, GuidePrayers, PublishedDetail } from "@/components/ui";
import { PRAYER_LIST_FIELD, readingField, withPrayerList } from "@/components/ui/GuideSteps";
import { PrayerLinkedText } from "@/components/ui/PrayerLinkedText";
import {
  novenaBackgroundForDisplay,
  novenaTimingFacts,
  toDisclosureItems,
} from "@/lib/content-shared/structured-content";
import { translateFacts } from "@/lib/content-shared/detail-labels";
import { getPublishedBySlug, buildPublishedMetadata } from "@/lib/data/published";
import { requestLocale } from "@/lib/i18n/request-locale";
import { getTranslator } from "@/lib/i18n/server";
import { colon } from "@/lib/i18n/typography";
import { loadPrayersForText } from "@/lib/data/prayer-sets";
import { displayItem } from "@/lib/translation/display";
import { localizeItem, localizePrayers } from "@/lib/translation/localize";
import { shownValueLang } from "@/lib/translation/shown-language";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return buildPublishedMetadata(await getPublishedBySlug("NOVENA", slug));
}

/**
 * The prayers of a novena: its own `relatedPrayers` together with the prayers
 * its days name ("Begin with the Sign of the Cross, one Our Father, one Hail
 * Mary and the Apostles' Creed"), in the order the days first name them. Each
 * opens inline from the day that names it and is listed below the days, with
 * the Latin / Greek chips. A novena whose days name no prayer and that lists
 * none has no prayer list: the Our Father, Hail Mary and Glory Be used to be
 * shown for every such novena (26 of 31), though their days never pray them.
 */
async function novenaPrayers(payload: Record<string, unknown>) {
  const dayTexts = (toDisclosureItems(payload.days) ?? []).map((d) => d.body);
  return loadPrayersForText(payload.relatedPrayers, dayTexts, { matchCase: true });
}

/** A day's link to its authorized text, when the record gives one. */
function authorizedTextUrl(day: unknown): string | null {
  if (typeof day !== "object" || day === null) return null;
  const url = (day as Record<string, unknown>).authorizedTextUrl;
  return typeof url === "string" && /^https:\/\//.test(url) ? url : null;
}

/**
 * The novena with its background as the page should say it, before it is put into
 * the reader's language, so that a translation is of what is shown.
 */
function withBackgroundForDisplay<T extends { payload: Record<string, unknown> }>(item: T): T {
  const { background } = item.payload;
  if (typeof background !== "string") return item;
  return {
    ...item,
    payload: { ...item.payload, background: novenaBackgroundForDisplay(background) },
  };
}

/**
 * A novena's page, the practical material first: the title, when it begins and
 * ends, its summary, each day as a dropdown ("Day 1 · All mankind, especially
 * sinners") holding that day's prayer, the prayers the days pray, and then the
 * background. The stored subtitle repeats the start date, and "Intention",
 * "Structure: nine_days" and "Duration: 9 days" told the reader nothing the days
 * do not.
 */
export default async function NovenaDetailPage({ params }: Props) {
  const { slug } = await params;
  const stored = await getPublishedBySlug("NOVENA", slug);
  if (!stored) notFound();
  const item = await localizeItem(withBackgroundForDisplay(stored));
  if (!item) notFound();

  // Chosen from the stored days; shown in the reader's language like the
  // novena itself (src/lib/translation).
  const { prayers: named, ordered } = await novenaPrayers(item.payload);
  const prayers = await localizePrayers(named);
  const { t } = await getTranslator();
  // When it is kept, in the reader's language once that line has been translated.
  const kept = displayItem(item).payload.typicalStartDate;
  const keptLang = shownValueLang(requestLocale(), kept, item.payload.typicalStartDate);

  return (
    <PublishedDetail
      t={t}
      item={withPrayerList(item, prayers)}
      showSubtitle={false}
      factItems={translateFacts(
        novenaTimingFacts(kept).map((fact) => ({ ...fact, valueLang: keptLang })),
        t,
      )}
      primaryFields={["purpose", "intentions", "days", PRAYER_LIST_FIELD, "background"]}
      headings={{ [PRAYER_LIST_FIELD]: null }}
      fieldRenderers={{
        // A day is set as prayer whether or not it names one of the novena's
        // prayers, so that every novena's versicles and stanzas read the same.
        days: (value) => {
          const days = toDisclosureItems(value);
          const raw = Array.isArray(item.payload.days) ? item.payload.days : [];
          // The Divine Mercy novena: each day's title is its intention, set apart
          // inside the day from the prayers the day prays.
          const intentions = item.payload.dayTitlesAreIntentions === true;
          return days ? (
            <div className="vf-disclosure-list">
              {days.map((day, i) => {
                const url = authorizedTextUrl(raw[i]);
                const dayName = t("novena.day.number", { n: i + 1 });
                const prayer = <PrayerLinkedText text={day.body} prayers={prayers} matchCase />;
                return (
                  <Disclosure
                    key={i}
                    title={day.title}
                    eyebrow={day.eyebrow}
                    // Beside the day whether it is open or not: the day's received text
                    // where those who hold it publish it, never copied here.
                    aside={
                      url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vf-novena-day-link"
                          // The name starts with the words shown, then says whose page it is.
                          aria-label={`${t("novena.day.authorizedText")}, ${t("novena.day.authorizedTextOf", { day: dayName })} ${t("common.opensInNewTab")}`}
                        >
                          {t("novena.day.authorizedText")}
                        </a>
                      ) : null
                    }
                    // Beside the day's title once it is open: prays this day alone.
                    action={
                      <PrayAlongButton
                        target={{ kind: "novena", slug, day: i + 1 }}
                        title={
                          day.eyebrow ? `${day.eyebrow}${colon(t.locale)}${day.title}` : day.title
                        }
                      />
                    }
                  >
                    {intentions ? (
                      <>
                        <section
                          className="vf-novena-part"
                          aria-labelledby={`day-${i + 1}-intention`}
                        >
                          <h3 id={`day-${i + 1}-intention`} className="vf-novena-part-label">
                            {t("novena.day.intention")}
                          </h3>
                          <p className="vf-reading">{day.title}</p>
                        </section>
                        <section
                          className="vf-novena-part"
                          aria-labelledby={`day-${i + 1}-prayers`}
                        >
                          <h3 id={`day-${i + 1}-prayers`} className="vf-novena-part-label">
                            {t("novena.day.prayers")}
                          </h3>
                          {prayer}
                        </section>
                      </>
                    ) : (
                      prayer
                    )}
                  </Disclosure>
                );
              })}
            </div>
          ) : null;
        },
        background: readingField(prayers),
        [PRAYER_LIST_FIELD]: () => (
          <GuidePrayers prayers={prayers} heading="Prayers of this novena" ordered={ordered} />
        ),
      }}
      action={<SaveContentButton contentType="NOVENA" slug={slug} />}
      linkedPrayers={prayers}
    />
  );
}
