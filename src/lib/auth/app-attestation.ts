/**
 * The hook for device attestation on app sign-up: Apple App Attest (iOS) and Google
 * Play Integrity (Android) prove that a request comes from the genuine Via Fidei app on
 * a real device, which bots driving the API by script cannot fake.
 *
 * TODO(apps lane): verify the platform's attestation here once the apps send it.
 *   - iOS: App Attest attestation object for key id, challenge = the registration
 *     note's `challenge`; check the certificate chain to Apple's App Attest root, the
 *     App ID 9PS2WKDYU3.com.averentium.viafidei and the nonce.
 *   - Android: Play Integrity token (decrypt via the Play Integrity API), check
 *     requestDetails.nonce, appIntegrity.packageName com.averentium.viafidei and
 *     appRecognitionVerdict PLAY_RECOGNIZED.
 * Until then every request is "unverified" and allowed; the registration note, the
 * per-connection and site-wide caps still apply. A "failed" verdict refuses sign-up.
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
