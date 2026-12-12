import type { Metadata } from "next";
import Link from "next/link";

import { ShareButton } from "@/components/ui/ShareButton";
import { MetaSeparator } from "@/components/ui/MetaSeparator";
import { WeekdayCycle } from "@/components/ui/WeekdayCycle";
import { CALENDAR_NAME_KEYS, calendarNoteKey } from "@/lib/content-shared/calendar/names";
import {
  calendarForParam,
  civilDate,
  parseCivilDate,
} from "@/lib/content-shared/liturgical-calendar";
import { weekdayAndDay } from "@/lib/i18n/months";
import { getTranslator } from "@/lib/i18n/server";
import { colon } from "@/lib/i18n/typography";
import { markEnglish } from "@/lib/translation/shown-language";

import { loadReadingsView } from "./load-readings";
import { MassChoice } from "./MassChoice";
import { ReadingSections } from "./ReadingSections";
import { TodayDateSync } from "./TodayDateSync";
import { buildReadingsView, calendarFromParam, longDate, parseDateParam } from "./readings-view";

export const dynamic = "force-dynamic";

type SearchParams = {
  date?: string;
  variant?: string;
  mass?: string;
  ascension?: string;
  calendar?: string;
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { date: dateParam, variant, mass, ascension, calendar } = await searchParams;
  const date = parseDateParam(dateParam);
  const view = buildReadingsView(date, {
    variant: variant ?? null,
    mass: mass ?? null,
    calendar: calendarFromParam(ascension, calendar),
  });
  // On a day of several Masses of its own (Christmas, Holy Thursday), the title names the
  // one shown: choosing another changes the readings, and a title that stayed the same
  // would leave the route announcer silent for a reader who cannot see the change.
  const active = view.masses.length > 1 ? view.masses.find((m) => m.isActive) : undefined;
  const { t, locale } = await getTranslator();
  const day = `${view.title}${active ? `, ${active.label}` : ""}`;
  return {
    title: `${day}${colon(locale)}${t("readings.massReadings")}`,
    description: `The Scripture readings of Holy Mass for ${longDate(date)}: ${view.title}.`,
  };
}

/**
 * The daily readings page (spec: readings displayed *inside* the app, not
 * merely an external link).
 *
 * The readings are ALWAYS computed from the calendar engine + the Lectionary
 * tables, so every day of every year renders whether or not the worker has
 * been near the database. A stored DailyReading row is an overlay only, and
 * only when it is PUBLISHED and carries text — a REVIEW skeleton must never
 * shadow readings the page can compute for itself.
 */
