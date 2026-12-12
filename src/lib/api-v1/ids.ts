import { V1Error } from "./http";

/**
 * Whether `id` could be one of ours. One that is too long, or has any other character, is
 * nobody's, and is never looked up (the database refuses some characters outright).
 */
export const couldBeId = (id: string): boolean => /^[0-9A-Za-z_-]{1,100}$/.test(id);

/** The id an app made for what it creates already names something that is not its own. */
export const idTaken = () =>
  new V1Error("conflict", "This id is already in use. Make a new one.", { reason: "id_taken" });
