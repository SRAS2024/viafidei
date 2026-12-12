import { z } from "zod";

import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { NO_GOAL } from "@/lib/api-v1/goals";
import {
  notFound,
  ok,
  parseWith,
  queryObject,
  requireAuth,
  v1Route,
  zPage,
  zPageSize,
} from "@/lib/api-v1/http";
import { couldBeId, idTaken } from "@/lib/api-v1/ids";
import { JOURNAL_CREATE, presentJournalEntry, readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { createJournalEntryOnce, listJournalEntriesByDate } from "@/lib/data/journal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const QUERY = z.object({
  page: zPage.optional().default(1),
  pageSize: zPageSize(50, 100).optional().default(50),
  goalId: z.string().optional(),
});

/**
 * The member's journal entries, by date newest first (then newest created first): the date
 * they gave an entry, else the day it was made. The same entries as the website's journal;
 * with `goalId`, only the ones written with that goal of theirs.
 */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const query = parseWith(QUERY, queryObject(ctx.url));
  const { goalId } = query;
  const { entries, total } =
    goalId === undefined || couldBeId(goalId)
      ? await listJournalEntriesByDate(user.id, {
          take: query.pageSize,
          skip: (query.page - 1) * query.pageSize,
          goalId,
        })
      : { entries: [], total: 0 };
  return ok({
    items: entries.map(presentJournalEntry),
    page: {
      number: query.page,
      size: query.pageSize,
      total,
      count: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  });
});

/**
 * A new entry, kept with one of the member's goals when it names one. Sent again with the
 * same `id`, it answers 200 with the entry as it stands. Shares the website's
 * `journal:<id>` write limit.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`journal:${user.id}`, "userWrite", { ip: ctx.ip, userId: user.id });
  const input = await readJsonCapped(ctx, JOURNAL_CREATE);
  if (input.goalId && !couldBeId(input.goalId)) throw notFound(NO_GOAL);
  const made = await createJournalEntryOnce(
    {
      userId: user.id,
      id: input.id,
      title: input.title,
      body: input.body,
      entryDate: input.date ?? null,
      goalId: input.goalId ?? null,
    },
    { ownGoalOnly: true },
  );
  if (!made.ok) throw made.reason === "id_taken" ? idTaken() : notFound(NO_GOAL);
  return ok({ entry: presentJournalEntry(made.entry) }, { status: made.created ? 201 : 200 });
});
