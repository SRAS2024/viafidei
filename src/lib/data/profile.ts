import type { Prisma } from "@prisma/client";

import { COMPLETED_GOALS, CURRENT_GOALS } from "./goals";
import { listJournalOfGoals } from "./journal";
import { listMilestones } from "./milestones";
import { setWithdrawnParishId } from "./withdrawn-parish";
import { prisma } from "../db/client";
import { withMember } from "../db/member";
import { isSupportedLocale } from "../i18n/locales";
import { isRate } from "@/lib/pray-along/rate";
import { isVoice } from "@/lib/pray-along/voice-choice";
import { isPrayerLanguageChoice } from "@/lib/content-shared/prayer-language-choices";
import { checksumDataUrl, type AvatarDataUrlOk } from "../media/avatar-data-url";
import { MEMBER_PHOTO_ATTRIBUTION, removeUnusedMemberPhoto } from "../media/member-photo";

export type ProfileCounts = {
  journalCount: number;
  prayersSaved: number;
  saintsSaved: number;
  apparitionsSaved: number;
  devotionsSaved: number;
  goalsCount: number;
  completedGoalsCount: number;
  milestonesCount: number;
};

export type UpdateProfileInput = {
  languageOverride?: string | null;
  theme?: string | null;
  /** The pray-along voice: "female" or "male"; null returns to the default (female). */
  audioVoice?: string | null;
  /** The pray-along speed: 1, 1.25 or 1.5; null returns to the normal speed. */
  audioRate?: number | null;
  /** The prayer language chosen on a prayer ("la", "el", …); null is the vernacular. */
  prayerLanguage?: string | null;
  /** The member's parish (apps): its id and current slug, both null to clear it. */
  myParishId?: string | null;
  myParishSlug?: string | null;
  withdrawnParishId?: string | null;
};

/** The appearance choices a profile keeps (the apps add "system", the phone's own). */
const THEMES = new Set(["light", "dark", "system"]);

export async function getProfileForUser(userId: string) {
  return prisma.profile.findUnique({
    where: { userId },
    include: { avatarMedia: true },
  });
}

/**
 * Change the member's profile, made now for the account that has none. One change of one
 * member at a time, so two at once can neither both make it nor both store the same photo.
 */
function changeProfile<T>(
  userId: string,
  change: (tx: Prisma.TransactionClient, before: { avatarMediaId: string | null }) => Promise<T>,
): Promise<T> {
  return withMember(
    userId,
    async (tx) => {
      const before =
        (await tx.profile.findUnique({ where: { userId }, select: { avatarMediaId: true } })) ??
        (await tx.profile.create({ data: { userId }, select: { avatarMediaId: true } }));
      return change(tx, before);
    },
    { oneAtATime: true },
  );
}

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const data: {
    languageOverride?: string | null;
    theme?: string | null;
    audioVoice?: string | null;
    audioRate?: number | null;
    prayerLanguage?: string | null;
    myParishId?: string | null;
    myParishSlug?: string | null;
  } = {};
  let userLanguage: string | undefined;
  if (input.languageOverride !== undefined) {
    if (input.languageOverride === null || input.languageOverride === "") {
      data.languageOverride = null;
    } else if (isSupportedLocale(input.languageOverride)) {
      data.languageOverride = input.languageOverride;
      userLanguage = input.languageOverride;
    } else {
      return { ok: false as const, reason: "invalid_locale" as const };
    }
  }
  if (input.theme !== undefined) {
    if (input.theme === null || input.theme === "") data.theme = null;
    else if (THEMES.has(input.theme)) data.theme = input.theme;
    else return { ok: false as const, reason: "invalid_theme" as const };
  }
  if (input.prayerLanguage !== undefined) {
    if (input.prayerLanguage === null || input.prayerLanguage === "vernacular") {
      data.prayerLanguage = null;
    } else if (isPrayerLanguageChoice(input.prayerLanguage)) {
      data.prayerLanguage = input.prayerLanguage;
    } else return { ok: false as const, reason: "invalid_prayer_language" as const };
  }
  if (input.myParishId !== undefined) {
    data.myParishId = input.myParishId;
    data.myParishSlug = input.myParishId === null ? null : (input.myParishSlug ?? null);
  }
  if (input.audioVoice !== undefined) {
    if (input.audioVoice === null || input.audioVoice === "") data.audioVoice = null;
    else if (isVoice(input.audioVoice)) data.audioVoice = input.audioVoice;
    else return { ok: false as const, reason: "invalid_voice" as const };
  }
  if (input.audioRate !== undefined) {
    if (input.audioRate === null) data.audioRate = null;
    else if (isRate(input.audioRate)) data.audioRate = input.audioRate;
    else return { ok: false as const, reason: "invalid_rate" as const };
  }
  const { withdrawnParishId } = input;
  return changeProfile(userId, async (tx) => {
    // Raw SQL: see src/lib/data/withdrawn-parish.ts.
    if (withdrawnParishId !== undefined) await setWithdrawnParishId(userId, withdrawnParishId, tx);
    if (userLanguage) {
      await tx.user.update({ where: { id: userId }, data: { language: userLanguage } });
    }
    return { ok: true as const, profile: await tx.profile.update({ where: { userId }, data }) };
  });
}

/**
 * Show `mediaAssetId` as the member's photo, or no photo (null). The photo shown before,
 * when it is the member's own upload and nothing else shows it, is deleted in the same
 * transaction: a replaced or removed photo used to stay in the database for good, even
 * after the account was deleted, though the Agreement keeps a photo only until the member
 * deletes it (section 37).
 */
