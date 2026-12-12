import { useAccountHeader } from "@/onboarding/gate";
import { LegalText } from "@/screens/LegalText";

/**
 * Terms & Conditions, over the page that named them (1.4, design D8): Create account, the page
 * that asks a member to agree again, the update notice. Signed out: a page of the landing
 * (Back); inside the app: the modal (Close).
 */
export default function TermsScreen() {
  return <LegalText part="terms" place={useAccountHeader()} privacyPage="/account/privacy" />;
}
