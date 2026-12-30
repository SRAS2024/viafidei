import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { SupportActor } from "./actor";
import {
  ATTACHMENT_TYPES,
  extensionOf,
  fitsBeside,
  MAX_ATTACHMENT_BYTES,
  type AttachmentKind,
  type AttachmentType,
} from "./attachment-rules";
import { cleanText } from "./markup";
import { cleanOutboundFile } from "./outbound-files";
import { refusal, type SupportError, type SupportRefusal } from "./outcomes";
import { lockTicket } from "./ticket-lock";

/**
 * Files an admin attaches to a reply or a note. Their bytes are in the database, beside the
 * ticket, and go with it. There is no public address for any of them: the one way to read a
 * file is GET /api/admin/support/attachments/[id], behind a signed-in admin.
 *
 * The bytes decide what a file is, never the name or the type a browser claimed: each type has
 * a signature it must start with; text and CSV, which have none, must be valid UTF-8 with no
 * NUL and look like nothing else; a newer Word or Excel document must be a ZIP holding that
 * format's parts. The extension must then be one that type is known by. Limits: 10 MB a file,
 * 5 files a message, 25 MB together. A picture is stored without its metadata
 * (./outbound-files.ts).
 *
 * What a person's email brings is listed by name only and never kept
 * (`SupportItem.receivedFiles`).
 */

/** The longest file name kept. */
const MAX_FILENAME = 255;

const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

function startsWith(bytes: Buffer, signature: Buffer | string): boolean {
  const sig = typeof signature === "string" ? Buffer.from(signature, "latin1") : signature;
  return bytes.length >= sig.length && bytes.subarray(0, sig.length).equals(sig);
}

/** A ZIP whose part names (they are stored uncompressed in the headers) include every one given. */
function zipHolds(bytes: Buffer, ...names: string[]): boolean {
  return (
    startsWith(bytes, ZIP_MAGIC) &&
    names.every((name) => bytes.includes(Buffer.from(name, "latin1")))
  );
}

/** Valid UTF-8 with no NUL byte: what a text or CSV file must be. */
function isText(bytes: Buffer): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/**
 * What the bytes are, from their own first bytes, given the extension the
 * name has (needed only to tell the formats that share a container apart:
 * `.doc` from `.xls`, text from CSV). Null when they are none of the list.
 */
