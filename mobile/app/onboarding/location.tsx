import * as Location from "expo-location";

import { useT } from "@/i18n";
import { PermissionStep } from "@/onboarding/PermissionStep";

/**
 * First open, step 1 (DESIGN-1.1 §3.2): why Via Fidei asks for location, in the privacy label's
 * words, then the system's own alert (when in use; approximate on both platforms). Nothing is
 * fetched here: the location is used only when Parishes near me is tapped.
 */
export default function LocationStep() {
  const t = useT();
  return (
    <PermissionStep
      step="location"
      glyph="location"
      title={t("onboarding.location.title")}
      body={t("onboarding.location.body")}
      ask={() => Location.requestForegroundPermissionsAsync()}
    />
  );
}
