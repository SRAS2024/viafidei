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

/** The failures after which it is asked for again without a press, and those that this has ended. */
const asking = new WeakSet<ApiError>();
const over = new WeakSet<ApiError>();

/** What is missing because of `after` is asked for again by itself: its time, or the internet, has come. */
export const askedByItself = (after: ApiError): void => void asking.add(after);

/** What was missing because of `after` is here. */
export function cameAfter(after: ApiError): void {
  if (asking.delete(after)) over.add(after);
}

/**
 * Whether what `error` stood for has come by itself: the notice goes then, and the screen reader
 * that stood on it needs a place (AnswerProblem).
 */
export const hasComeByItself = (error: ApiError): boolean => over.has(error);
