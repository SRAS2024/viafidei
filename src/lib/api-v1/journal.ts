/**
 * Journals in the app API (docs/api-v1.md §7.8): the entry as an app reads it, what an app
 * sends, and the body reader for what a member writes (far more than the 16 KB the other
 * routes read).
 */
import { z } from "zod";

import { calendarDate } from "@/lib/data/calendar-date";
import { clientId } from "@/lib/data/goal-fields";
import { journalDateOf } from "@/lib/data/journal-date";
import { journalText, journalTitle } from "@/lib/data/journal-fields";
import { versionTime } from "@/lib/data/versions";

import { parseWith, V1Error, type V1Context } from "./http";

export interface JournalRow {
  id: string;
  goalId: string | null;
  title: string;
  body: string;
  isFavorite: boolean;
  entryDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** `JournalEntry` as the apps read it. `date` is entryDate, else the UTC date of createdAt. */
export function presentJournalEntry(row: JournalRow) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    date: journalDateOf(row),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    isFavorite: row.isFavorite,
    goalId: row.goalId,
  };
}

/** `date` is optional so that an entry with none is shown by the day it was created. */
export const JOURNAL_CREATE = z.object({
  id: clientId.optional(),
  title: journalTitle,
  body: journalText.optional().default(""),
  date: calendarDate.optional(),
  /** One of the member's own goals, to keep the entry with it. */
  goalId: z.string({ message: "Expected a goal's id." }).min(1, "Expected a goal's id.").nullish(),
});

export const JOURNAL_PATCH = z
  .object({
    title: journalTitle.optional(),
    body: journalText.optional(),
    date: calendarDate.optional(),
    /** The `updatedAt` of the version it was made on: a newer one is then never overwritten. */
    baseUpdatedAt: versionTime.optional(),
  })
  .refine((v) => v.title !== undefined || v.body !== undefined || v.date !== undefined, {
    message: "Send at least one of title, body and date.",
  });

/** Room for a goal with its steps, or any other writing but a journal entry's. */
const WRITING_LIMIT_BYTES = 128 * 1024;

/**
 * The request's JSON body, read up to `limitBytes` and parsed by `schema`. Over the limit is
 * a 413 whether the length is declared or only found by reading; an empty body reads as `{}`.
 */
export async function readJsonCapped<T extends z.ZodType>(
  ctx: V1Context,
  schema: T,
  limitBytes: number = WRITING_LIMIT_BYTES,
): Promise<z.infer<T>> {
  const tooLarge = () =>
    new V1Error("too_large", `The body is larger than ${Math.round(limitBytes / 1024)} KB.`, {
      reason: "too_large",
      limitBytes,
    });
  const declared = Number.parseInt(ctx.req.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declared) && declared > limitBytes) throw tooLarge();

  const chunks: Uint8Array[] = [];
  let total = 0;
  if (ctx.req.body) {
    const reader = ctx.req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limitBytes) {
        await reader.cancel().catch(() => undefined);
        throw tooLarge();
      }
      chunks.push(value);
    }
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.length > 0 && !/^application\/json\b/i.test(ctx.req.headers.get("content-type") ?? "")) {
    throw new V1Error("invalid_request", "Send the body as application/json.", {
      issues: [{ path: "", message: "Expected Content-Type: application/json." }],
    });
  }
  let data: unknown;
  try {
    data = text.length ? JSON.parse(text) : {};
  } catch {
    throw new V1Error("invalid_request", "The body is not valid JSON.", {
      issues: [{ path: "", message: "Not valid JSON." }],
    });
  }
  return parseWith(schema, data);
}
