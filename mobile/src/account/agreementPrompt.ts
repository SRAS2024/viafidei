/**
 * "Show the Agreement now": asked when the server holds what a member has just pressed with 403
 * `agreement_required` (docs/api-v1.md §7.5), when they save a favorite while the account is
 * held, and by the app's root itself at a calm moment (AccountGate in app/_layout.tsx). The root
 * opens the Agreement screen; accepting it there resumes the waiting writes (src/account
 * acceptAgreement). Something that was sent by itself and held never asks from here: it only
 * notes that the Agreement waits (useAccount `agreementRequired`), and the calm moment follows.
 *
 * Kept free of React and the router, so the sync and the stores can ask from anywhere.
 */
type Listener = (why: AgreementPromptReason) => void;

/**
 * "launch": the app asks by itself; "asked": the server held what the member has just pressed
 * (Save, Mark complete).
 */
export type AgreementPromptReason = "launch" | "favorite" | "asked";

let listener: Listener | null = null;
let lastAt = Number.NEGATIVE_INFINITY;
/** Two reasons within this time (a launch and a favorite saved at once) open one screen. */
const QUIET_MS = 4000;
/**
 * A press is always answered, also by someone who has just closed the Agreement: only an ask of
 * the same moment is counted with it.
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
