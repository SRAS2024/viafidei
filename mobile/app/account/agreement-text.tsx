import { useAccountHeader } from "@/onboarding/gate";
import { WholeAgreement } from "@/screens/LegalText";

/**
 * The full Via Fidei Agreement, in the app (not a browser). Signed out: a page of the landing
 * (Back); inside the app: the 1.1 modal (Close). Its two halves have pages of their own since
 * 1.4 (Terms & Conditions, Privacy Policy: src/screens/LegalText.tsx).
 */
export default function AgreementTextScreen() {
  return <WholeAgreement place={useAccountHeader()} />;
}
