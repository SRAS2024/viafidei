import { ATTACHMENT_TYPES } from "@/lib/support/attachment-rules";
import { SUPPORT_DONE, isSupportDone } from "@/lib/support/outcomes";

import type { Hotkey } from "./types";

/**
 * Every sentence the ticket page says, and the small rules behind its
 * controls, with nothing from React or the server in them: the Server
 * Components and the client components draw the same words, and the tests
 * hold them without a renderer.
 *
 * The words are written to be heard as well as read — the Super Admin uses
 * VoiceOver — so they are whole phrases ("Not sent to s•••@gmail.com: the email could not be sent") rather than
 * symbols, abbreviations or colour.
 */

/* ---------------------------------------------------------------------- */
/* Times and sizes                                                          */
/* ---------------------------------------------------------------------- */

// The console's one way of writing a moment (`components/admin/local-time.ts`), shared with `LocalTime`.
export { formatDay, formatWhen, utcWhen } from "@/components/admin/local-time";

/** A file size in words a screen reader says well: "512 bytes", "48 KB", "1.2 MB". */
export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size < 0) return "unknown size";
  if (size < 1024) return `${Math.round(size)} ${Math.round(size) === 1 ? "byte" : "bytes"}`;
  const kb = size / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1).replace(/\.0$/, "") : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1).replace(/\.0$/, "") : Math.round(mb)} MB`;
}

/** "PDF", "PNG image", … for a stored content type; the type itself for anything else. */
export function fileTypeLabel(contentType: string): string {
  const known = Object.values(ATTACHMENT_TYPES).find((type) => type.contentType === contentType);
  return known?.label ?? "File";
}

/** The line that names a saved draft while the composer is closed. */
export function draftSentence(kind: "reply" | "note"): string {
  return kind === "reply" ? "You have a saved reply draft." : "You have a saved note draft.";
}

/** Beside the files an email brought: their names are listed and nothing else of them is kept. */
export function receivedFilesSentence(count: number): string {
  return count === 1
    ? "The email had a file with it. Only its name is kept."
    : `The email had ${count} files with it. Only their names are kept.`;
}

/**
 * Under a message that came from another address than the ticket's: anybody who was sent a copy
 * can answer into it, and a reply never goes to them.
 */
export function otherAddressSentence(from: string, contact: string): string {
  return `Emailed from ${from}. Replies still go to ${contact}.`;
}

/** "photo.jpg, 48 KB". */
export function receivedFileText(file: { name: string; size: number }): string {
  return file.size > 0 ? `${file.name}, ${formatBytes(file.size)}` : file.name;
}

/**
 * Above a conversation too long to draw whole: "This conversation is long:
 * only its newest 1,000 items are shown here, and its 25 oldest are not."
 */
export function olderItemsSentence(leftOut: number, shown: number): string {
  const count = (n: number) => n.toLocaleString("en-US");
  const oldest = leftOut === 1 ? "its oldest item is" : `its ${count(leftOut)} oldest are`;
  return `This conversation is long: only its newest ${count(shown)} items are shown here, and ${oldest} not.`;
}

/* ---------------------------------------------------------------------- */
/* The person sidebar                                                       */
/* ---------------------------------------------------------------------- */

/** Up to two letters for the circle when there is no photo: "JS" for Jane Smith. */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word));
  const letters =
    words.length <= 1 ? [words[0]?.[0]] : [words[0]?.[0], words[words.length - 1]?.[0]];
  const initials = letters
    .filter((letter): letter is string => typeof letter === "string")
    .join("");
  return initials === "" ? "?" : initials.toUpperCase();
}

/* ---------------------------------------------------------------------- */
/* The conversation                                                         */
/* ---------------------------------------------------------------------- */

/** What became of the email that tells a person their request arrived; one copied from the old console has no record of it. */
function confirmationSentence(state: string | null): string {
  switch (state) {
    case "failed":
      return "The confirmation email could not be sent to them";
    case "bounced":
      return "The confirmation email to them bounced";
    case "sending":
      return "It is not known yet whether the confirmation email was sent to them";
    default:
      return "The confirmation email was sent to them";
  }
}

/**
 * A status or assignment change, as one line of the conversation (without
 * its time, which the page adds). `author.key` is null for the desk itself —
 * routing, or the person reopening a ticket by writing again. `delivery` is
 * what became of the email, for the one event that is an email.
 */
export function eventSentence(
  event: { kind: string; from: string | null; to: string | null },
  author: { key: string | null; name: string },
  delivery: { state: string } | null = null,
): string {
  const system = author.key === null;
  const who = author.name;
  switch (event.kind) {
    case "status": {
      const to = event.to ?? "another status";
      if (system && event.from === "Closed" && event.to === "Active") {
        return "They wrote again, so the status changed from Closed to Active";
      }
      if (event.from === null)
        return system ? `Status set to ${to} automatically` : `${who} set the status to ${to}`;
      return system
        ? `Status changed from ${event.from} to ${to} automatically`
        : `${who} changed the status from ${event.from} to ${to}`;
    }
    case "assigned": {
      const to = event.to ?? "an admin";
      return system ? `Assigned to ${to} automatically` : `${who} assigned the ticket to ${to}`;
    }
    case "unassigned": {
      const from = event.from === null ? "" : ` from ${event.from}`;
      return system ? `Unassigned${from} automatically` : `${who} unassigned the ticket${from}`;
    }
    case "spam":
      return `${who} moved the ticket to Spam${event.to === null ? "" : ` as ${event.to}`}${event.from === null ? "" : `; it was ${event.from}`}`;
    case "unspam":
      return `${who} took the ticket out of Spam${event.to === null ? "" : `; it is ${event.to} now`}`;
    case "confirmation":
      return confirmationSentence(delivery?.state ?? null);
    case "said":
      // Copied from the old console, which wrote its events in words: "closed the request".
      return `${who} ${event.to ?? "updated the ticket"}`;
    default:
      return system ? "The ticket was updated" : `${who} updated the ticket`;
  }
}

/**
 * What happened to a reply's email. `recipient` is already masked by the
 * server (`s•••@gmail.com`).
 */
export function deliverySentence(
  delivery: { state: string } | null,
  recipient: string | null,
  canRetry: boolean,
): string {
  const to = recipient === null || recipient === "" ? "" : ` to ${recipient}`;
  if (delivery === null) return `Email status unknown${to}.`;
  switch (delivery.state) {
    case "sending":
      return canRetry
        ? `Sending${to} was interrupted, so it may not have been emailed.`
        : `Sending${to}…`;
    case "sent":
      return `Emailed${to}.`;
    case "delivered":
      return `Delivered${to}.`;
    case "bounced":
      return `Not delivered${to}: the email bounced.`;
    case "failed":
      return `Not sent${to}: the email could not be sent.`;
    case "complained":
      return `Delivered${to}, and the recipient marked it as spam.`;
    default:
      return `Email status unknown${to}.`;
  }
}

/* ---------------------------------------------------------------------- */
/* Assignment                                                               */
/* ---------------------------------------------------------------------- */

/**
 * The ticket's assignment as one line, without its time: "Assigned to you
 * by Jane Doe", "Assigned to Sam Lee automatically", "You assigned it to
 * yourself", "Assigned to Sam Lee by you", "Not assigned to anyone". `at`
 * is when, or null when there is nothing to date.
 */
export function assignmentNotice(ticket: {
  assignee: { key: string; name: string } | null;
  assignment: { byName: string | null; automatic: boolean; byYou?: boolean; at: Date } | null;
  assignedToYou: boolean;
}): { text: string; at: Date | null } {
  if (ticket.assignee === null) return { text: "Not assigned to anyone", at: null };
  const whom = ticket.assignedToYou ? "you" : ticket.assignee.name;
  const assignment = ticket.assignment;
  if (assignment === null) return { text: `Assigned to ${whom}`, at: null };
  if (assignment.automatic || assignment.byName === null)
    return { text: `Assigned to ${whom} automatically`, at: assignment.at };
  if (assignment.byYou === true)
    return {
      text: ticket.assignedToYou ? "You assigned it to yourself" : `Assigned to ${whom} by you`,
      at: assignment.at,
    };
  return { text: `Assigned to ${whom} by ${assignment.byName}`, at: assignment.at };
}

/** The latest ticket assigned to this admin, when it is another one: "Ticket #V12 was assigned to you by Jane Doe". */
export function latestAssignmentSentence(notice: {
  label: string;
  assignedByName: string | null;
  automatic: boolean;
}): string {
  const ticket = `Ticket ${notice.label}`;
  return notice.automatic || notice.assignedByName === null
    ? `${ticket} was assigned to you automatically`
    : `${ticket} was assigned to you by ${notice.assignedByName}`;
}

/* ---------------------------------------------------------------------- */
/* The Assign and status pickers                                            */
/* ---------------------------------------------------------------------- */

function normalised(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** The status pill's filter: the label starts with what was typed (`a`, `esc`, `clo`), ignoring case. */
export function matchesStatus(label: string, typed: string): boolean {
  return normalised(label).startsWith(normalised(typed));
}

/** The Assign pill's filter: the whole name, or any word of it, starts with what was typed. */
export function matchesName(name: string, typed: string): boolean {
  const wanted = normalised(typed);
  if (wanted === "") return true;
  const full = normalised(name);
  return full.startsWith(wanted) || full.split(" ").some((word) => word.startsWith(wanted));
}

/**
 * The option the picker highlights as the text changes: the first that
 * matches, or none while nothing is typed (arrow keys choose then) — so
 * Enter applies exactly what was typed for, and does nothing when nothing
 * matches.
 */
export function firstActive(typed: string, matches: number): number {
  return normalised(typed) === "" || matches === 0 ? -1 : 0;
}

/* ---------------------------------------------------------------------- */
/* Hotkeys                                                                  */
/* ---------------------------------------------------------------------- */

/** The key event fields the guard reads (a `KeyboardEvent` has them all). */
export interface KeyLike {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
}

/** The focused element's fields the guard reads (an `Element` has them all). */
export interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?(name: string): string | null;
  closest?(selector: string): unknown;
}

/** Input types that take no typing: a letter pressed on one is not text. */
const NON_TEXT_INPUTS = new Set([
  "button",
  "checkbox",
  "radio",
  "submit",
  "reset",
  "file",
  "image",
  "range",
  "color",
]);

/** Roles whose own keys are letters: text fields, and the menus and lists that move by first letter. */
const KEY_ROLES = new Set([
  "textbox",
  "searchbox",
  "combobox",
  "spinbutton",
  "listbox",
  "option",
  "menu",
  "menuitem",
  "menubar",
  "grid",
  "tree",
  "slider",
]);

/** True when a letter typed now belongs to the focused control rather than to the page. */
export function isTypingTarget(target: TargetLike | null | undefined): boolean {
  if (target === null || target === undefined) return false;
  const tag = (target.tagName ?? "").toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") {
    const type = (target.getAttribute?.("type") ?? "text").toLowerCase();
    if (!NON_TEXT_INPUTS.has(type)) return true;
  }
  if (target.isContentEditable === true) return true;
  const role = target.getAttribute?.("role");
  if (typeof role === "string" && KEY_ROLES.has(role.toLowerCase())) return true;
  const inside = target.closest?.(
    '[role="menu"], [role="listbox"], [role="combobox"], [contenteditable=""], [contenteditable="true"], dialog[open]',
  );
  return inside !== null && inside !== undefined;
}

/**
 * The shortcut a key press asks for, or null: `s` status, `a` assign, `r`
 * reply, `n` note — only with no modifier key, not while composing or
 * auto-repeating, not while a dialog is open, and never while the focus is
 * in a text field, a menu or a list, where a letter is the control's own.
 */
export function hotkeyFor(
  event: KeyLike,
  target: TargetLike | null | undefined,
  dialogOpen: boolean,
): Hotkey | null {
  if (event.defaultPrevented === true) return null;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.isComposing === true || event.repeat === true) return null;
  if (dialogOpen) return null;
  if (isTypingTarget(target)) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : "";
  return key === "s" || key === "a" || key === "r" || key === "n" ? key : null;
}

/** The shortcuts, as the visible list and the `aria-keyshortcuts` values show them. */
export const SHORTCUTS: ReadonlyArray<{ key: Hotkey | "Escape"; does: string }> = [
  {
    key: "s",
    does: "Change the status. Type the first letters (a for Active, e for Escalated, c for Closed), then press Enter.",
  },
  { key: "a", does: "Assign the ticket. Type a name, then press Enter." },
  { key: "r", does: "Write a reply." },
  { key: "n", does: "Add an internal note." },
  { key: "Escape", does: "Close an open list or menu." },
];

/* ---------------------------------------------------------------------- */
/* Outcomes                                                                 */
/* ---------------------------------------------------------------------- */

export interface Said {
  message: string;
  tone: "status" | "alert";
}

/** What a reply (or a retried reply) came back with, as one sentence. */
export function replySentence(
  done: unknown,
  data: { recipient?: unknown; status?: unknown; statusChanged?: unknown },
): Said {
  const to =
    typeof data.recipient === "string" && data.recipient !== "" ? ` to ${data.recipient}` : "";
  switch (done) {
    case "replied":
      return {
        message:
          data.statusChanged === true && data.status === "closed"
            ? `Reply sent${to}. The ticket is now Closed.`
            : `Reply sent${to}.`,
        tone: "status",
      };
    case "replied_kept":
      return { message: `Reply sent${to}. The ticket stays Escalated.`, tone: "status" };
    case "reply_sending":
      return { message: SUPPORT_DONE.reply_sending, tone: "status" };
    case "reply_saved_not_sent":
      return {
        message: `The reply was saved but could not be emailed${to}. Choose Send again to try once more.`,
        tone: "alert",
      };
    default:
      return { message: isSupportDone(done) ? SUPPORT_DONE[done] : "Done.", tone: "status" };
  }
}
