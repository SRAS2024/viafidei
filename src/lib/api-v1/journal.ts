/**
 * Journals in the app API (docs/api-v1.md §7.8): the entry as an app reads it, its fields
 * as the website's own journal limits and cleaning take them, and the body reader for the
 * routes (an entry within its limits is far larger than the 16 KB the other routes read).
 */
import { z } from "zod";

import { journalDateOf } from "@/lib/data/journal-date";
import {
  JOURNAL_BODY_MAX,
  JOURNAL_JSON_LIMIT_BYTES,
  JOURNAL_TITLE_MAX,
  storableJournalText,
} from "@/app/profile/journal/limits";

import { parseWith, V1Error, type V1Context } from "./http";
import { dateFor } from "./today";

export interface JournalRow {
  id: string;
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
  };
}

/** Text as the website keeps it (CRLF to LF, no NUL, well-formed), then the title trimmed. */
const title = z.preprocess(
  (value) => {
    const clean = storableJournalText(value);
    return typeof clean === "string" ? clean.trim() : clean;
  },
  z
    .string({ message: "Expected text." })
    .min(1, "A title is required.")
    .max(JOURNAL_TITLE_MAX, `At most ${JOURNAL_TITLE_MAX} characters.`),
);

const body = z.preprocess(
  storableJournalText,
  z
    .string({ message: "Expected text." })
    .max(JOURNAL_BODY_MAX, `At most ${JOURNAL_BODY_MAX} characters.`),
);

/** A real calendar date, 1970-01-01 to 2099-12-31, as the Date (UTC midnight) a DATE column keeps. */
const date = z.string({ message: "Expected YYYY-MM-DD." }).transform((raw, ctx) => {
  try {
    return dateFor(raw, undefined);
  } catch {
    ctx.addIssue({
      code: "custom",
      message: "Expected a real date, YYYY-MM-DD, between 1970-01-01 and 2099-12-31.",
    });
    return z.NEVER;
  }
});

/** `date` is optional so that an entry with none is shown by the day it was created. */
export const JOURNAL_CREATE = z.object({
  title,
  body: body.optional().default(""),
  date: date.optional(),
});

export const JOURNAL_PATCH = z
  .object({ title: title.optional(), body: body.optional(), date: date.optional() })
  .refine((v) => v.title !== undefined || v.body !== undefined || v.date !== undefined, {
    message: "Send at least one of title, body and date.",
  });

/** An id too long to be one of ours is nobody's entry. */
export const JOURNAL_ID_MAX = 100;

/**
 * The request's JSON body, read up to `limitBytes` (128 KB by default: any entry within its
 * limits fits, as on the website) and parsed by `schema`. Over the limit is a 413 whether
 * the length is declared or only found by reading; an empty body reads as `{}`.
 */
export async function readJsonCapped<T extends z.ZodType>(
  ctx: V1Context,
  schema: T,
  limitBytes: number = JOURNAL_JSON_LIMIT_BYTES,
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
