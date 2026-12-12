import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { notFound, ok, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { changedElsewhere } from "@/lib/api-v1/ids";
import { JOURNAL_PATCH, presentJournalEntry, readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { JOURNAL_JSON_LIMIT_BYTES } from "@/app/profile/journal/limits";
import { deleteJournalEntry, getJournalEntry, updateJournalEntry } from "@/lib/data/journal";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { id: string };

const NOT_FOUND = "No journal entry of yours has this id.";

/** One entry; another member's id is as unknown as one that was never made. */
export const GET = v1RouteWith<Params>(
  { policy: "apiRead", cache: "none" },
  async (ctx, params) => {
    const { user } = requireAuth(ctx);
    const found = await getJournalEntry(params.id, user.id);
    if (!found.ok) throw notFound(NOT_FOUND);
    return ok({ entry: presentJournalEntry(found.entry) });
  },
);

/**
 * Change title, body and/or date. `isFavorite` is never changed here. With `baseUpdatedAt`, a
 * change made on an older version than the one there is answers 409 with that one.
 */
export const PATCH = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, params) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`journal:${user.id}`, "userWrite", { ip: ctx.ip, userId: user.id });
  const input = await readJsonCapped(ctx, JOURNAL_PATCH, JOURNAL_JSON_LIMIT_BYTES);
  const patch = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.body !== undefined ? { body: input.body } : {}),
    ...(input.date !== undefined ? { entryDate: input.date } : {}),
  };
  const result = await updateJournalEntry(params.id, user.id, patch, input.baseUpdatedAt);
  if (!result.ok) {
    throw result.reason === "changed_elsewhere"
      ? changedElsewhere({ entry: presentJournalEntry(result.entry) })
      : notFound(NOT_FOUND);
  }
  return ok({ entry: presentJournalEntry(result.entry) });
});

/** Delete an entry (idempotent: an unknown or another member's id deletes nothing, and says 204). */
export const DELETE = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, params) => {
  const { user } = requireAuth(ctx);
  await takeOrRefuse(`journal:${user.id}`, "userWrite", { ip: ctx.ip, userId: user.id });
  await deleteJournalEntry(params.id, user.id);
  return ok(null, { status: 204 });
});
