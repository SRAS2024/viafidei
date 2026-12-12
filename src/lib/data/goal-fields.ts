/**
 * The fields of a goal, its steps and a milestone as the website and the apps both send
 * them: one set of limits and one way of cleaning the text, so what is kept from one of
 * them can always be saved again from the other.
 */
import { z } from "zod";

import {
  GOAL_DESCRIPTION_MAX,
  GOAL_STEP_MAX,
  GOAL_STEPS_AT_CREATION_MAX,
  GOAL_TITLE_MAX,
} from "@/app/profile/goals/limits";
import { storableJournalText } from "@/app/profile/journal/limits";
import { CLIENT_ID } from "@/lib/content-shared/client-id";

/** Text as the journal keeps it (CRLF to LF, no NUL, well-formed), without its outer spaces. */
function storableTrimmed(value: unknown): unknown {
  const clean = storableJournalText(value);
  return typeof clean === "string" ? clean.trim() : clean;
}

const requiredText = (max: number, missing: string) =>
  z.preprocess(
    storableTrimmed,
    z.string({ message: "Expected text." }).min(1, missing).max(max, `At most ${max} characters.`),
  );

export const goalTitle = requiredText(GOAL_TITLE_MAX, "A title is required.");

export const stepLabel = requiredText(GOAL_STEP_MAX, "A step needs some text.");

/** A description, where empty text and null both mean there is none. */
export const goalDescription = z.preprocess(
  (value) => {
    const clean = storableTrimmed(value);
    return clean === "" ? null : clean;
  },
  z
    .string({ message: "Expected text." })
    .max(GOAL_DESCRIPTION_MAX, `At most ${GOAL_DESCRIPTION_MAX} characters.`)
    .nullable(),
);

/** The steps a goal starts with. */
export const goalSteps = z
  .array(z.object({ label: stepLabel }))
  .max(GOAL_STEPS_AT_CREATION_MAX, `At most ${GOAL_STEPS_AT_CREATION_MAX} steps.`);

/**
 * What a template or a milestone is called in the database. Any other character is refused
 * here: one of them (NUL) the database refuses itself, which was a server error.
 */
export const slugName = z
  .string({ message: "Expected text." })
  .regex(/^[0-9A-Za-z_-]{1,120}$/, "Expected 1 to 120 letters, digits, hyphens or underscores.");

/** The id a form or an app made for what it creates (client-id.ts). */
export const clientId = z
  .string({ message: "Expected text." })
  .regex(CLIENT_ID, "Expected 20 to 40 lower-case letters and digits, starting with a letter.");
