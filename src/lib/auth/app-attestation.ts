/**
 * The place for a device check on app sign-up (Apple's App Attest, Google's Play
 * Integrity), which could show that a request comes from a genuine copy of the app.
 *
 * There is no such check. An app may send an `attestation` with the new account
 * (docs/api-v1.md §7.2); nothing looks at it, every request is answered "unverified", and
 * no limit is wider or tighter for any verdict. What holds the apps' sign-up is the signed
 * note and the limits in ./app-registration.ts. The register route refuses a sign-up on
 * "failed", which nothing returns.
 */
export type AttestationVerdict = "verified" | "unverified" | "failed";

export interface AttestationInput {
  platform: "ios" | "android";
  token?: string | null;
  keyId?: string | null;
  /** The registration note's nonce (IssuedRegistrationToken.challenge). */
  challenge: string;
}

export async function verifyAppAttestation(input: AttestationInput): Promise<AttestationVerdict> {
  void input;
  return "unverified";
}
