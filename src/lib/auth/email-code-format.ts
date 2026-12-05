/**
 * How a verification code is written and read, with nothing that needs the server: the
 * website's code field checks a typed code with the same rule the server applies
 * (src/lib/auth/email-code.ts re-exports these).
 */

/** Exactly six digits. */
export const EMAIL_CODE_LENGTH = 6;

/** How the email shows a code: two groups of three, "123 456". */
export function formatEmailCode(code: string): string {
  const half = Math.floor(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

/** Spaces, hyphens and dashes a reader may type or paste between the digits. */
const SEPARATORS = /[\s \-‐-―−.·・]/g;

/**
 * What a member typed, as six ASCII digits, or null. Accepts the code as the email shows
 * it ("123 456"), pasted with a hyphen, or typed in full-width digits by a Chinese or
 * Korean keyboard (NFKC folds "１２３" to "123").
 */
export function normalizeEmailCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 64) return null;
  const digits = input.normalize("NFKC").replace(SEPARATORS, "");
  return new RegExp(`^[0-9]{${EMAIL_CODE_LENGTH}}$`).test(digits) ? digits : null;
}