export function setProfileAvatar(userId: string, mediaAssetId: string | null) {
  return changeProfile(userId, async (tx, { avatarMediaId: previous }) => {
    const updated = await tx.profile.update({
      where: { userId },
      data: { avatarMediaId: mediaAssetId },
      include: { avatarMedia: true },
    });
    if (previous && previous !== mediaAssetId) await removeUnusedMemberPhoto(tx, previous);
    return updated;
  });
}

/**
 * Persist a user-uploaded, browser-optimized profile photo.
 *
 * The image arrives as a self-contained `data:` URL (no upstream URL,
 * because the user uploaded it from their device). We dedupe on a sha256
 * checksum so re-uploading the same photo doesn't pile up MediaAsset rows,
 * and we link the resulting asset to the profile in a single transaction
 * so the avatar is committed before the route returns — there is no
 * separate "save" step that the user could forget. The photo it replaces
 * goes in the same transaction (see setProfileAvatar).
 */
export async function setProfileAvatarFromDataUrl(userId: string, validated: AvatarDataUrlOk) {
  const checksum = await checksumDataUrl(validated.dataUrl);

  const profile = await changeProfile(userId, async (tx, { avatarMediaId: previous }) => {
    const existingAsset = await tx.mediaAsset.findFirst({ where: { checksum } });
    const asset = existingAsset
      ? existingAsset
      : await tx.mediaAsset.create({
          data: {
            url: validated.dataUrl,
            kind: "PHOTO",
            altText: "Profile photo",
            attribution: MEMBER_PHOTO_ATTRIBUTION,
            checksum,
          },
        });
    const updated = await tx.profile.update({
      where: { userId },
      data: { avatarMediaId: asset.id },
      include: { avatarMedia: true },
    });
    if (previous && previous !== asset.id) await removeUnusedMemberPhoto(tx, previous);
    return updated;
  });

  return { profile };
}

export async function getProfileCounts(userId: string): Promise<ProfileCounts> {
  const [
    journalCount,
    prayersSaved,
    saintsSaved,
    apparitionsSaved,
    devotionsSaved,
    goalsCount,
    completedGoalsCount,
    milestonesCount,
  ] = await Promise.all([
    prisma.journalEntry.count({ where: { userId } }),
    prisma.userSavedContent.count({ where: { userId, contentType: "PRAYER" } }),
    prisma.userSavedContent.count({ where: { userId, contentType: "SAINT" } }),
    prisma.userSavedContent.count({ where: { userId, contentType: "APPARITION" } }),
    prisma.userSavedContent.count({ where: { userId, contentType: "DEVOTION" } }),
    prisma.goal.count({ where: { userId } }),
    prisma.goal.count({ where: { userId, status: "COMPLETED" } }),
    prisma.milestone.count({ where: { userId } }),
  ]);
  return {
    journalCount,
    prayersSaved,
    saintsSaved,
    apparitionsSaved,
    devotionsSaved,
    goalsCount,
    completedGoalsCount,
    milestonesCount,
  };
}

/**
 * Goals shown on the active /profile/goals page. We exclude COMPLETED
 * goals here because they live under /profile/goals/completed as part
 * of the user's preserved spiritual history. Archived goals stay so
 * the user can un-archive them without leaving the page.
 */
export function listGoalsForUser(userId: string) {
  return prisma.goal.findMany({
    where: { userId, ...CURRENT_GOALS.where },
    orderBy: CURRENT_GOALS.orderBy,
    include: {
      checklist: { orderBy: { sortOrder: "asc" } },
    },
  });
}

/**
 * Completed goals as they appear on the profile's "Completed goals"
 * section. Each row carries the checklist (so the user can revisit what
 * they actually did) and the journal entries they wrote inside the
 * goal, ordered by most recent first: as many as one page holds
 * (listJournalOfGoals).
 *
 * Completed goals are kept indefinitely — they form the user's
 * spiritual history alongside the milestones they earned.
 */
export async function listCompletedGoalsForUser(userId: string) {
  const goals = await prisma.goal.findMany({
    where: { userId, ...COMPLETED_GOALS.where },
    orderBy: COMPLETED_GOALS.orderBy,
    include: { checklist: { orderBy: { sortOrder: "asc" } } },
  });
  const journals = await listJournalOfGoals(
    userId,
    goals.map((goal) => goal.id),
  );
  return goals.map((goal, at) => ({ ...goal, journal: journals[at]! }));
}

export function countCompletedGoalsForUser(userId: string) {
  return prisma.goal.count({ where: { userId, ...COMPLETED_GOALS.where } });
}

export function listMilestonesForUser(userId: string) {
  return listMilestones(userId);
}

/**
 * Returns the user's sacrament and consecration badges in display order
 * — sacraments first, then consecrations, then any other PERSONAL or
 * SPIRITUAL milestones. Used by the profile header to render the
 * achievement strip directly under the avatar and name.
 *
 * The badge image / icon is resolved from `goal.templateSlug` via
 * `getBadgeForGoalSlug` on the client; here we just return the
 * milestone metadata in a serialisable shape.
 */
export async function listBadgesForUser(userId: string) {
  const milestones = await prisma.milestone.findMany({
    where: { userId },
    include: { goal: true },
    orderBy: [{ tier: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return milestones.map((m) => ({
    id: m.id,
    /** Which milestone: a sacrament's ("baptism", "holy-orders-priest") says which it is. */
    slug: m.slug,
    title: m.title,
    description: m.description,
    tier: m.tier as "SACRAMENT" | "SPIRITUAL" | "PERSONAL",
    earnedAt: m.createdAt,
    /** Goal templateSlug (e.g. "sacrament-baptism", "consecration-marian-de-montfort"). */
    templateSlug: m.goal?.templateSlug ?? null,
  }));
}
