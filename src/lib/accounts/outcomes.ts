import { MAX_NOTE_LENGTH, MIN_NOTE_LENGTH } from "./member-actions";

/**
 * What the Accounts pages say after a form. A form comes back with a short code in the
 * address: `?done=` at the top of the page, or `?problem=` with `&at=` the form it is about,
 * which says it beside the field. A code that is not one of these says nothing, so a link can
 * never put its own words into the console.
 */

const DONE = {
  held: "On hold. They are signed out everywhere, and cannot sign in until the hold is lifted.",
  lifted: "The hold is lifted. They can sign in again.",
  signed_out: "Signed out everywhere. They can sign in again with their password.",
  session_ended: "That session is ended.",
  reset: "The password reset link was emailed to them. It works once, for 15 minutes.",
  noted: "The note was added.",
  deleted: "The account is deleted.",
} as const;

const PROBLEMS = {
  reason: "Choose a reason.",
  note: `Write why, in at least ${MIN_NOTE_LENGTH} characters.`,
  long: `That is too long to keep. Use at most ${MAX_NOTE_LENGTH.toLocaleString("en-US")} characters.`,
  confirm: "Tick the box to say yes.",
  password: "That password is not correct.",
  attempts: "Too many attempts. Wait a moment and try again.",
  failed: "Could not delete the account. Try again.",
  admin_role: "That is an admin's own record, not a member's account. It is not deleted here.",
  missing: "That account no longer exists.",
  already: "This account is already on hold.",
  not_held: "This account is not on hold.",
  gone: "That session had already ended.",
  none: "They were not signed in anywhere, so there was nothing to end.",
  on_hold: "The account is on hold, so a new password would open nothing. Lift the hold first.",
  unsent: "The email did not go out. Try again in a few minutes.",
  waiting: "Three links have gone to this address in the last 15 minutes. Wait, then try again.",
  search: "Type at least two letters of a name or an email address.",
  search_over: "That search can no longer be read. Type it again.",
  form: "That form could not be read. Try again.",
} as const;

export type AccountDone = keyof typeof DONE;
export type AccountProblem = keyof typeof PROBLEMS;

/** The forms of an account's page; each says its own refusals. */
export const ACCOUNT_FORMS = ["hold", "lift", "sessions", "reset", "note", "delete"] as const;
export type AccountForm = (typeof ACCOUNT_FORMS)[number];

export function doneSentence(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(DONE, code) ? DONE[code as AccountDone] : null;
}

export function problemSentence(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(PROBLEMS, code)
    ? PROBLEMS[code as AccountProblem]
    : null;
}

/** A refusal, and the field of its form that it is about, if any. */
export type Refusal = { code: AccountProblem; sentence: string };

/** The refusal in the address that belongs to this form, or null. */
export function refusalAt(
  form: AccountForm,
  query: { problem?: unknown; at?: unknown },
): Refusal | null {
  const sentence = problemSentence(query.problem);
  return sentence !== null && query.at === form
    ? { code: query.problem as AccountProblem, sentence }
    : null;
}