export function sniffType(bytes: Buffer, extension: string): AttachmentKind | null {
  if (bytes.length === 0) return null;
  if (startsWith(bytes, Buffer.from([0xff, 0xd8, 0xff]))) return "jpeg";
  if (startsWith(bytes, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (startsWith(bytes, "GIF87a") || startsWith(bytes, "GIF89a")) return "gif";
  if (
    bytes.length >= 12 &&
    startsWith(bytes, "RIFF") &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return "webp";
  if (startsWith(bytes, "%PDF-")) return "pdf";
  if (startsWith(bytes, OLE_MAGIC))
    return extension === "xls" || extension === "doc" ? extension : null;
  if (startsWith(bytes, ZIP_MAGIC)) {
    if (extension === "docx" && zipHolds(bytes, "[Content_Types].xml", "word/")) return "docx";
    if (extension === "xlsx" && zipHolds(bytes, "[Content_Types].xml", "xl/")) return "xlsx";
    return null;
  }
  if ((extension === "txt" || extension === "csv") && isText(bytes)) return extension;
  return null;
}

/**
 * A file name safe to store, show and send: the last path segment only,
 * control and direction characters removed, the characters file systems and
 * headers trip on replaced, at most 255 characters with its extension kept.
 * Empty becomes `attachment`.
 */
export function sanitizeFilename(raw: string): string {
  const last = String(raw).split(/[\\/]/).pop() ?? "";
  let name = cleanText(last)
    .replace(/[\n\t]/g, " ")
    .replace(/["<>:*?|;]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  if (name === "") name = "attachment";
  if (name.length > MAX_FILENAME) {
    const extension = extensionOf(name);
    const keep = extension === "" || extension.length > 10 ? "" : `.${extension}`;
    name = name.slice(0, MAX_FILENAME - keep.length) + keep;
  }
  return name;
}

/** An iPhone's HEIC photo, which cannot be written again here without its metadata. */
function isHeic(bytes: Buffer): boolean {
  return (
    bytes.length >= 12 &&
    bytes.subarray(4, 8).toString("latin1") === "ftyp" &&
    /^(heic|heix|hevc|hevx|mif1|msf1|heim|heis)$/.test(bytes.subarray(8, 12).toString("latin1"))
  );
}

export type CheckedFile =
  | { ok: true; kind: AttachmentKind; contentType: string; filename: string; size: number }
  | {
      ok: false;
      error: Extract<SupportError, "too_large" | "type" | "heic" | "unreadable">;
      filename: string;
    };

/** One file against the per-file rules: its size, and what its bytes and extension say it is. */
export function checkFile(rawName: string, bytes: Buffer): CheckedFile {
  const filename = sanitizeFilename(rawName);
  if (bytes.length === 0) return { ok: false, error: "unreadable", filename };
  if (bytes.length > MAX_ATTACHMENT_BYTES) return { ok: false, error: "too_large", filename };
  if (isHeic(bytes)) return { ok: false, error: "heic", filename };
  const extension = extensionOf(filename);
  const kind = sniffType(bytes, extension);
  if (kind === null) return { ok: false, error: "type", filename };
  const type: AttachmentType = ATTACHMENT_TYPES[kind];
  // The bytes decide; the name has to agree with them.
  if (!type.extensions.includes(extension)) return { ok: false, error: "type", filename };
  return { ok: true, kind, contentType: type.contentType, filename, size: bytes.length };
}

export type AttachmentMeta = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
};

/** Every column but the bytes: what every list of files selects. */
export const ATTACHMENT_META_SELECT = {
  id: true,
  filename: true,
  contentType: true,
  size: true,
} satisfies Prisma.SupportAttachmentSelect;

export function attachmentMeta(row: {
  id: string;
  filename: string;
  contentType: string;
  size: number;
}): AttachmentMeta {
  return { ...row, url: `/api/admin/support/attachments/${encodeURIComponent(row.id)}` };
}

export type DraftKind = "reply" | "note";

export function isDraftKind(value: unknown): value is DraftKind {
  return value === "reply" || value === "note";
}

export type AddAttachmentResult = { ok: true; attachment: AttachmentMeta } | SupportRefusal;

/**
 * Attach one file to an admin's draft on a ticket, making the draft when there is none. Checked,
 * cleaned of its metadata, then counted against what the draft already carries and written, all
 * under the ticket's lock, so files sent at the same moment take turns and none can carry the
 * draft past its limits.
 */
export async function addDraftAttachment(
  actor: SupportActor,
  ticketId: string,
  kind: DraftKind,
  file: { name: string; bytes: Buffer },
): Promise<AddAttachmentResult> {
  const checked = checkFile(file.name, file.bytes);
  if (!checked.ok) return refusal(checked.error);
  const cleaned = await cleanOutboundFile(checked.kind, file.bytes);
  if (!cleaned.ok) return refusal(cleaned.error);
  const bytes = cleaned.bytes;
  return prisma.$transaction(
    async (tx): Promise<AddAttachmentResult> => {
      const ticket = await lockTicket(tx, ticketId);
      if (ticket === null) return refusal("not_found");
      if (ticket.spamAt !== null) return refusal("in_spam");
      const draft = await tx.supportDraft.upsert({
        where: { ticketId_adminId_kind: { ticketId, adminId: actor.id, kind } },
        create: { ticketId, adminId: actor.id, kind },
        update: {},
        select: { id: true, attachments: { select: { size: true } } },
      });
      const over = fitsBeside(draft.attachments, bytes.length);
      if (over !== null) return refusal(over);
      const row = await tx.supportAttachment.create({
        data: {
          ticketId,
          draftId: draft.id,
          filename: checked.filename,
          contentType: checked.contentType,
          size: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          data: bytes,
          uploadedById: actor.id,
          uploadedByName: actor.name,
        },
        select: ATTACHMENT_META_SELECT,
      });
      return { ok: true, attachment: attachmentMeta(row) };
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}

/** Take one file off the admin's own draft. One that was sent, or is on somebody else's, is not theirs to take. */
export async function removeDraftAttachment(
  actor: SupportActor,
  id: string,
): Promise<{ ok: true; ticketId: string } | SupportRefusal> {
  const row = await prisma.supportAttachment.findUnique({
    where: { id },
    select: { ticketId: true, draft: { select: { adminId: true } } },
  });
  if (row === null || row.draft === null || row.draft.adminId !== actor.id)
    return refusal("item_not_found");
  // Only while it is still on the draft: the reply may be going out with it at this moment.
  const { count } = await prisma.supportAttachment.deleteMany({
    where: { id, draftId: { not: null } },
  });
  return count === 1 ? { ok: true, ticketId: row.ticketId } : refusal("changed");
}

/** One stored file with its bytes, for this admin: not one on another admin's unsent draft. */
export async function readAttachment(actor: SupportActor, id: string) {
  const row = await prisma.supportAttachment.findUnique({
    where: { id },
    select: {
      ticketId: true,
      filename: true,
      contentType: true,
      data: true,
      draft: { select: { adminId: true } },
    },
  });
  if (row === null || (row.draft !== null && row.draft.adminId !== actor.id)) return null;
  return row;
}

/** RFC 5987: the name as UTF-8, percent-encoded, and an ASCII stand-in for clients that cannot read it. */
export function contentDisposition(disposition: "inline" | "attachment", filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "attachment";
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** Whether a stored content type is one the console shows in the browser rather than downloads. */
export function servedInline(contentType: string): boolean {
  return Object.values(ATTACHMENT_TYPES).some(
    (type) => type.contentType === contentType && type.inline,
  );
}

/**
 * The response a file is served with: the type recorded when its bytes were checked, and
 * headers that keep a browser from guessing, storing or running anything.
 */
export function attachmentResponse(
  row: { filename: string; contentType: string },
  bytes: Uint8Array,
): Response {
  const known = Object.values(ATTACHMENT_TYPES).some(
    (type) => type.contentType === row.contentType,
  );
  const contentType = !known
    ? "application/octet-stream"
    : row.contentType.startsWith("text/")
      ? `${row.contentType}; charset=utf-8`
      : row.contentType;
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": contentDisposition(
        known && servedInline(row.contentType) ? "inline" : "attachment",
        row.filename,
      ),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy":
        "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Referrer-Policy": "no-referrer",
    },
  });
}
