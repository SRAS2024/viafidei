import { z } from "zod";

import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import {
  ok,
  parseWith,
  queryObject,
  requireAuth,
  v1Route,
  zPage,
  zPageSize,
} from "@/lib/api-v1/http";
import { JOURNAL_CREATE, presentJournalEntry, readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { createJournalEntry, listJournalEntriesByDate } from "@/lib/data/journal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const QUERY = z.object({
  page: zPage.optional().default(1),
  pageSize: zPageSize(50, 100).optional().default(50),
});

/**
 * The member's journal entries, by date newest first (then newest created first): the date
 * they gave an entry, else the day it was made. The same entries as the website's journal.
 */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const query = parseWith(QUERY, queryObject(ctx.url));
  const { entries, total } = await listJournalEntriesByDate(user.id, {
    take: query.pageSize,
    skip: (query.page - 1) * query.pageSize,
  });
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

/** A new entry. Shares the website's `journal:<id>` write limit. */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`journal:${user.id}`, "userWrite", { ip: ctx.ip, userId: user.id });
  const input = await readJsonCapped(ctx, JOURNAL_CREATE);
  const entry = await createJournalEntry({
    userId: user.id,
    title: input.title,
    body: input.body,
    entryDate: input.date ?? null,
  });
  return ok({ entry: presentJournalEntry(entry) }, { status: 201 });
});