export default async function DailyReadingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { date: dateParam, variant, mass, ascension, calendar } = await searchParams;
  const date = parseDateParam(dateParam);
  const { t, locale } = await getTranslator();
  // The day's name, its Masses and their readings are English for every reader. On a page in
  // another language the whole article is marked so, and the page's own words are marked back.
  const english = markEnglish(locale);
  const own = english ? locale : undefined;

  const view = await loadReadingsView(date, {
    variant: variant ?? null,
    mass: mass ?? null,
    calendar: calendarFromParam(ascension, calendar),
  });
  const { framing } = view;
  // The date in the reader's language; the Vigil's line says "evening" after it, in English
  // like the Vigil's name.
  const ownDate = own && !view.isVigil ? weekdayAndDay(civilDate(view.date), locale) : null;
  // The calendar the address names (?calendar=), said on the page when it is not the
  // United States', the site's default.
  const shownCalendar = calendarForParam(calendar);
  const catholicResources = view.attribution.find((a) => a.source === "catholic-resources");

  return (
    <article className="vf-detail" lang={english}>
      {/* A visitor who named no usable date gets their OWN calendar date, not the
          server's UTC one, and on that day, from noon, the evening's Mass when no
          Mass was chosen. */}
      <TodayDateSync
        renderedDate={view.date}
        enabled={parseCivilDate(dateParam) === null}
        eveningHref={view.isVigil || !view.eveningByDefault ? null : view.eveningHref}
        massChosen={Boolean(mass || variant || ascension)}
      />

      <header className="vf-detail-header">
        <p className="vf-eyebrow" lang={own}>
          {t("readings.daily")}
        </p>
        <h1 className="vf-detail-title text-ink">{view.title}</h1>
        <p className="vf-detail-subtitle" lang={ownDate ? own : undefined}>
          {ownDate ?? view.dateLine}
        </p>
        <p className="vf-reading-meta" lang={own}>
          <span lang={english}>{framing.seasonLabel}</span>
          <MetaSeparator />
          {t("home.today.sundayCycle")} {framing.sundayCycle}
          <MetaSeparator />
          {t("home.today.weekdayCycle")} <WeekdayCycle cycle={framing.weekdayCycle as "I" | "II"} />
          {framing.isJubileeYear ? (
            <>
              <MetaSeparator />
              {t("home.today.jubileeYear")}
            </>
          ) : null}
        </p>
        <p className="vf-reading-meta vf-reading-meta-next" lang={own}>
          {t("readings.colour")} <span lang={english}>{framing.colorLabel}</span>
          {view.lectionaryNumber ? (
            <>
              <MetaSeparator />
              {t("readings.lectionary", { number: view.lectionaryNumber })}
            </>
          ) : null}
        </p>
        {shownCalendar && shownCalendar !== "roman-us" ? (
          <p className="vf-fineprint" lang={own}>
            {shownCalendar === "roman-general"
              ? t("api.calendar.generalRomanNote")
              : `${t(CALENDAR_NAME_KEYS[shownCalendar])}.${
                  calendarNoteKey(shownCalendar, null)
                    ? ` ${t(calendarNoteKey(shownCalendar, null)!)}`
                    : ""
                }`}
          </p>
        ) : null}
        <div className="vf-detail-actions" lang={own}>
          <ShareButton title={`${view.title}, ${ownDate ?? view.dateLine}`} />
        </div>
      </header>

      {/* The Masses of this date: its own formularies (Christmas vigil, night, dawn
          and day) and its evening Mass. Links, so each Mass has its own URL. */}
      {view.masses.length > 1 || view.formularies.length > 1 || view.massNote ? (
        <div className="vf-mass-choices">
          {view.masses.length > 1 ? (
            <MassChoice
              label={t("readings.mass")}
              navLabel={t("readings.massesOnDate")}
              options={view.masses}
              lang={own}
              optionLang={english}
            />
          ) : null}
          {view.formularies.length > 1 ? (
            <MassChoice
              label={t("readings.readings")}
              navLabel={t("readings.readingsOfMass")}
              options={view.formularies}
              lang={own}
              optionLang={english}
            />
          ) : null}
          {view.massNote ? <p className="vf-fineprint">{view.massNote}</p> : null}
        </div>
      ) : null}

      {!view.hasText && view.sections.length > 0 ? (
        <p className="vf-reading-notice" lang={own}>
          {t("readings.noText")}
        </p>
      ) : null}

      <ReadingSections
        sections={view.sections}
        sourceUrl={view.sourceUrl}
        sourceName={view.sourceName}
        words={{
          douayMisses: t("readings.douayMisses"),
          readItAt: t("readings.readItAt"),
          newTab: t("common.opensInNewTab"),
        }}
        wordsLang={own}
      />

      <footer className="vf-detail-footer">
        <Link href="/liturgical-calendar" className="vf-link-action" lang={own}>
          {t("home.readings.calendar")} <span aria-hidden="true">→</span>
        </Link>
      </footer>

      <div className="vf-credits vf-fineprint">
        {view.hasText ? (
          <p lang={own}>
            {t("readings.credit")} {t("readings.creditVerses")}
          </p>
        ) : null}
        {view.sourceUrl ? (
          <p lang={own}>
            {t("readings.forTheDay")}{" "}
            <a href={view.sourceUrl} target="_blank" rel="noopener noreferrer">
              {view.sourceName}
              <span aria-hidden="true"> ↗</span>
              <span className="sr-only"> {t("common.opensInNewTab")}</span>
            </a>
          </p>
        ) : null}
        {catholicResources ? <p>{catholicResources.note}</p> : null}
      </div>
    </article>
  );
}
