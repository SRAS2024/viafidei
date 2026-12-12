/**
 * What an answer or the phone's storage gives is looked at before it is used: a file of an older
 * version, or a damaged one, never reaches a page.
 */
export const isText = (v: unknown): v is string => typeof v === "string";
