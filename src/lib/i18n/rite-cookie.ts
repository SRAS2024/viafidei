import { cookies } from "next/headers";
import { normalizeChurch, type ChurchChoice } from "../content-shared/calendar/churches";
import { isCatholicRite, type CatholicRite, DEFAULT_RITE } from "../content-shared/rites";

export const RITE_COOKIE_NAME = "vf_rite";

export const RITE_COOKIE_OPTIONS = {
  path: "/",
  httpOnly: false,
  sameSite: "lax" as const,
  maxAge: 60 * 60 * 24 * 365,
};

export async function getRiteCookieValue(): Promise<CatholicRite> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(RITE_COOKIE_NAME)?.value ?? null;
  return isCatholicRite(raw) ? raw : DEFAULT_RITE;
}

/**
 * The Church the visitor chose, from the same cookie: the old Rite menu's 12 values
 * (camelCase included) and every Church sui iuris the calendar now offers.
 */
export async function getChurchCookieValue(): Promise<ChurchChoice> {
  const cookieStore = await cookies();
  return normalizeChurch(cookieStore.get(RITE_COOKIE_NAME)?.value ?? null);
}
