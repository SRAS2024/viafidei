import type { ApiError } from "./errors";

/**
 * Too many requests at once, from everybody behind one internet address (a parish hall, a phone
 * company): the website says in how many seconds to ask again (429, docs/api-v1.md §1.6). A page
 * then asks again by itself, and says that it will.
 */

/** How long a page waits for that without a word, before it says why it is not shown (ms). */
export const PAGE_WAITS_MS = 4000;

/** The longest wait after which a page asks again without being told to (s). */
const SOON_S = 90;

/** All who were refused may ask again at the same moment: they come back one after another. */
const SPREAD_MS = 5000;

type Refusal = Partial<Pick<ApiError, "code" | "retryAfter">>;

/** Pure and tested: a page that was refused so asks again by itself. */
export const asksAgain = (error: Refusal | null | undefined): boolean =>
  error?.code === "rate_limited" && error.retryAfter !== undefined && error.retryAfter <= SOON_S;

/** Pure and tested: after how long it does (ms); null: not by itself. */
export function againInMs(
  error: Refusal | null | undefined,
  random: () => number = Math.random,
): number | null {
  if (!error || !asksAgain(error)) return null;
  return (error.retryAfter ?? 0) * 1000 + Math.round(random() * SPREAD_MS);
}

/** The refusals after which what was asked for has come without anybody's doing. */
const over = new WeakSet<ApiError>();

export const cameByItself = (after: ApiError): void => void over.add(after);

/**
 * Whether the page that `error` stood for has come by itself: the notice goes then, and the screen
 * reader that stood on it needs a place (PageFailure).
 */
export const hasComeByItself = (error: object): boolean => over.has(error as ApiError);
