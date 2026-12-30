/**
 * What the ticket page (`/admin/support/V12`) hands its client components: plain,
 * serialisable values only, so nothing a Server Component holds (a `Date`, a Prisma row)
 * crosses into the browser by accident. The server-side shapes are in `src/lib/support/`
 * (`TicketView`, `DraftView`); the page copies from them the fields these components draw.
 */

/** A file on a draft or a message, as the composer and the conversation list it. */
export interface AttachmentProp {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
}

/** An admin's saved draft of one kind: its text and the files already on it. */
export interface DraftProp {
  body: string;
  attachments: AttachmentProp[];
}

/** One admin a ticket can be given to (`activeSupportAdmins`). */
export interface AdminOption {
  id: string;
  name: string;
}

/** The four single-letter shortcuts the ticket page answers to. */
export type Hotkey = "s" | "a" | "r" | "n";

/** Which composer is open. */
export type ComposerKind = "reply" | "note";
