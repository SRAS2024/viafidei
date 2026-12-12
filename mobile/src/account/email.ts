/**
 * One rule for an email address, looked at before anything is sent: exactly the server's own
 * (the website's src/lib/api-v1/auth-schemas.ts, zEmail). What it refuses is said at once, beside
 * the field, and nothing that it takes is refused here. __tests__/email-address.test.ts holds the
 * two together.
 */
export const EMAIL_MAX_LENGTH = 200;

/**
 * Plain letters, digits and _ ' + - with single full stops between them, an @, and a domain of at
 * least two parts whose last is letters only (zod's pattern, for an address in lower case).
 */
const ADDRESS = /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/;

/**
 * Pure and tested: what was typed as the server keeps it (without outer spaces, in lower case),
 * or null when the server would not take it as an address.
 */
export function emailAddress(typed: string): string | null {
  const address = typed.trim().toLowerCase();
  return address.length <= EMAIL_MAX_LENGTH && ADDRESS.test(address) ? address : null;
}
