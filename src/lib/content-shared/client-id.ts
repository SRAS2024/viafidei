/**
 * The id a form or an app gives what it is about to create. It is made before the request
 * is sent, so a request sent again because its answer was lost finds what the first one
 * made instead of making a second.
 */
export const CLIENT_ID = /^[a-z][a-z0-9]{19,39}$/;

export function makeClientId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `c${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
