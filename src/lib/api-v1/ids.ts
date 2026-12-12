/** What two requests for the same thing can come to: the 409 answers they share. */
import { V1Error } from "./http";

/** The id an app made for what it creates already names something that is not its own. */
export const idTaken = () =>
  new V1Error("conflict", "This id is already in use. Make a new one.", { reason: "id_taken" });

/**
 * The change was made on an older version than the one there is. `present` is that one, in the
 * shape its GET gives it: `{ entry }` or `{ goal }` (src/lib/data/versions.ts).
 */
export const changedElsewhere = (present: { entry: object } | { goal: object }) =>
  new V1Error("conflict", "There is a newer version than the one this change was made on.", {
    reason: "changed_elsewhere",
    ...present,
  });
