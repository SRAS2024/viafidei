"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import { LogInLink } from "@/components/profile/logged-out";
import type { LoggedOutLabels } from "@/components/profile/logged-out-labels";
import { FactList } from "@/components/ui/FactList";
import { MetaSeparator } from "@/components/ui/MetaSeparator";
import { useVisitMoment } from "@/components/ui/useLocalToday";
import { WeekdayCycle } from "@/components/ui/WeekdayCycle";
import {
  ascensionNote,
  civilDate,
  FIRST_CALENDAR_DATE,
  LAST_CALENDAR_DATE,
  liturgicalColorLabel,
  liturgicalObligationLabel,
  liturgicalRankLabel,
  CALENDAR_PARAMS,
  movedSolemnity,
  parseCivilDate,
  resolveLiturgicalDay,
} from "@/lib/content-shared/liturgical-calendar";
import { isChurchChoice, normalizeChurch } from "@/lib/content-shared/calendar/churches";
import {
  countryFromTimeZone,
  deviceTimeZone,
  GB_NATIONS,
  isHawaiiTimeZone,
  isCountryCode,
  KNOWN_COUNTRIES,
  regionFor,
} from "@/lib/content-shared/calendar/region";
import type { FrameDay } from "@/lib/content-shared/calendar/frame";
import { calendarNoteKey } from "@/lib/content-shared/calendar/names";
import { frameOf, paschaOf, resolveCalendarSpec } from "@/lib/content-shared/calendar/registry";
import { prefersEveningMass } from "@/lib/content-shared/mass-default";
import type { Locale } from "@/lib/i18n/locales";
import { weekdayAndDay } from "@/lib/i18n/months";
import { markEnglish } from "@/lib/translation/page-language";

import { CalendarPanelSkeleton } from "./CalendarPanelSkeleton";
import { saveCalendarChoice, type ChoiceOutcome } from "./save-choice";
import { CalendarReadings, type CalendarReadingsWords } from "./CalendarReadings";

