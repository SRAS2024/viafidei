/**
 * Which update notices have been closed in this browser (Agreement section 32): for each
 * account, the newest version of the Terms & Conditions it was told about. The notice on
 * Profile is shown once per version, per account, per browser.
 *
 * Browser only. Every storage call is guarded: where the browser keeps nothing, a closed
 * notice stays closed until the page is loaded again.
 */
export const TERMS_READ_STORAGE_KEY = "vf-terms-read";

/** More accounts than one browser meets; the one longest unseen goes first. */
const MAX_ACCOUNTS = 10;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What was closed since the page loaded, for a browser that keeps nothing. */
const sinceLoad = new Map<string, string>();

function kept(): Array<[string, string]> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(TERMS_READ_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(
      (entry): entry is [string, string] =>
        Array.isArray(entry) &&
        typeof entry[0] === "string" &&
        typeof entry[1] === "string" &&
        ISO_DAY.test(entry[1]),
    );
  } catch {
    return [];
  }
}

/** The newest version this account was told about here, or null. */
export function termsToldTo(account: string): string | null {
  const versions = kept()
    .filter(([name]) => name === account)
    .map(([, version]) => version);
  const now = sinceLoad.get(account);
  if (now) versions.push(now);
  return versions.sort().at(-1) ?? null;
}

/** Keeps that this account has been told of `version`. */
export function keepTermsTold(account: string, version: string): void {
  const told = termsToldTo(account);
  const newest = told && told > version ? told : version;
  sinceLoad.set(account, newest);
  try {
    const others = kept().filter(([name]) => name !== account);
    window.localStorage.setItem(
      TERMS_READ_STORAGE_KEY,
      JSON.stringify([...others, [account, newest]].slice(-MAX_ACCOUNTS)),
    );
  } catch {
    // Storage blocked or full: it stays closed until the page is loaded again.
  }
}

/** For tests: forget what was closed since the page loaded. */
export function forgetTermsToldSinceLoad(): void {
  sinceLoad.clear();
}
