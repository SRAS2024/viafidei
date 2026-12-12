import { LegalText } from "@/screens/LegalText";

/** Account management › Terms & Conditions: the app's own page, slid in inside the tab. */
export default function ProfileTermsScreen() {
  return <LegalText part="terms" place="stack" privacyPage="/profile/account/privacy" />;
}
