/**
 * The member's own data in the app API (docs/api-v1.md §7): the account, favorites and
 * settings. Only what the member typed or chose is sent, never audit or security data.
 */
import { calendarChoiceFor, saveCalendarChoice } from "@/lib/calendar/preference";
import {
  CHURCH_IDS,
  normalizeChurch,
  type ChurchChoice,
} from "@/lib/content-shared/calendar/churches";
import { isCountryCode } from "@/lib/content-shared/calendar/region";
import type { PublishedContent, User } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { couldBeId } from "@/lib/db/row-id";
import { getProfileForUser, updateProfile } from "@/lib/data/profile";
import { parishDisplayName } from "@/lib/content-shared/parish";
import { getWithdrawnParishId } from "@/lib/data/withdrawn-parish";
import { PRAYER_LANGUAGE_CHOICES } from "@/lib/content-shared/prayer-language-choices";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { RATES } from "@/lib/pray-along/rate";

import { V1Error } from "./http";
import { PARISH_WITHDRAWAL_REASONS, parishSuccessor, parishWithdrawalReason } from "./items";
import { presentParishSummaries, type ApiParishSummary } from "./present/parish";
import { presentSummaries, type ApiSummary } from "./present/summary";

export interface ApiUser {
  id: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  language: string;
  createdAt: string;
  /** The profile photo's address (§7.7), or null: the app shows the initials. */
  photoUrl: string | null;
}

/** `photoUrl` comes from photoUrlFor (src/lib/api-v1/photo.ts); a new account has none. */
export function presentUser(user: User, photoUrl: string | null = null): ApiUser {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    firstName: user.firstName,
    lastName: user.lastName,
    language: user.language,
    createdAt: user.createdAt.toISOString(),
    photoUrl,
  };
}

/** Summaries for published rows, in the order given (parishes through presentParish). */
export async function summariesFor(
  rows: readonly PublishedContent[],
  locale: Locale,
): Promise<Array<ApiSummary | ApiParishSummary>> {
  const parishes = rows.filter((r) => r.contentType === "PARISH");
  const others = rows.filter((r) => r.contentType !== "PARISH");
  const [parishRows, otherRows] = await Promise.all([
    presentParishSummaries(
      parishes.map((r) => ({ ...r, payload: (r.payload ?? {}) as Record<string, unknown> })),
      locale,
    ),
    presentSummaries(
      others.map((r) => ({ ...r, payload: (r.payload ?? {}) as Record<string, unknown> })),
      locale,
    ),
  ]);
  const byId = new Map<string, ApiSummary | ApiParishSummary>();
  parishes.forEach((r, i) => byId.set(r.id, parishRows[i]!));
  others.forEach((r, i) => byId.set(r.id, otherRows[i]!));
  return rows.map((r) => byId.get(r.id)!);
}

export const THEMES = ["light", "dark", "system"] as const;

export interface ApiSettings {
  language: string;
  prayerLanguage: string | null;
  theme: (typeof THEMES)[number];
  audioVoice: "female" | "male";
  audioRate: number;
  myParish: ApiParishSummary | null;
  /** The Church whose calendar the member chose, or null when never chosen (calendars lane). */
  church: ChurchChoice | null;
  /** The country the member chose for the calendar, or null for automatic. */
  country: string | null;
  /**
   * The member's parish when it is no longer listed (withdrawn on official evidence, or
   * unpublished) and no parish took its place: the app says "Your parish, <name>, is no
   * longer listed" and asks them to choose again, instead of forgetting it silently.
   */
  myParishWithdrawn: {
    id: string;
    name: string;
    nameOriginal: string | null;
    reason: (typeof PARISH_WITHDRAWAL_REASONS)[number] | null;
  } | null;
}

/** A withdrawn parish's notice, or null when it is live again or another took its place. */
async function withdrawnNotice(
  id: string,
  locale: Locale,
): Promise<ApiSettings["myParishWithdrawn"]> {
  const gone = await prisma.publishedContent.findUnique({ where: { id } }).catch(() => null);
  if (!gone || gone.isPublished || String(gone.contentType) !== "PARISH") return null;
  if (await parishSuccessor(gone.id, gone.slug)) return null;
  const [summary] = (await summariesFor([gone], locale)) as ApiParishSummary[];
  const { reason } = await parishWithdrawalReason(gone.id);
  return {
    id: gone.id,
    name: summary?.title ?? parishDisplayName(gone.title),
    nameOriginal: summary?.titleOriginal ?? null,
    reason: (reason as (typeof PARISH_WITHDRAWAL_REASONS)[number] | undefined) ?? null,
  };
}

/** The member's parish as it stands: the live row, or the parish that took its place. */
async function liveParishFor(id: string, slug: string | null) {
  const row = await prisma.publishedContent.findFirst({
    where: { id, contentType: "PARISH", isPublished: true },
  });
  if (row) return row;
  // A duplicate merged into another (recordMergedInto moves the choice; this covers one
  // saved before that ran), or a removal that names its successor: the parish kept.
  const stored = await prisma.publishedContent
    .findUnique({ where: { id }, select: { slug: true } })
    .catch(() => null);
  const next = await parishSuccessor(id, stored?.slug ?? slug);
  return next
    ? prisma.publishedContent.findFirst({
        where: { id: next.id, contentType: "PARISH", isPublished: true },
      })
    : null;
}

