import { PageHero } from "@/components/ui";
import {
  CHURCH_GROUPS,
  churchLabelKey,
  isChurchChoice,
  traditionLabelKey,
} from "@/lib/content-shared/calendar/churches";
import { getChurchCookieValue } from "@/lib/i18n/rite-cookie";
import { getTranslator } from "@/lib/i18n/server";

import { CALENDAR_HERO } from "./hero";
import { LiturgicalCalendarBrowser } from "./LiturgicalCalendarBrowser";

export const dynamic = "force-dynamic";
export const metadata = { title: "Liturgical Calendar" };

export default async function LiturgicalCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ church?: string | string[] }>;
}) {
  const { t } = await getTranslator();
  const { church: asked } = await searchParams;
  // The address wins over the cookie, so a shared link shows the Church it names.
  const fromUrl = typeof asked === "string" && isChurchChoice(asked) ? asked : null;
  const church = fromUrl ?? (await getChurchCookieValue());
  const churches = CHURCH_GROUPS.map((g) => ({
    label: t(traditionLabelKey(g.tradition)),
    options: g.churches.map((value) => ({ value, label: t(churchLabelKey(value)) })),
  }));

  return (
    <div>
      <PageHero {...CALENDAR_HERO} />
      <LiturgicalCalendarBrowser
        churches={churches}
        initialChurch={church}
        strings={{
          church: t("calendar.church"),
          notYet: t("api.calendar.notYetAvailable"),
          chooseChurch: t("api.calendar.chooseChurch"),
          orthodoxEaster: t("api.calendar.orthodoxEasterRegion"),
          pascha: t("calendar.pascha"),
          paschaSource: t("calendar.paschaSource"),
          officialCalendar: t("calendar.officialCalendar"),
        }}
        loadingLabel={t("common.loadingCalendar")}
        outOfRangeLabel={t("calendar.outOfRange")}
      />
    </div>
  );
}
