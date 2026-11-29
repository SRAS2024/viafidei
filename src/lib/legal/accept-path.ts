/**
 * Where the website's acceptance screen is, with where to go after it. No server
 * imports here: the save buttons use it in the browser too.
 */
export const AGREEMENT_ACCEPT_PATH = "/agreement/accept";

/** The error a member write answers when the current Agreement has not been accepted. */
export const AGREEMENT_REQUIRED_ERROR = "agreement_required";

export function agreementAcceptPath(next: string | null | undefined): string {
  return next ? `${AGREEMENT_ACCEPT_PATH}?next=${encodeURIComponent(next)}` : AGREEMENT_ACCEPT_PATH;
}
