import { cookies } from "next/headers";

import { LOCALE_COOKIE_NAME, LOCALE_COOKIE_OPTIONS } from "./cookie";
import { isSupportedLocale } from "./locales";
import { COUNTRY_COOKIE_NAME, RITE_COOKIE_NAME } from "./rite-cookie";
import { THEME_COOKIE_NAME } from "./theme-cookie";

/** Long enough for the page that follows to be asked for. */
const ARRIVAL_SECONDS = 60;

/**
 * Give this browser back the site's own defaults. The theme, the rite, the country and the
 * language a member chose are kept in the browser, not in their login, so without this the
 * next person here would inherit them.
 *
 * With `tellsWhatHappened`, the page the member lands on says what became of their request,
 * so the language it must say that in is kept for that page, and goes by itself after it.
 */
export async function clearPreferenceCookies({
  tellsWhatHappened = false,
}: { tellsWhatHappened?: boolean } = {}): Promise<void> {
  const jar = await cookies();
  jar.delete(THEME_COOKIE_NAME);
  jar.delete(RITE_COOKIE_NAME);
  jar.delete(COUNTRY_COOKIE_NAME);
  const locale = jar.get(LOCALE_COOKIE_NAME)?.value;
  if (tellsWhatHappened && locale && isSupportedLocale(locale)) {
    jar.set(LOCALE_COOKIE_NAME, locale, { ...LOCALE_COOKIE_OPTIONS, maxAge: ARRIVAL_SECONDS });
  } else {
    jar.delete(LOCALE_COOKIE_NAME);
  }
}
