import { FRAME_FAST_KEYS, FRAME_SEASON_KEYS } from "@/lib/content-shared/calendar/frame";
import { CALENDAR_NAME_KEYS } from "@/lib/content-shared/calendar/names";
import { keptInBrowserLabels } from "@/components/profile/logged-out-labels";
import { PageHero } from "@/components/ui";
import {
  CHURCH_GROUPS,
  churchLabelKey,
  isChurchChoice,
  traditionLabelKey,
} from "@/lib/content-shared/calendar/churches";
import { isCountryCode } from "@/lib/content-shared/calendar/region";
import { getChurchCookieValue, getCountryCookieValue } from "@/lib/i18n/rite-cookie";
import { getTranslator } from "@/lib/i18n/server";
import { requireUser } from "@/lib/auth";
import { calendarChoiceFor } from "@/lib/calendar/preference";

import { calendarHero } from "./hero";
import { LiturgicalCalendarBrowser } from "./LiturgicalCalendarBrowser";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("nav.liturgicalCalendar") };
}

export default async function LiturgicalCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ church?: string | string[]; country?: string | string[] }>;
}) {
  const { t, locale } = await getTranslator();
  const { church: asked, country: askedCountry } = await searchParams;
  // The address wins over the cookie, so a shared link shows the Church it names.
  const fromUrl = typeof asked === "string" && isChurchChoice(asked) ? asked : null;
  // A member's saved choice follows them to every browser; the address still wins.
  const user = await requireUser().catch(() => null);
  const saved = user ? await calendarChoiceFor(user.id) : null;
  const church = fromUrl ?? saved?.church ?? (await getChurchCookieValue());
  const countryParam = typeof askedCountry === "string" ? askedCountry.toUpperCase() : null;
  // "auto" in the address is an explicit automatic choice (the browser writes it).
  const country =
    countryParam === "AUTO"
      ? null
      : isCountryCode(countryParam)
        ? countryParam
        : (saved?.country ?? (await getCountryCookieValue()));
  const churches = CHURCH_GROUPS.map((g) => ({
    label: t(traditionLabelKey(g.tradition)),
    options: g.churches.map((value) => ({ value, label: t(churchLabelKey(value)) })),
  }));

  return (
    <div>
      <PageHero {...calendarHero(t)} />
      <LiturgicalCalendarBrowser
        churches={churches}
        initialChurch={church}
        initialCountry={country}
        saveToAccount={Boolean(user)}
        locale={locale}
        strings={{
          chooseDate: t("calendar.dateField"),
          facts: {
            rank: t("facts.rank"),
            colour: t("home.today.colour"),
            sundayCycle: t("home.today.sundayCycle"),
            weekdayCycle: t("home.today.weekdayCycle"),
            jubileeYear: t("home.today.jubileeYear"),
          },
          readings: {
            mass: t("readings.mass"),
            massesOnDate: t("readings.massesOnDate"),
            readings: t("readings.readings"),
            readingsOfMass: t("readings.readingsOfMass"),
            lectionary: t("readings.lectionary"),
            noText: t("readings.noText"),
            credit: t("readings.credit"),
            ownPage: t("readings.ownPage"),
            failed: t("readings.failed"),
            loading: t("common.loadingReadings"),
            douayMisses: t("readings.douayMisses"),
            readItAt: t("readings.readItAt"),
            newTab: t("common.opensInNewTab"),
          },
          church: t("calendar.church"),
          country: t("calendar.country"),
          countryAutomatic: t("calendar.countryAutomatic"),
          countryAutomaticUnknown: t("calendar.countryAutomaticUnknown"),
          generalRomanNote: t("api.calendar.generalRomanNote"),
          notYet: t("api.calendar.notYetAvailable"),
          chooseChurch: t("api.calendar.chooseChurch"),
          orthodoxEaster: t("api.calendar.orthodoxEasterRegion"),
          pascha: t("calendar.pascha"),
          paschaSource: t("calendar.paschaSource"),
          officialCalendar: t("calendar.officialCalendar"),
          frame: {
            only: t("api.calendar.frameOnly"),
            season: t("calendar.frame.season"),
            fast: t("calendar.frame.fast"),
            tone: t("calendar.frame.tone"),
            matinsGospel: t("calendar.frame.matinsGospel"),
            greatFeast: t("calendar.frame.greatFeast"),
            checked: t("calendar.frame.checked"),
            seasons: Object.fromEntries(
              FRAME_SEASON_KEYS.map((k) => [k, t(`calendar.frame.season.${k}`)]),
            ),
            fasts: Object.fromEntries(
              FRAME_FAST_KEYS.map((k) => [k, t(`calendar.frame.fast.${k}`)]),
            ),
            voluntary: t("calendar.frame.voluntary"),
            obligation: t("calendar.frame.obligation"),
          },
          calendarNames: Object.fromEntries(
            Object.entries(CALENDAR_NAME_KEYS).map(([id, key]) => [id, t(key)]),
          ),
          calendarNotes: {
            "api.calendar.phPropersNote": t("api.calendar.phPropersNote"),
            "api.calendar.gbNationNote": t("api.calendar.gbNationNote"),
            "api.calendar.auPropersNote": t("api.calendar.auPropersNote"),
            "api.calendar.nzPropersNote": t("api.calendar.nzPropersNote"),
          },
          nations: {
            "GB-ENG": t("calendar.region.gbEng"),
            "GB-WLS": t("calendar.region.gbWls"),
            "GB-SCT": t("calendar.region.gbSct"),
            "GB-NIR": t("calendar.region.gbNir"),
          },
          movedOn: t("calendar.moved.on"),
          movedToday: t("calendar.moved.today"),
          feastEpiphany: t("calendar.feast.epiphany"),
          feastAscension: t("calendar.feast.ascension"),
          feastCorpusChristi: t("calendar.feast.corpusChristi"),
          saveFailed: t("profile.settings.audio.failed"),
          loggedOut: keptInBrowserLabels(t),
        }}
        loadingLabel={t("common.loadingCalendar")}
        outOfRangeLabel={t("calendar.outOfRange")}
      />
    </div>
  );
}
