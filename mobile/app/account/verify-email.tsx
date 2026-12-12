import { useLocalSearchParams } from "expo-router";

import { useAccountHeader } from "@/onboarding/gate";
import { VerifyEmail } from "@/screens/VerifyEmail";

/**
 * Verify email outside Profile's own stack: over the tabs with Close (right after the sign-up,
 * and for the email's link without its token), or a page of the landing with Back. Profile
 * settings opens the same page in its tab (/profile/settings/email).
 */
export default function VerifyEmailScreen() {
  const { sent, created } = useLocalSearchParams<{ sent?: string; created?: string }>();
  const header = useAccountHeader();
  return (
    <VerifyEmail
      place={header === "modal" ? "modal" : "landing"}
      emailSent={sent !== "0"}
      justCreated={created === "1"}
    />
  );
}
