import { type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, getUserAgent } from "@/lib/security/request";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { memberRoute } from "@/lib/http/member-route";
import { getProfileForUser, updateProfile } from "@/lib/data/profile";
import {
  THEME_COOKIE_NAME,
  THEME_COOKIE_OPTIONS,
  isThemePreference,
} from "@/lib/i18n/theme-cookie";
import { writeAudit } from "@/lib/audit";
import { isRate } from "@/lib/pray-along/rate";
import { saveCalendarChoice } from "@/lib/calendar/preference";
import { isChurchChoice, parseChurch } from "@/lib/content-shared/calendar/churches";
import { isCountryCode } from "@/lib/content-shared/calendar/region";

const patchSchema = z.object({
  languageOverride: z.string().max(20).nullable().optional(),
  theme: z.string().max(40).nullable().optional(),
  audioVoice: z.enum(["female", "male"]).nullable().optional(),
  audioRate: z.number().refine(isRate).nullable().optional(),
  // A prayer language chip (la, el, …) or "vernacular"; saved so it follows the member.
  prayerLanguage: z.string().max(20).nullable().optional(),
  // The calendar's Church and country (CalendarPreference); country null = automatic.
  // A Church the calendar does not know is refused, never saved as the Latin Church.
  church: z
    .string()
    .max(40)
    .refine((c) => parseChurch(c) !== null, "A Church id from /api/v1/calendars.")
    .transform((c) => parseChurch(c)!)
    .optional(),
  calendarCountry: z
    .string()
    .max(6)
    .refine((c) => isCountryCode(c.toUpperCase()))
    .transform((c) => c.toUpperCase())
    .nullable()
    .optional(),
});

export async function GET() {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");
  const profile = await getProfileForUser(user.id);
  return jsonOk({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      emailVerifiedAt: user.emailVerifiedAt,
    },
    profile,
  });
}

export const PATCH = memberRoute(async (req: NextRequest) => {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`profile:${user.id}`, RATE_POLICIES.profileWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = patchSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const { church, calendarCountry, ...profilePatch } = parsed.data;
  if (church !== undefined || calendarCountry !== undefined) {
    await saveCalendarChoice(user.id, {
      ...(church !== undefined && isChurchChoice(church) ? { church } : {}),
      ...(calendarCountry !== undefined ? { country: calendarCountry } : {}),
    });
  }
  // A calendar-only change leaves the profile as it is (and answers with it).
  const result = Object.keys(profilePatch).length
    ? await updateProfile(user.id, profilePatch)
    : { ok: true as const, profile: await getProfileForUser(user.id) };
  if (!result.ok) return jsonError("invalid", { message: result.reason });

  // Keep the browser theme cookie in sync with the saved profile so the
  // very next request sees the new mode without a separate client-side
  // write. The client picker also sets the cookie, but we mirror it on
  // the server so the cookie survives even if the picker's fetch races
  // with a page reload.
  if (parsed.data.theme !== undefined) {
    const cookieStore = await cookies();
    if (isThemePreference(parsed.data.theme)) {
      cookieStore.set(THEME_COOKIE_NAME, parsed.data.theme, THEME_COOKIE_OPTIONS);
    } else if (parsed.data.theme === null || parsed.data.theme === "") {
      cookieStore.delete(THEME_COOKIE_NAME);
    }
  }

  await writeAudit({
    action: "profile.update",
    entityType: "Profile",
    entityId: user.id,
    actorUsername: user.email,
    ipAddress: getClientIpOrNull(req),
    userAgent: getUserAgent(req),
    newValue: parsed.data as never,
  });
  return jsonOk({ profile: result.profile });
});
