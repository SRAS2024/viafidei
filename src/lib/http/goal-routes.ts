import { jsonError } from "./responses";

/**
 * The answer to a change the goals data turned down, for the website's goals routes. A 409
 * says why: `completed` (the goal is finished, so only deleting it is left) or `id_taken`.
 */
export function goalRefused(reason: "not_found" | "forbidden" | "completed" | "id_taken") {
  return reason === "completed" || reason === "id_taken"
    ? jsonError("conflict", { message: reason })
    : jsonError(reason);
}
