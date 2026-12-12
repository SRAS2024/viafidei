/**
 * "Show the Agreement now": asked when the server holds an account write with 403
 * `agreement_required` (docs/api-v1.md §7.5), when a member saves a favorite while the
 * account is held, and once at launch. The app's root (app/_layout.tsx) opens the Agreement
 * screen; accepting it there resumes the waiting writes (src/account acceptAgreement).
 *
 * Kept free of React and the router, so the sync and the stores can ask from anywhere.
 */
type Listener = (why: AgreementPromptReason) => void;

/** "asked": the server held what the member has just pressed (Save, Mark complete). */
export type AgreementPromptReason = "launch" | "held-write" | "favorite" | "asked";

let listener: Listener | null = null;
let lastAt = Number.NEGATIVE_INFINITY;
/** Two holds within this time (the settings and favorites of one sync) open one screen. */
const QUIET_MS = 4000;
/**
 * A press is always answered, also by someone who has just closed the Agreement: only a hold of
 * the same moment (the sync's and the press's own) is counted with it.
 */
const ASKED_QUIET_MS = 1000;

export function onAgreementPrompt(fn: Listener | null): void {
  listener = fn;
}

/** The Agreement's pages that are open (under the text it opens too). */
let open = 0;

/** The page says that it is open, and, with what this returns, that it has closed. */
export function agreementPageOpened(): () => void {
  open += 1;
  let closed = false;
  return () => {
    if (!closed) open -= 1;
    closed = true;
  };
}

/**
 * Asks the root to show the Agreement. Several asks at once open it once, and nothing opens
 * while it is open already: a write held meanwhile would put a second one over the Terms &
 * Conditions being read from the first.
 */
export function promptAgreement(why: AgreementPromptReason, now = Date.now()): boolean {
  const quiet = why === "asked" ? ASKED_QUIET_MS : QUIET_MS;
  if (!listener || open > 0 || now - lastAt < quiet) return false;
  lastAt = now;
  listener(why);
  return true;
}

/** Tests and sign-out: the next ask is answered at once. */
export function resetAgreementPrompt(): void {
  lastAt = Number.NEGATIVE_INFINITY;
}
