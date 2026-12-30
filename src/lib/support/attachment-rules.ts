import type { SupportError } from "./outcomes";

/**
 * What can be attached to a reply or a note, and how much: the rules alone, with no imports
 * beyond a type, so the composer's file picker (a client component) offers exactly what the
 * server takes. `attachments.ts` applies them to the bytes.
 */

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
/** Together, on one message: the mail service takes 40 MB once a file is written as text, a third longer. */
export const MAX_ATTACHMENTS_TOTAL_BYTES = 25 * 1024 * 1024;

/**
 * One upload request: a whole 10 MB file and the form around it. It stays under what the
 * middleware buffers before a route reads a body (`middlewareClientMaxBodySize` in
 * next.config.js), past which a body would arrive cut off, so the composer attaches files one
 * upload at a time.
 */
export const MAX_UPLOAD_REQUEST_BYTES = 12 * 1024 * 1024;

/** The most pixels an image may have: its metadata is removed by decoding and writing it again. */
export const MAX_IMAGE_PIXELS = 40_000_000;

export interface AttachmentType {
  contentType: string;
  extensions: readonly string[];
  /** Shown in the browser (images a browser draws safely); everything else downloads. */
  inline: boolean;
  label: string;
}

/** The closed list of what can be attached. */
export const ATTACHMENT_TYPES = {
  jpeg: {
    contentType: "image/jpeg",
    extensions: ["jpg", "jpeg"],
    inline: true,
    label: "JPEG image",
  },
  png: { contentType: "image/png", extensions: ["png"], inline: true, label: "PNG image" },
  gif: { contentType: "image/gif", extensions: ["gif"], inline: true, label: "GIF image" },
  webp: { contentType: "image/webp", extensions: ["webp"], inline: true, label: "WebP image" },
  pdf: { contentType: "application/pdf", extensions: ["pdf"], inline: false, label: "PDF" },
  txt: { contentType: "text/plain", extensions: ["txt"], inline: false, label: "Text file" },
  csv: { contentType: "text/csv", extensions: ["csv"], inline: false, label: "CSV file" },
  doc: {
    contentType: "application/msword",
    extensions: ["doc"],
    inline: false,
    label: "Word document",
  },
  docx: {
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extensions: ["docx"],
    inline: false,
    label: "Word document",
  },
  xls: {
    contentType: "application/vnd.ms-excel",
    extensions: ["xls"],
    inline: false,
    label: "Excel spreadsheet",
  },
  xlsx: {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extensions: ["xlsx"],
    inline: false,
    label: "Excel spreadsheet",
  },
} as const satisfies Record<string, AttachmentType>;

export type AttachmentKind = keyof typeof ATTACHMENT_TYPES;

/** Whether a file an admin chose is a HEIC photo, by its name or the type the browser gave it (the server reads its bytes). */
export function looksLikeHeic(name: string, type: string): boolean {
  return (
    ["heic", "heif"].includes(extensionOf(name)) ||
    /^image\/hei[cf](-sequence)?$/i.test(type.trim())
  );
}

/**
 * The `accept` attribute for the composer's file picker. HEIC is left out on purpose: iPhone
 * Safari then hands over a JPEG copy of the photo; one that still arrives is refused (`heic`).
 */
export const ATTACHMENT_ACCEPT = (Object.keys(ATTACHMENT_TYPES) as AttachmentKind[])
  .map((kind) => ATTACHMENT_TYPES[kind])
  .flatMap((type) => [type.contentType, ...type.extensions.map((extension) => `.${extension}`)])
  .join(",");

/** The lowercased extension of a name, or ''. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 || dot === name.length - 1 ? "" : name.slice(dot + 1).toLowerCase();
}

/**
 * Whether one more file of `size` fits beside files already on the message:
 * at most `MAX_ATTACHMENTS`, at most `MAX_ATTACHMENTS_TOTAL_BYTES` together.
 * Null when it fits; the refusal otherwise.
 */
export function fitsBeside(
  existing: readonly { size: number }[],
  size: number,
): Extract<SupportError, "too_many_files" | "total_too_large"> | null {
  if (existing.length >= MAX_ATTACHMENTS) return "too_many_files";
  const total = existing.reduce((sum, file) => sum + file.size, 0);
  if (total + size > MAX_ATTACHMENTS_TOTAL_BYTES) return "total_too_large";
  return null;
}
