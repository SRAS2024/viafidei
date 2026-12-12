import { useAccountHeader } from "@/onboarding/gate";
import { LegalText } from "@/screens/LegalText";

/**
 * Privacy Policy, over the page that named it (1.4, design D8): the Terms & Conditions, or the
 * support form. Signed out: a page of the landing (Back); inside the app: the modal (Close).
 */
export default function PrivacyScreen() {
  return <LegalText part="privacy" place={useAccountHeader()} />;
}
