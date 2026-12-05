/**
 * The website's /verify-email page, with what it should say. Sign-up lands there ("We have
 * sent a verification email to …"), and its two forms come back there with their answer
 * when they were sent as plain posts (pressed before the page's script had run).
 */
export type VerifyEmailPageState = {
  /** Where "Not now" and "Continue" go: a same-site path (safeNextPath), else /profile. */
  next?: string | null;
  /** "0" when the sign-up email could not be sent; the page then says so and offers Resend. */
  sent?: "0";
  /** "1" after a right code: the page says the address is verified. */
  verified?: "1";
  /** Why a code was refused: invalid_code, expired, too_many_tries, rate_limited, error. */
  error?: string;
  /** "1" after Resend sent a new email. */
  resent?: "1";
  /** Why Resend did not send one: rate_limited, not_sent. */
  resend?: string;
};

export const VERIFY_EMAIL_PATH = "/verify-email";

export function verifyEmailPagePath(state: VerifyEmailPageState = {}): string {
  const query = new URLSearchParams();
  const order: Array<keyof VerifyEmailPageState> = [
    "next",
    "sent",
    "verified",
    "error",
    "resent",
    "resend",
  ];
  for (const key of order) {
    const value = state[key];
    if (value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `${VERIFY_EMAIL_PATH}?${text}` : VERIFY_EMAIL_PATH;
}
