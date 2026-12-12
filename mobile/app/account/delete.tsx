import { useAccountHeader } from "@/onboarding/gate";
import { DeleteAccount } from "@/screens/DeleteAccount";

/**
 * Delete account outside Profile's own stack: over the tabs with Close, or a page of the landing
 * with Back (its Agreement's "Delete instead": signed in, not yet through the doors). Profile
 * opens the same page in its tab (/profile/account/delete).
 */
export default function DeleteAccountScreen() {
  return <DeleteAccount place={useAccountHeader() === "modal" ? "modal" : "landing"} />;
}
