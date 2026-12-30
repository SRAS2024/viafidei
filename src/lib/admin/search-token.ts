import crypto from "node:crypto";

import { getPurposeKey } from "@/lib/security/keys";

/**
 * What an admin typed into a search for a member, sealed for the page's address. A name or an
 * email address does not belong in a URL, where it reaches server logs and the browser's
 * history; sealed, the results are still a page with an address of its own, so its links, its
 * page 2 and the Back button work without JavaScript.
 */
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function sealSearch(words: string): string {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", getPurposeKey("admin-search"), iv);
  const text = Buffer.concat([cipher.update(words, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), text]).toString("base64url");
}

/** What was typed, or null for anything this server did not seal. */
export function openSearch(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 1000) return null;
  try {
    const sealed = Buffer.from(token, "base64url");
    const iv = sealed.subarray(0, IV_BYTES);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getPurposeKey("admin-search"), iv);
    decipher.setAuthTag(sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const text = sealed.subarray(IV_BYTES + TAG_BYTES);
    return Buffer.concat([decipher.update(text), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
