/**
 * Every answer the Support desk's routes give, as a closed set: a code a
 * client can branch on (and a no-JavaScript form carries back in its query
 * string as `?done=` or `?error=`), and the one finished sentence the
 * console shows for it in a `role="status"` (done) or `role="alert"`
 * (error) line. A code that is not in the set is never printed; it reads as
 * `failed`.
 *
 * No imports, so the console's client components can show the same sentences.
 */

export const SUPPORT_DONE = {
  replied: "Reply sent.",
  replied_kept: "Reply sent. The ticket stays Escalated.",
  reply_saved_not_sent: "The reply was saved but could not be emailed. Try sending it again.",
  noted: "Note added.",
  note_edited: "Note saved.",
  note_deleted: "Note deleted.",
  status: "Status changed.",
  assigned: "Assigned.",
  unassigned: "Unassigned.",
  available: "Availability is on: new tickets can be assigned to you.",
  unavailable: "Availability is off: no new tickets will be assigned to you.",
  draft_saved: "Draft saved.",
  draft_discarded: "Draft discarded.",
  attached: "File attached.",
  attachment_removed: "File removed.",
  unchanged: "Nothing changed.",
  spam: "Moved to Spam.",
  unspam: "Taken out of Spam.",
  reply_sending:
    "The reply is saved and still being sent. Reload the page in a minute to see whether it has gone.",
} as const;

export const SUPPORT_ERRORS = {
  not_found: "That ticket was not found.",
  item_not_found: "That message was not found on this ticket.",
  changed: "Somebody changed this ticket a moment ago. Reload the page and try again.",
  sent_before:
    "What you sent before the connection dropped was received, without your later changes. Reload the page to see it before you send this.",
  empty: "Write something first.",
  too_long: "That is too long. Shorten it and try again.",
  invalid: "That request could not be read.",
  not_active_admin: "That admin is not an active admin, so the ticket cannot be assigned to them.",
  not_yours: "Only the note’s author or the Super Admin can change that note.",
  not_a_note: "Only a note can be edited or deleted.",
  not_failed: "That reply was already sent.",
  too_many_files: "A message can carry at most 5 files.",
  too_large: "That file is larger than 10 MB.",
  total_too_large: "The files on a message can come to at most 25 MB together.",
  upload_too_large: "One upload can carry at most 12 MB. Attach the files one at a time.",
  type: "That kind of file can’t be attached. JPEG, PNG, GIF and WebP pictures, PDF, text, CSV, Word and Excel files can.",
  heic: "Photos in HEIC format can’t be attached. Choose the photo again from your Photos app, or save it as JPEG first.",
  too_many_pixels:
    "That image has more than 40 megapixels, so it can’t be attached. Make it smaller and try again.",
  unreadable: "That file could not be read.",
  storage: "The file could not be stored. Try again in a moment.",
  rate: "That is a lot at once. Wait a minute and try again.",
  unavailable: "The database is not available, so nothing was done.",
  forbidden: "Your role does not include that.",
  search_words: "Type at least 2 characters, and at most 120, or a ticket number.",
  in_spam: "This ticket is in Spam. Take it out of Spam first.",
  failed: "That did not go through. Try again.",
} as const;

export type SupportDone = keyof typeof SUPPORT_DONE;
export type SupportError = keyof typeof SUPPORT_ERRORS;

/** The HTTP status each refusal is answered with. */
export const SUPPORT_ERROR_STATUS: Record<SupportError, number> = {
  not_found: 404,
  item_not_found: 404,
  changed: 409,
  sent_before: 409,
  empty: 400,
  too_long: 400,
  invalid: 400,
  not_active_admin: 409,
  not_yours: 403,
  not_a_note: 409,
  not_failed: 409,
  too_many_files: 400,
  too_large: 413,
  total_too_large: 413,
  upload_too_large: 413,
  type: 415,
  heic: 415,
  too_many_pixels: 413,
  unreadable: 400,
  storage: 503,
  rate: 429,
  unavailable: 503,
  forbidden: 403,
  search_words: 400,
  in_spam: 409,
  failed: 500,
};

export function isSupportDone(value: unknown): value is SupportDone {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SUPPORT_DONE, value);
}

export function isSupportError(value: unknown): value is SupportError {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SUPPORT_ERRORS, value);
}

/**
 * The sentence a Support route refused with, or null. Only an answer that also carries its
 * `code` has one: the console's gate, which answers before the route runs, puts a bare word
 * such as "unauthorized" in `error`, and that is never read out to anybody.
 */
export function statedRefusal(data: Record<string, unknown> | null | undefined): string | null {
  const stated = data?.["error"];
  return typeof data?.["code"] === "string" && typeof stated === "string" && stated !== ""
    ? stated
    : null;
}

/** A refusal from a `lib/support` function: its code, which says everything. */
export interface SupportRefusal {
  ok: false;
  error: SupportError;
}

export function refusal(error: SupportError): SupportRefusal {
  return { ok: false, error };
}