export async function settingsFor(user: User, locale: Locale): Promise<ApiSettings> {
  const [profile, calendar] = await Promise.all([
    getProfileForUser(user.id).catch(() => null),
    calendarChoiceFor(user.id),
  ]);
  let myParish: ApiParishSummary | null = null;
  let myParishWithdrawn: ApiSettings["myParishWithdrawn"] = null;
  if (profile?.myParishId) {
    const row = await liveParishFor(profile.myParishId, profile.myParishSlug ?? null);
    if (row) [myParish] = (await summariesFor([row], locale)) as ApiParishSummary[];
    else myParishWithdrawn = await withdrawnNotice(profile.myParishId, locale);
  }
  // Kept when an app cleared my parish without the member choosing (an echoed null).
  // Kept when an app cleared my parish without the member choosing (an echoed null). If that
  // parish was restored, or another took its place, it is shown as their parish again.
  const withdrawnId = !myParish && !myParishWithdrawn ? await getWithdrawnParishId(user.id) : null;
  if (withdrawnId) {
    const live = await liveParishFor(withdrawnId, null);
    if (live) [myParish] = (await summariesFor([live], locale)) as ApiParishSummary[];
    else myParishWithdrawn = await withdrawnNotice(withdrawnId, locale);
  }
  const theme = (THEMES as readonly string[]).includes(profile?.theme ?? "")
    ? (profile!.theme as ApiSettings["theme"])
    : "light";
  return {
    language: user.language,
    prayerLanguage: profile?.prayerLanguage ?? null,
    theme,
    audioVoice: profile?.audioVoice === "male" ? "male" : "female",
    audioRate: profile?.audioRate ?? 1,
    myParish,
    myParishWithdrawn,
    church: calendar?.church ?? null,
    country: calendar?.country ?? null,
  };
}

export const SETTINGS_PATCH = z
  .object({
    language: z.enum(SUPPORTED_LOCALES as unknown as [string, ...string[]]),
    prayerLanguage: z.enum(PRAYER_LANGUAGE_CHOICES as unknown as [string, ...string[]]).nullable(),
    theme: z.enum(THEMES),
    audioVoice: z.enum(["female", "male"]),
    audioRate: z
      .number()
      .refine((n) => (RATES as readonly number[]).includes(n), "One of 1, 1.25, 1.5."),
    myParish: z
      .object({ id: z.string().min(8).max(64) })
      .strict()
      .nullable(),
    /** Only null: the member dismissed the "no longer listed" notice. */
    myParishWithdrawn: z.null(),
    // The calendar's Church (the old camelCase spellings are accepted) and country.
    church: z
      .string()
      .transform((c) => (c === "syroMalabar" || c === "syroMalankara" ? normalizeChurch(c) : c))
      .pipe(z.enum(CHURCH_IDS)),
    country: z
      .string()
      .transform((c) => c.toUpperCase())
      .refine(
        (c) => isCountryCode(c),
        "An ISO 3166-1 alpha-2 country code, or GB-ENG, GB-WLS, GB-SCT, GB-NIR.",
      )
      .nullable(),
  })
  .partial()
  .strict();

export async function applySettings(
  user: User,
  patch: z.infer<typeof SETTINGS_PATCH>,
): Promise<void> {
  let parish: { id: string; slug: string } | null | undefined;
  if (patch.myParish !== undefined) {
    if (patch.myParish === null) parish = null;
    else {
      const { id } = patch.myParish;
      // The database refuses a NUL in an id, so such an id names no parish.
      parish = couldBeId(id)
        ? await prisma.publishedContent.findFirst({
            where: { id, contentType: "PARISH", isPublished: true },
            select: { id: true, slug: true },
          })
        : null;
      if (!parish) {
        throw new V1Error("unprocessable", "No published parish has this id.", {
          issues: [{ path: "myParish.id", message: "Not a published parish." }],
        });
      }
    }
  }
  // The withdrawn-parish notice: kept when my parish is cleared without the member choosing
  // one (an app echoing null), cleared when they choose a parish or dismiss it.
  let withdrawnParishId: string | null | undefined;
  if (patch.myParishWithdrawn === null) {
    // Dismissed. A my parish that still points at the withdrawn row (no live parish, no
    // successor) is cleared too, or the notice would come straight back.
    withdrawnParishId = null;
    if (parish === undefined) {
      const profile = await getProfileForUser(user.id).catch(() => null);
      if (
        profile?.myParishId &&
        !(await liveParishFor(profile.myParishId, profile.myParishSlug ?? null))
      ) {
        parish = null;
      }
    }
  } else if (parish) withdrawnParishId = null;
  else if (parish === null) {
    const profile = await getProfileForUser(user.id).catch(() => null);
    if (profile?.myParishId && (await withdrawnNotice(profile.myParishId, "en"))) {
      withdrawnParishId = profile.myParishId;
    } else if (!profile?.myParishId) {
      // My parish is shown from the kept withdrawn parish (restored, or a successor took its
      // place): clearing my parish clears that too, or it would come back on every read.
      const kept = await getWithdrawnParishId(user.id);
      if (kept && (await liveParishFor(kept, null))) withdrawnParishId = null;
    }
  }
  const result = await updateProfile(user.id, {
    ...(withdrawnParishId !== undefined ? { withdrawnParishId } : {}),
    ...(patch.language !== undefined ? { languageOverride: patch.language } : {}),
    ...(patch.prayerLanguage !== undefined ? { prayerLanguage: patch.prayerLanguage } : {}),
    ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
    ...(patch.audioVoice !== undefined ? { audioVoice: patch.audioVoice } : {}),
    ...(patch.audioRate !== undefined ? { audioRate: patch.audioRate } : {}),
    ...(parish !== undefined
      ? { myParishId: parish?.id ?? null, myParishSlug: parish?.slug ?? null }
      : {}),
  });
  if (!result.ok) throw new V1Error("unprocessable", "A setting has a value it cannot take.");
  if (patch.church !== undefined || patch.country !== undefined) {
    await saveCalendarChoice(user.id, { church: patch.church, country: patch.country });
  }
}