function longDate(date: Date): string {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** "Many countries keep the Ascension of the Lord on Sunday, May 9, 2027 instead." */
function movedSentence(date: Date, locale: string, strings: CalendarStrings): string | null {
  const moved = movedSolemnity(date);
  if (!moved) return null;
  const feast = {
    epiphany: strings.feastEpiphany,
    ascension: strings.feastAscension,
    "corpus-christi": strings.feastCorpusChristi,
  }[moved.feast];
  if (moved.today) return strings.movedToday.replace("{feast}", feast);
  let when: string;
  try {
    when = new Intl.DateTimeFormat(locale, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(moved.other);
  } catch {
    when = longDate(moved.other);
  }
  return strings.movedOn.replace("{feast}", feast).replace("{date}", when);
}

/** The vestment colours themselves, whatever the page's theme. The name is always beside it. */
const SWATCH: Record<string, string> = {
  White: "#f5f0e1",
  Green: "#3f6f4f",
  Violet: "#5b3a78",
  Red: "#9b2c2c",
  Rose: "#d98ca0",
};

/** Persists the Church globally (same client-cookie mechanism as the settings picker). */
function persistChurchCookie(church: string) {
  if (typeof document === "undefined") return;
  document.cookie = `vf_rite=${church}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}

/** Keeps the chosen Church and country in the page's address, so it can be shared and Back works. */
function writeToUrl(name: "church" | "country", value: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  // Always named once chosen ("auto" for an automatic country), so a page restored from
  // the router's cache can tell the visitor's choice from the first render's (see below).
  url.searchParams.set(name, value ?? "auto");
  // A null state lets Next's router adopt the new address (its own state would make it
  // keep the old one), so Back comes back to this Church and country, not the first render's.
  window.history.replaceState(null, "", url);
}

/** Remembers a chosen country (cleared at sign-out with the Church); none = automatic. */
function persistCountryCookie(country: string | null) {
  if (typeof document === "undefined") return;
  document.cookie = country
    ? `vf_country=${country}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`
    : "vf_country=; Path=/; Max-Age=0; SameSite=Lax";
}

/** Country names in the page's language, A to Z. */
/** A country's name in the page's language ("United Kingdom" for a time zone's "GB"). */
function regionName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale, "en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Country names in the page's language, A to Z. The United Kingdom is listed as its four
 * nations, which keep different calendars (GB_NATIONS; names from `nations`).
 */
function countryOptions(
  locale: string,
  nations: Record<(typeof GB_NATIONS)[number], string>,
): { value: string; label: string }[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale, "en"], { type: "region" });
  } catch {
    names = null;
  }
  const nationCodes: readonly string[] = GB_NATIONS;
  return KNOWN_COUNTRIES.filter((value) => value !== "GB")
    .map((value) => ({
      value,
      label: nationCodes.includes(value)
        ? nations[value as (typeof GB_NATIONS)[number]]
        : (names?.of(value) ?? value),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

export interface CalendarStrings {
  /** The date field's name. */
  chooseDate: string;
  /** The names of the Latin day's facts. What they say is English for every reader. */
  facts: {
    rank: string;
    colour: string;
    sundayCycle: string;
    weekdayCycle: string;
    jubileeYear: string;
  };
  /** The words around the day's readings. */
  readings: CalendarReadingsWords;
  /** The Church menu's name. */
  church: string;
  /** The country menu's name. */
  country: string;
  /** "Automatic ({country})": the time zone's country. */
  countryAutomatic: string;
  /** "Automatic", when the time zone names no country. */
  countryAutomaticUnknown: string;
  /** The General Roman Calendar is shown, and the country's own celebrations are not. */
  generalRomanNote: string;
  notYet: string;
  chooseChurch: string;
  orthodoxEaster: string;
  /** "Pascha (Easter) {year}" */
  pascha: string;
  paschaSource: string;
  officialCalendar: string;
  /** A Byzantine Church's day frame: what is shown, and the labels of its facts. */
  frame: {
    only: string;
    season: string;
    fast: string;
    tone: string;
    matinsGospel: string;
    greatFeast: string;
    checked: string;
    /** Season and fast labels in the page's language, by key (English names otherwise). */
    seasons: Record<string, string>;
    fasts: Record<string, string>;
    /** "kept voluntarily, not an obligation" */
    voluntary: string;
    /** "Day of obligation" */
    obligation: string;
  };
  /** Each computed Latin calendar's name ("Roman Calendar for Canada"). */
  calendarNames: Record<string, string>;
  /** The note a calendar's answer carries (see calendarNoteKey), by its dictionary key. */
  calendarNotes: Record<string, string>;
  /** The United Kingdom's nations in the Country menu. */
  nations: Record<(typeof GB_NATIONS)[number], string>;
  /** "Many countries keep {feast} on {date} instead." */
  movedOn: string;
  /** "Many countries keep {feast} today instead." */
  movedToday: string;
  feastEpiphany: string;
  feastAscension: string;
  feastCorpusChristi: string;
  /** Said when the account could not keep a choice. */
  saveFailed: string;
  /** The same when the member is logged in here no more: this browser keeps it. */
  loggedOut: LoggedOutLabels;
}

const ENGLISH: CalendarStrings = {
  chooseDate: "Choose a date",
  facts: {
    rank: "Rank",
    colour: "Liturgical color",
    sundayCycle: "Sunday cycle",
    weekdayCycle: "Weekday cycle",
    jubileeYear: "Jubilee Year",
  },
  readings: {
    mass: "Mass",
    massesOnDate: "Masses on this date",
    readings: "Readings",
    readingsOfMass: "Readings of this Mass",
    lectionary: "Lectionary {number}",
    noText:
      "The verified text of these readings is not yet available in the public-domain translation used here. The citations are shown below; the full text is available from the source.",
    credit: "Scripture text: the Douay-Rheims (Challoner) translation, in the public domain.",
    ownPage: "Open these readings on their own page",
    failed: "The readings could not be loaded just now.",
    loading: "Loading the readings of the day…",
    douayMisses:
      "The Douay-Rheims numbers this passage differently from the Lectionary, so its text is not shown here.",
    readItAt: "Read it at {source}",
    newTab: "(opens in a new tab)",
  },
  church: "Church",
  country: "Country",
  countryAutomatic: "Automatic ({country})",
  countryAutomaticUnknown: "Automatic (choose your country)",
  generalRomanNote:
    "This is the General Roman Calendar. Your country may keep the Epiphany, the Ascension, Corpus Christi and other solemnities on another day, often the nearest Sunday, and its own proper celebrations are not yet included: follow your diocese's calendar.",
  notYet: "The calendar of this Church is not yet available in Via Fidei.",
  chooseChurch:
    "Byzantine is a family of Churches. Choose your Byzantine Catholic Church to see its calendar.",
  orthodoxEaster:
    "In this country the Catholic Church keeps Easter, in some or all places, on the Orthodox date. Its calendar is not yet in Via Fidei.",
  pascha: "Pascha (Easter) {year}",
  paschaSource: "Date confirmed by",
  officialCalendar: "This Church's own calendar",
  frame: {
    only: "Shown here: this Church's great feasts, the movable cycle around Pascha and its fasting seasons. The saints of each day and the readings are not yet in Via Fidei.",
    season: "Season",
    fast: "Fasting season",
    tone: "Tone of the week",
    matinsGospel: "Resurrection Gospel at Matins",
    greatFeast: "Great feast",
    checked: "Checked against",
    seasons: {},
    fasts: {},
    voluntary: "kept voluntarily, not an obligation",
    obligation: "Day of obligation",
  },
  calendarNames: {
    "roman-us": "Roman Calendar for the United States",
    "roman-general": "General Roman Calendar",
    "roman-ca": "Roman Calendar for Canada",
    "roman-gb-eng": "Roman Calendar for England",
    "roman-gb-wls": "Roman Calendar for Wales",
    "roman-ie": "Roman Calendar for Ireland",
    "roman-au": "Roman Calendar for Australia",
    "roman-nz": "Roman Calendar for New Zealand",
    "roman-ph": "Roman Calendar for the Philippines",
  },
  calendarNotes: {
    "api.calendar.phPropersNote":
      "Some proper celebrations of the Philippines are not yet included.",
    "api.calendar.gbNationNote":
      "This is the calendar for England; Wales, Scotland and Northern Ireland keep their own.",
    "api.calendar.nzPropersNote": "Some proper celebrations of New Zealand are not yet included.",
    "api.calendar.auPropersNote":
      "Some proper celebrations of Australia, such as Australia Day and Anzac Day, are not yet included.",
  },
  nations: {
    "GB-ENG": "United Kingdom: England",
    "GB-WLS": "United Kingdom: Wales",
    "GB-SCT": "United Kingdom: Scotland",
    "GB-NIR": "United Kingdom: Northern Ireland",
  },
  movedOn: "Many countries keep {feast} on {date} instead.",
  movedToday: "Many countries keep {feast} today instead.",
  feastEpiphany: "the Epiphany of the Lord",
  feastAscension: "the Ascension of the Lord",
  feastCorpusChristi: "the Most Holy Body and Blood of Christ (Corpus Christi)",
  saveFailed: "Your choice could not be saved. Please try again.",
  loggedOut: {
    signedOut: "You have been logged out, so this choice is kept in this browser only.",
    logInNewTab: "Log in (opens in a new tab)",
  },
};

export type ChurchGroup = { label: string; options: { value: string; label: string }[] };

/**
 * Interactive liturgical calendar.
 *
 * Defaults to the visitor's local date (device timezone) and lets them pick
 * any day to see its season, liturgical colour, lectionary cycles, and that
 * day's Mass readings, shown under it. The computed day is the Latin Church's
 * calendar for the Dioceses of the United States. Another Church is never shown
 * Roman data: it shows only what the calendar registry has verified for it (the
 * date of Pascha, where its own source confirms it) and says plainly that the rest
 * of its calendar is not yet in Via Fidei, with a link to its own calendar where
 * one is online. "Byzantine" is a family of Churches: it asks which one.
 *
 * A date with an evening Mass (a Saturday, or the eve of a holy day) offers both
 * Masses and shows the readings of its own, except on the visitor's current day from
 * noon, when it opens on the evening's (CalendarReadings). The day is the visit's: it
 * moves on when the visitor comes back to the page, never under someone reading it.
 */
export function LiturgicalCalendarBrowser({
  churches,
  initialChurch,
  initialCountry = null,
  saveToAccount = false,
  locale = "en",
  strings = ENGLISH,
  loadingLabel,
  outOfRangeLabel = "This calendar covers the years {first} to {last}.",
}: {
  /** The menu's Churches, grouped by tradition. */
  churches: ChurchGroup[];
  initialChurch: string;
  /** A country the visitor chose (the address's or the cookie's); none = from the time zone. */
  initialCountry?: string | null;
  /** A signed-in member: choices are also saved to the account. */
  saveToAccount?: boolean;
  /** The page's language, for country names. */
  locale?: string;
  strings?: CalendarStrings;
  /** What a screen reader is told until the device's date has been read. */
  loadingLabel: string;
  /** What the date's hint says of a year the calendar does not cover. */
  outOfRangeLabel?: string;
}) {
  // Null until mounted, so server and client render the same initial markup, and
  // the calendar follows the day until the visitor picks one of their own.
  const visit = useVisitMoment();
  const today = visit?.day ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  // What the field holds while it is being edited, which is not yet a date to show:
  // a typed year passes through 0002, 0020 and 0202 on its way to 2027. The result
  // and its announcement wait for a whole date, and the field keeps what was typed.
  const [typed, setTyped] = useState<string | null>(null);
  const [church, setChurch] = useState(() => normalizeChurch(initialChurch));
  const dateId = useId();
  const dateHintId = useId();
  const churchId = useId();
  const countryId = useId();
  const [chosenCountry, setChosenCountry] = useState<string | null>(
    isCountryCode(initialCountry) ? initialCountry : null,
  );
  // What became of the last choice, when the account could not keep it: said in the live
  // region and shown.
  const [unsaved, setUnsaved] = useState<Exclude<ChoiceOutcome, "saved"> | null>(null);
  const onOutcome = (outcome: ChoiceOutcome) => setUnsaved(outcome === "saved" ? null : outcome);
  const notSaved = {
    failed: strings.saveFailed,
    logged_out: strings.loggedOut.signedOut,
  };
  // Back to this page can restore it from the router's cache, with the props of its first
  // render; the address keeps the latest choice (writeToUrl), so it wins once mounted.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const askedChurch = params.get("church");
    if (askedChurch) {
      const next = normalizeChurch(askedChurch);
      if (isChurchChoice(next)) setChurch(next);
    }
    const askedCountry = params.get("country");
    if (askedCountry === "auto") setChosenCountry(null);
    else if (askedCountry && isCountryCode(askedCountry.toUpperCase())) {
      setChosenCountry(askedCountry.toUpperCase());
    }
  }, []);
  // Read on the device, after mounting (the panel waits for the device's date anyway).
  const zoneCountry = useMemo(() => countryFromTimeZone(deviceTimeZone()), []);
  const countries = useMemo(
    () => countryOptions(locale, strings.nations),
    [locale, strings.nations],
  );

  // The calendar's own line (its name, its note) is said when the calendar changes, not
  // again with every date: `announced` is the calendar last said, set after each render.
  const announced = useRef<string | null>(null);
  const shownCalendar = useRef<string | null>(null);
  useEffect(() => {
    announced.current = shownCalendar.current;
  });

  const iso = picked ?? today;
  if (!iso) return <CalendarPanelSkeleton loadingLabel={loadingLabel} />;

  const date = civilDate(iso);
  // The full resolver (not `liturgicalDay`): the browser names the celebration
  // actually observed that day and its rank, which is what the readings are
  // keyed on.
  const region = regionFor(chosenCountry, deviceTimeZone());
  // A time zone that names no country is "unknown": the General Roman Calendar, said so,
  // never the United States'.
  const unknownRegion = region.source === "unknown";
  const latin = resolveCalendarSpec("roman", region.country, { unknownRegion });
  // The Latin calendar that answers: the United States', a national one, or the General.
  const engine = latin.engine ?? "roman-general";
  const general = engine === "roman-general";
  const national = engine !== "roman-us" && !general;
  const calendarOpts = engine === "roman-us" ? undefined : { calendar: engine };
  const day = resolveLiturgicalDay(date, calendarOpts);
  // A national calendar is named with its source; England's, reached from the time zone
  // alone, says that Wales, Scotland and Northern Ireland keep their own.
  const noteKey = calendarNoteKey(engine, latin.country);
  // The note names the country where there is one ("This is the calendar for England…").
  const calendarLine = national
    ? noteKey && strings.calendarNotes[noteKey]
      ? strings.calendarNotes[noteKey]
      : `${strings.calendarNames[engine] ?? engine}.`
    : null;
  const calendarKey = `${engine}|${latin.country ?? ""}`;
  shownCalendar.current = calendarKey;
  const newCalendar = announced.current !== calendarKey;
  const dateLine = weekdayAndDay(date, locale);
  // The Latin day's name, season, rank and colour are English for every reader, marked so.
  const english = markEnglish(locale);
  const zoneName = zoneCountry
    ? (countries.find((c) => c.value === zoneCountry)?.label ?? regionName(zoneCountry, locale))
    : null;
  const churchLabel =
    churches.flatMap((g) => g.options).find((o) => o.value === church)?.label ?? church;
  const colors = liturgicalColorLabel(day);
  const rank = liturgicalRankLabel(day);
  // Holy days are each country's to set: only the United States' are verified, and in
  // Hawaii January 1, August 15 and November 1 are not (the Diocese of Honolulu's norm).
  // "GB" from the time zone alone: England's holy days hold in England and Wales only.
  const obligation = general
    ? null
    : latin.country === "GB"
      ? day.isHolyDayOfObligation
        ? "Holy day of obligation in England and Wales"
        : null
      : liturgicalObligationLabel(day, { hawaii: isHawaiiTimeZone(deviceTimeZone()) });
  const ascension = ascensionNote(date, calendarOpts);
  // The General Roman Calendar's weekday Epiphany, Ascension or Corpus Christi, which many
  // countries keep on a Sunday: said on both days.
  const moved = general ? movedSentence(date, locale, strings) : null;
  const isOther = church !== "roman" || !latin.engine;
  const other = isOther
    ? otherChurchInfo(church, region.country, unknownRegion, date, strings, locale as Locale)
    : null;
  // One live region for every answer, so a change between the Latin Church and another
  // is announced like any other change (a region mounted with its words is not).
  // English names inside it are marked lang="en", so a screen reader says them in an
  // English voice on a page in another language.
  const summary: ReactNode = other ? (
    <>
      {`${dateLine}: ${churchLabel}. `}
      {frameSummary(other.frame, strings)}
      {`${other.message}${other.paschaLine ? ` ${other.paschaLabel}: ${other.paschaLine}.` : ""}`}
    </>
  ) : (
    <>
      {`${dateLine}: `}
      <span lang={english}>{`${day.celebration}. ${day.seasonLabel}.`}</span>
      {` ${strings.facts.colour} `}
      <span lang={english}>{`${colors}.${ascension ? ` ${ascension}` : ""}`}</span>
      {`${moved ? ` ${moved}` : ""}${general && newCalendar ? ` ${strings.generalRomanNote}` : ""}${calendarLine && newCalendar ? ` ${calendarLine}` : ""}`}
    </>
  );
  // A whole year, not a year on its way, that the calendar does not cover. Safari's year
  // takes six digits and stays where it is, so 2027 and one digit more reads 20271.
  const outOfRange = typed !== null && /^[1-9]\d{3,}-/.test(typed) && !parseCivilDate(typed);

  return (
    <div className="vf-calendar-panel">
      <div className="vf-calendar-controls">
        <div>
          <label htmlFor={dateId} className="vf-label">
            {strings.chooseDate}
          </label>
          <input
            id={dateId}
            type="date"
            value={typed ?? iso}
            min={FIRST_CALENDAR_DATE}
            max={LAST_CALENDAR_DATE}
            aria-invalid={outOfRange || undefined}
            aria-describedby={outOfRange ? dateHintId : undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              if (parseCivilDate(e.target.value)) setPicked(e.target.value);
            }}
            onBlur={() => {
              // The field goes back to the date the result shows. Emptied, it goes
              // back to today.
              if (typed === "") setPicked(null);
              setTyped(null);
            }}
            className="vf-input"
          />
          <p id={dateHintId} role="status" className="vf-fineprint vf-calendar-date-hint">
            {outOfRange
              ? outOfRangeLabel
                  .replace("{first}", FIRST_CALENDAR_DATE.slice(0, 4))
                  .replace("{last}", LAST_CALENDAR_DATE.slice(0, 4))
              : ""}
          </p>
        </div>
        <div>
          <label htmlFor={churchId} className="vf-label">
            {strings.church}
          </label>
          <select
            id={churchId}
            value={church}
            onChange={(e) => {
              const next = normalizeChurch(e.target.value);
              setChurch(next);
              persistChurchCookie(next);
              setUnsaved(null);
              if (saveToAccount) saveCalendarChoice({ church: next }, onOutcome);
              writeToUrl("church", next);
            }}
            className="vf-input"
          >
            {churches.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={countryId} className="vf-label">
            {strings.country}
          </label>
          <select
            id={countryId}
            value={chosenCountry ?? ""}
            onChange={(e) => {
              const next = isCountryCode(e.target.value) ? e.target.value : null;
              setChosenCountry(next);
              persistCountryCookie(next);
              setUnsaved(null);
              if (saveToAccount) saveCalendarChoice({ calendarCountry: next }, onOutcome);
              writeToUrl("country", next);
            }}
            className="vf-input"
          >
            <option value="">
              {zoneName
                ? strings.countryAutomatic.replace("{country}", zoneName)
                : strings.countryAutomaticUnknown}
            </option>
            {/* A choice saved before the nations were listed: the United Kingdom, answered
                with England's calendar, kept so the menu says what the page shows. */}
            {chosenCountry === "GB" ? (
              <option value="GB">
                {`${regionName("GB", locale)} (${strings.calendarNames["roman-gb-eng"] ?? "England"})`}
              </option>
            ) : null}
            {countries.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="vf-calendar-result">
        {/* Changing the date, the Church or the country replaces everything below; this
            says what it became. */}
        <p className="sr-only" role="status">
          {summary}
          {unsaved ? ` ${notSaved[unsaved]}` : null}
        </p>
        {unsaved ? (
          <p className="vf-fineprint vf-calendar-note" aria-hidden="true">
            {notSaved[unsaved]}
          </p>
        ) : null}
        {/* A line of its own: Safari's accessibility tree loses what follows something hidden
            from it on the same line. */}
        {unsaved === "logged_out" ? (
          <p className="vf-fineprint">
            <LogInLink label={strings.loggedOut.logInNewTab} />
          </p>
        ) : null}
        {other ? (
          <OtherChurchDay label={churchLabel} dateLine={dateLine} info={other} strings={strings} />
        ) : (
          <>
            <div className="vf-calendar-season">
              <span
                aria-hidden="true"
                className="vf-swatch"
                style={{ backgroundColor: SWATCH[day.color] ?? "#cccccc" }}
              />
              <p className="vf-eyebrow" lang={english}>
                {day.seasonLabel}
              </p>
            </div>
            <h2 className="vf-calendar-title text-ink" lang={english}>
              {day.celebration}
            </h2>
            <p className="vf-calendar-date">{dateLine}</p>

            <FactList
              items={[
                {
                  label: strings.facts.rank,
                  valueLang: english,
                  value: obligation ? (
                    <>
                      {rank}
                      <MetaSeparator />
                      {obligation}
                    </>
                  ) : (
                    rank
                  ),
                },
                { label: strings.facts.colour, value: colors, valueLang: english },
                { label: strings.facts.sundayCycle, value: day.sundayCycle },
                {
                  label: strings.facts.weekdayCycle,
                  value: <WeekdayCycle cycle={day.weekdayCycle} />,
                },
                day.isJubileeYear
                  ? { label: strings.facts.jubileeYear, value: String(date.getUTCFullYear()) }
                  : null,
              ]}
            />

            {ascension ? (
              <p className="vf-fineprint vf-calendar-note" lang={english}>
                {ascension}
              </p>
            ) : null}
            {moved ? <p className="vf-fineprint vf-calendar-note">{moved}</p> : null}
            {general ? (
              <p className="vf-fineprint vf-calendar-note">{strings.generalRomanNote}</p>
            ) : null}
            {calendarLine ? (
              <p className="vf-fineprint vf-calendar-note">
                {calendarLine}
                {latin.officialCalendar ? (
                  <>
                    {" "}
                    <a href={latin.officialCalendar.url} className="vf-link" lang="en">
                      {latin.officialCalendar.title}
                    </a>{" "}
                    <span lang="en">({latin.officialCalendar.publisher})</span>
                  </>
                ) : null}
              </p>
            ) : null}

            {/* The day's Mass readings, computed on the server from the Lectionary tables as
            its readings page computes them, with the official source on that page. */}
            <CalendarReadings
              key={engine}
              calendarParam={CALENDAR_PARAMS[engine]}
              date={iso}
              dateLine={dateLine}
              words={strings.readings}
              locale={locale}
              preferEvening={prefersEveningMass(iso, visit)}
              calendarNote={ascension}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** A frame's season and fast in the page's language, or its English names marked so. */
function frameLabels(day: FrameDay, strings: CalendarStrings) {
  const season = strings.frame.seasons[day.season];
  const fast = day.fast ? strings.frame.fasts[day.fast.key] : undefined;
  return {
    season: season ? <>{season}</> : <span lang="en">{day.seasonLabel}</span>,
    fast: day.fast ? (
      <>
        {fast ?? <span lang="en">{day.fast.name}</span>}
        {day.fast.voluntary ? ` (${strings.frame.voluntary})` : null}
      </>
    ) : null,
  };
}

/** The frame said in the live region: the day's commemorations, season and fast. */
function frameSummary(frame: ReturnType<typeof frameOf>, strings: CalendarStrings): ReactNode {
  if (!frame) return null;
  const { day } = frame;
  const labels = frameLabels(day, strings);
  return (
    <>
      {day.commemorations.map((c, i) => (
        <span key={c.key}>
          {i > 0 ? "; " : null}
          <span lang="en">{c.name}</span>
          {c.obligation ? ` (${strings.frame.obligation})` : null}
        </span>
      ))}
      {day.commemorations.length > 0 ? ". " : null}
      {`${strings.frame.season}: `}
      {labels.season}
      {". "}
      {labels.fast ? (
        <>
          {`${strings.frame.fast}: `}
          {labels.fast}
          {". "}
        </>
      ) : null}
      {day.tone !== null ? `${strings.frame.tone}: ${day.tone}. ` : null}
      {day.matinsGospel !== null ? `${strings.frame.matinsGospel}: ${day.matinsGospel}. ` : null}
    </>
  );
}

/** What is verified for a Church (or the Latin Church in an Orthodox-Easter country). */
function otherChurchInfo(
  church: ReturnType<typeof normalizeChurch>,
  country: string | null,
  unknownRegion: boolean,
  date: Date,
  strings: CalendarStrings,
  locale: Locale,
) {
  const spec = resolveCalendarSpec(church, country, { unknownRegion });
  const year = date.getUTCFullYear();
  const pascha = paschaOf(spec, year);
  const frame = frameOf(spec, date);
  const message = frame
    ? strings.frame.only
    : spec.reason === "choose-church"
      ? strings.chooseChurch
      : spec.reason === "orthodox-easter-region"
        ? strings.orthodoxEaster
        : strings.notYet;
  return {
    spec,
    pascha,
    frame,
    message,
    paschaLabel: strings.pascha.replace("{year}", String(year)),
    paschaLine: pascha ? weekdayAndDay(civilDate(pascha.date), locale) : null,
  };
}

/**
 * A Church whose whole day is not yet in Via Fidei: its name, what is verified for it
 * (Pascha, with the source that confirms it), and its own calendar where one is online.
 * Nothing Roman is shown here.
 */
function OtherChurchDay({
  label,
  dateLine,
  info,
  strings,
}: {
  label: string;
  dateLine: string;
  info: ReturnType<typeof otherChurchInfo>;
  strings: CalendarStrings;
}) {
  const { spec, pascha, frame, message, paschaLabel, paschaLine } = info;
  const day = frame?.day ?? null;
  const labels = day ? frameLabels(day, strings) : null;
  return (
    <>
      {day && labels ? (
        <div className="vf-calendar-season">
          <p className="vf-eyebrow">{labels.season}</p>
        </div>
      ) : null}
      <h2 className="vf-calendar-title text-ink">{label}</h2>
      <p className="vf-calendar-date">{dateLine}</p>
      {day && day.commemorations.length > 0 ? (
        // role="list": Safari stops announcing a list whose bullets are styled away.
        <ul className="vf-calendar-commemorations" role="list">
          {day.commemorations.map((c) => (
            <li key={c.key}>
              <span lang="en">{c.name}</span>
              {c.rank === "great-feast" || c.rank === "pascha" ? (
                <>
                  <MetaSeparator />
                  {strings.frame.greatFeast}
                </>
              ) : null}
              {c.obligation ? (
                <>
                  <MetaSeparator />
                  {strings.frame.obligation}
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {day ? (
        <FactList
          items={[
            labels?.fast ? { label: strings.frame.fast, value: labels.fast } : null,
            day.tone !== null ? { label: strings.frame.tone, value: String(day.tone) } : null,
            day.matinsGospel !== null
              ? { label: strings.frame.matinsGospel, value: String(day.matinsGospel) }
              : null,
          ]}
        />
      ) : null}
      <p className="vf-panel-text vf-calendar-church-note">{message}</p>
      {frame ? (
        <p className="vf-fineprint vf-calendar-note">
          {strings.frame.checked}:{" "}
          <a href={frame.source.url} rel="noopener" lang="en">
            {frame.source.publisher}, {frame.source.title}
          </a>
        </p>
      ) : null}
      {pascha && paschaLine ? (
        <>
          <FactList items={[{ label: paschaLabel, value: paschaLine }]} />
          {pascha.source && pascha.source.publisher !== frame?.source.publisher ? (
            <p className="vf-fineprint vf-calendar-note">
              {strings.paschaSource}:{" "}
              <a href={pascha.source.url} rel="noopener">
                {pascha.source.publisher}, {pascha.source.title}
              </a>
            </p>
          ) : null}
        </>
      ) : null}
      {/* Once is enough when the Church's own calendar is the source just named. */}
      {/* Once is enough: a frame already links the Church's own calendar of that year. */}
      {spec.officialCalendar && !frame && spec.officialCalendar.url !== pascha?.source?.url ? (
        <p className="vf-fineprint vf-calendar-note">
          <a href={spec.officialCalendar.url} rel="noopener">
            {strings.officialCalendar}
          </a>{" "}
          ({spec.officialCalendar.publisher}, {spec.officialCalendar.title})
        </p>
      ) : null}
    </>
  );
}
