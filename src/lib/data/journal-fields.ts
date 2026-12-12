/**
 * The fields of a journal entry as the website and the apps both send them, with one set of
 * limits and one way of cleaning the text.
 */
import { z } from "zod";

import { JOURNAL_BODY_MAX, JOURNAL_TITLE_MAX } from "@/app/profile/journal/limits";
import { storableName, storableText } from "@/lib/content-shared/plain-text";

export const journalTitle = z.preprocess(
  storableName,
  z
    .string({ message: "Expected text." })
    .min(1, "A title is required.")
    .max(JOURNAL_TITLE_MAX, `At most ${JOURNAL_TITLE_MAX} characters.`),
);

/** The text, which may be empty: an app keeps an entry that is only a title. */
export const journalText = z.preprocess(
  storableText,
  z
    .string({ message: "Expected text." })
    .max(JOURNAL_BODY_MAX, `At most ${JOURNAL_BODY_MAX} characters.`),
);
