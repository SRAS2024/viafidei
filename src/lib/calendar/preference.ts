/**
 * A member's explicit calendar choice: their Church and, when they chose one, their
 * country (table "CalendarPreference", migration 0100). Only explicit choices are kept;
 * a NULL country means automatic (time zone or location).
 *
 * The table is reached through this narrow accessor rather than the generated client's
 * own typing, so this lane's code builds wherever the Prisma client was generated from a
 * schema that predates the model (worktrees share one node_modules). At runtime the
 * production client is generated from this branch's schema, which has the model.
 */
import { prisma } from "@/lib/db/client";
import { accountGone } from "@/lib/db/member";
import {
  isChurchChoice,
  normalizeChurch,
  type ChurchChoice,
} from "@/lib/content-shared/calendar/churches";
import { isCountryCode } from "@/lib/content-shared/calendar/region";

export interface CalendarChoice {
  /** Null when the member chose only a country. */
  church: ChurchChoice | null;
  country: string | null;
}

interface Row {
  church: string | null;
  country: string | null;
}

interface Delegate {
  findUnique(args: {
    where: { userId: string };
    select: { church: true; country: true };
  }): Promise<Row | null>;
  upsert(args: {
    where: { userId: string };
    create: { userId: string; church: string | null; country: string | null };
    update: { church?: string; country?: string | null };
  }): Promise<unknown>;
}

function table(): Delegate {
  return (prisma as unknown as { calendarPreference: Delegate }).calendarPreference;
}

/** The member's saved choice, or null when they never chose. */
export async function calendarChoiceFor(userId: string): Promise<CalendarChoice | null> {
  const row = await table()
    .findUnique({ where: { userId }, select: { church: true, country: true } })
    .catch(() => null);
  if (!row) return null;
  return {
    church: row.church ? normalizeChurch(row.church) : null,
    country: isCountryCode(row.country) ? row.country : null,
  };
}

/**
 * Saves what the member chose. `church` undefined keeps the saved Church (none, null, on a
 * first save); `country` undefined keeps the saved country, null = automatic.
 */
export async function saveCalendarChoice(
  userId: string,
  patch: { church?: string; country?: string | null },
): Promise<void> {
  const church =
    patch.church !== undefined && isChurchChoice(patch.church) ? patch.church : undefined;
  const country =
    patch.country === undefined ? undefined : isCountryCode(patch.country) ? patch.country : null;
  if (church === undefined && country === undefined) return;
  await table()
    .upsert({
      where: { userId },
      // Only what was chosen: a first country-only save does not choose a Church.
      create: { userId, church: church ?? null, country: country ?? null },
      update: {
        ...(church !== undefined ? { church } : {}),
        ...(country !== undefined ? { country } : {}),
      },
    })
    .catch(accountGone);
}
