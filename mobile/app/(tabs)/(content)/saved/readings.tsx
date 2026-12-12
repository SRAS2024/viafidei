import { useEffect } from "react";

import { useT } from "@/i18n";
import { SavedReadingCard, savedReadingId } from "@/mycontent/SavedReadingCard";
import { SavedPage } from "@/mycontent/SavedParts";
import { useSavedReadings } from "@/store/savedReadings";
import { syncSavedReadings } from "@/sync/account";

/**
 * Saved › Saved Readings (1.3, T1): the days' readings the member saved with Save beside them on
 * the calendar, newest saved first; each opens that day's readings in the Church it was saved
 * under. They are the account's (kept here to open offline). The week the readings plan keeps
 * on this device is not listed here: it is not something the member saved.
 */
export default function SavedReadings() {
  const t = useT();
  const items = useSavedReadings((s) => s.items);
  // The list as the account has it now (saved on another phone a moment ago).
  useEffect(() => {
    void syncSavedReadings();
  }, []);
  return (
    <SavedPage
      title={t("saved.readings")}
      testID="screen-saved-readings"
      items={items}
      idOf={savedReadingId}
      card={(r) => <SavedReadingCard r={r} />}
      empty={{ text: t("saved.empty.readings"), testID: "readings-empty" }}
    />
  );
}
