/**
 * The member's own data in the app API (docs/api-v1.md §7): the account, favorites and
 * settings. Only what the member typed or chose is sent, never audit or security data.
 */
import type { PublishedContent, User } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { getProfileForUser, updateProfile } from "@/lib/data/profile";
import { followSlugAlias } from "@/lib/data/slug-aliases";
import { parishDisplayName } from "@/lib/content-shared/parish";
import { PRAYER_LANGUAGE_CHOICES } from "@/lib/content-shared/prayer-language-choices";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { RATES } from "@/lib/pray-along/rate";

import { V1Error } from "./http";
import { parishWithdrawalReason } from "./items";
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
}

export function presentUser(user: User): ApiUser {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    firstName: user.firstName,
    lastName: user.lastName,
    language: user.language,
    createdAt: user.createdAt.toISOString(),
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
  /**
   * The member's parish when it is no longer listed (withdrawn on official evidence, or
   * unpublished) and no parish took its place: the app says "Your parish, <name>, is no
   * longer listed" and asks them to choose again, instead of forgetting it silently.
   */
  myParishWithdrawn: { id: string; name: string; reason: string | null } | null;
}

export async function settingsFor(user: User, locale: Locale): Promise<ApiSettings> {
  const profile = await getProfileForUser(user.id).catch(() => null);
  let myParish: ApiParishSummary | null = null;
  let myParishWithdrawn: ApiSettings["myParishWithdrawn"] = null;
  if (profile?.myParishId) {
    let row = await prisma.publishedContent.findFirst({
      where: { id: profile.myParishId, contentType: "PARISH", isPublished: true },
    });
    if (!row) {
      // A duplicate parish merged into another (recordMergedInto moves the choice, this
      // covers one saved before that ran): the parish kept.
      const stored = await prisma.publishedContent.findUnique({
        where: { id: profile.myParishId },
        select: { slug: true },
      });
      const kept = await followSlugAlias(
        ["PARISH"],
        stored?.slug ?? profile.myParishSlug ?? "",
      ).catch(() => null);
      if (kept) {
        row = await prisma.publishedContent.findFirst({
          where: { id: kept.id, contentType: "PARISH", isPublished: true },
        });
      }
    }
    if (row) {
      [myParish] = (await summariesFor([row], locale)) as ApiParishSummary[];
    } else {
      const gone = await prisma.publishedContent
        .findUnique({ where: { id: profile.myParishId }, select: { id: true, title: true } })
        .catch(() => null);
      if (gone) {
        const { reason } = await parishWithdrawalReason(gone.id);
        myParishWithdrawn = {
          id: gone.id,
          name: parishDisplayName(gone.title),
          reason: reason ?? null,
        };
      }
    }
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
      parish = await prisma.publishedContent.findFirst({
        where: { id: patch.myParish.id, contentType: "PARISH", isPublished: true },
        select: { id: true, slug: true },
      });
      if (!parish) {
        throw new V1Error("unprocessable", "No published parish has this id.", {
          issues: [{ path: "myParish.id", message: "Not a published parish." }],
        });
      }
    }
  }
  const result = await updateProfile(user.id, {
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
}
