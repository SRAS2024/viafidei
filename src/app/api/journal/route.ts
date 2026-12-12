import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { redirectTo } from "@/lib/security/request";
import {
  countJournalEntries,
  createJournalEntry,
  createJournalEntryOnce,
  listJournalEntries,
  type JournalSort,
} from "@/lib/data/journal";
import { visibleText } from "@/lib/content-shared/plain-text";
import { calendarDate } from "@/lib/data/calendar-date";
import { clientId } from "@/lib/data/goal-fields";
import { journalText, journalTitle } from "@/lib/data/journal-fields";
import { AccountGoneError } from "@/lib/db/member";
import { jsonError, jsonOk, readFormBody, readJsonBody, tooManyRequests } from "@/lib/http";
import { memberRoute } from "@/lib/http/member-route";
import { wholeNumberParam } from "@/lib/http/query";
import { logger } from "@/lib/observability";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";
import { JOURNAL_FORM_LIMIT_BYTES, JOURNAL_JSON_LIMIT_BYTES } from "@/app/profile/journal/limits";

const SORTS: JournalSort[] = ["newest", "oldest", "updated", "favorite"];

/** More entries than anybody has: past them, every page is empty. */
const MAX_SKIP = 1_000_000;

const createSchema = z.object({
  // Made by the form once for the words it sends, so that sending them again after an
  // answer that was lost saves nothing twice.
  id: clientId.optional(),
  title: journalTitle,
  // May be empty: an entry kept in an app with its title alone can be saved as a new one here.
  body: journalText,
  // The writer's own day. A server cannot tell it, and what it would take is the day in UTC.
  date: calendarDate.optional(),
  goalId: z.string().min(1).max(64).optional(),
});

/** A plain form post is asked for its words: Enter in the title's field must not save one without. */
const formSchema = createSchema.extend({
  body: journalText.refine((text) => visibleText(text) !== "", "Some text is required."),
});

/**
 * Where a plain form post goes when it could not save. The journal's form saves by fetch
 * and keeps the reader's words on a failure; only a client without script posts here, so
 * a message is all that can be done for it, and it must not be nothing.
 */
const NOT_SAVED = "/profile/journal?error=not_saved";

function isJsonRequest(req: Request): boolean {
  const contentType = req.headers.get("content-type") ?? "";
  return contentType.includes("application/json");
}

const loggedOut = (req: NextRequest) =>
  isJsonRequest(req) ? jsonError("unauthorized") : redirectTo(req, "/login?next=/profile/journal");

export async function GET(req: NextRequest) {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const url = new URL(req.url);
  const sortParam = url.searchParams.get("sort");
  const sort: JournalSort = SORTS.includes(sortParam as JournalSort)
    ? (sortParam as JournalSort)
    : "updated";
  const take = wholeNumberParam(url.searchParams.get("take"), { fallback: 50, min: 1, max: 200 });
  const skip = wholeNumberParam(url.searchParams.get("skip"), {
    fallback: 0,
    min: 0,
    max: MAX_SKIP,
  });
  const favoritesOnly = url.searchParams.get("favoritesOnly") === "1";
  const goalId = url.searchParams.get("goalId") ?? undefined;

  const [{ entries, nextSkip }, total] = await Promise.all([
    listJournalEntries(user.id, { sort, take, skip, favoritesOnly, goalId }),
    countJournalEntries(user.id),
  ]);
  // Long entries make an answer end before `take` of them: `nextSkip` is where to go on.
  return jsonOk({ entries, total, sort, take, skip, nextSkip });
}

export const POST = memberRoute(async (req: NextRequest) => {
  const user = await requireUser();
  if (!user) return loggedOut(req);

  const limit = await rateLimit(`journal:${user.id}`, RATE_POLICIES.userWrite, {
    userId: user.id,
  });
  if (!limit.ok) {
    if (isJsonRequest(req)) return tooManyRequests(limit);
    return redirectTo(req, NOT_SAVED);
  }

  const needsAgreement = await agreementWriteRefusal(req, user.id, {
    formPage: "/profile/journal",
  });
  if (needsAgreement) return needsAgreement;

  if (isJsonRequest(req)) {
    const body = await readJsonBody(req, { limitBytes: JOURNAL_JSON_LIMIT_BYTES });
    if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
    const parsed = createSchema.safeParse(body.data);
    if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });
    const { date: entryDate, ...entry } = parsed.data;
    try {
      const made = await createJournalEntryOnce({ userId: user.id, ...entry, entryDate });
      if (!made.ok) return jsonError("conflict", { message: made.reason });
      return jsonOk({ entry: made.entry });
    } catch (error) {
      if (error instanceof AccountGoneError) throw error;
      logger.error("journal.create.failed", {
        userId: user.id,
        message: error instanceof Error ? error.message : "unknown_error",
      });
      return jsonError("server_error");
    }
  }

  const read = await readFormBody(req, { limitBytes: JOURNAL_FORM_LIMIT_BYTES });
  if (!read.ok) return redirectTo(req, NOT_SAVED);
  const goalIdValue = read.form.get("goalId");
  const parsed = formSchema.safeParse({
    title: read.form.get("title"),
    body: read.form.get("body"),
    ...(typeof goalIdValue === "string" && goalIdValue.length > 0 ? { goalId: goalIdValue } : {}),
  });
  if (!parsed.success) return redirectTo(req, NOT_SAVED);

  try {
    await createJournalEntry({
      userId: user.id,
      title: parsed.data.title,
      body: parsed.data.body,
      goalId: parsed.data.goalId ?? null,
    });
  } catch (error) {
    if (error instanceof AccountGoneError) throw error;
    logger.error("journal.create.failed", {
      userId: user.id,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return redirectTo(req, NOT_SAVED);
  }
  return redirectTo(req, "/profile/journal");
}, loggedOut);
