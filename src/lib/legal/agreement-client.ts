import { AGREEMENT_REQUIRED_ERROR, agreementAcceptPath } from "./accept-path";

/** True when a member write was refused because the current Agreement is not accepted yet. */
export async function isAgreementRequired(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  const body = (await res
    .clone()
    .json()
    .catch(() => null)) as { error?: unknown } | null;
  return body?.error === AGREEMENT_REQUIRED_ERROR;
}

/**
 * Sends the member to the acceptance screen, and back to this page after it. The
 * acceptance screen is a new page with its own heading, so a screen reader announces
 * where the member is; nothing was saved, so nothing on this page claims it was.
 */
export function goToAgreement(): void {
  const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  window.location.assign(agreementAcceptPath(here));
}

/** For a save button: when the write needs the Agreement first, go there and say so. */
export async function sendToAgreementIfRequired(res: Response): Promise<boolean> {
  if (!(await isAgreementRequired(res))) return false;
  goToAgreement();
  return true;
}
