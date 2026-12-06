/**
 * Saved readings in the app API (docs/api-v1.md §7.9). A reading is named exactly as
 * `GET /api/v1/readings` names it, and validated the same way.
 */
import { z } from "zod";

import { storableJournalText } from "@/app/profile/journal/limits";
import type { SavedReadingKey } from "@/lib/data/saved-readings";

import { parseWith } from "./http";
import { CHURCHES, dateFor } from "./today";

/** The longest title kept for a saved reading. */
export const SAVED_READING_TITLE_MAX = 200;

const REFERENCE = z.object({
  church: z.enum(CHURCHES).optional().default("roman"),
  mass: z.enum(["vigil", "day"]).optional(),
  variant: z
    .string()
    .regex(/^[a-z][a-z-]{0,39}$/, "Not a formulary key.")
    .optional(),
});

/** `{ title }`: what the day was called when saved ("Second Sunday of Advent"). */
export const SAVED_READING_BODY = z.object({
  title: z
    .preprocess(
      (value) => {
        const clean = storableJournalText(value);
        return typeof clean === "string" ? clean.trim() : clean;
      },
      z
        .string({ message: "Expected text." })
        .max(SAVED_READING_TITLE_MAX, `At most ${SAVED_READING_TITLE_MAX} characters.`),
    )
    .optional()
    .default(""),
});

/** The key a request names: `date` from the path, the rest from the query. */
export function savedReadingKey(
  userId: string,
  rawDate: string,
  query: Record<string, string>,
): SavedReadingKey {
  const date = dateFor(rawDate, undefined);
  const reference = parseWith(REFERENCE, query);
  return {
    userId,
    date,
    church: reference.church,
    mass: reference.mass ?? "",
    variant: reference.variant ?? "",
  };
}

export function presentSavedReading(row: {
  id: string;
  createdAt: Date;
  date: Date;
  church: string;
  mass: string;
  variant: string;
  title: string;
}) {
  return {
    savedId: row.id,
    savedAt: row.createdAt.toISOString(),
    date: row.date.toISOString().slice(0, 10),
    church: row.church,
    mass: row.mass || null,
    variant: row.variant || null,
    title: row.title,
  };
}
