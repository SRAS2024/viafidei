import { useEffect, useMemo, useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Screen } from "@/components";
import { useT } from "@/i18n";
import { RemovablePart } from "@/mycontent/removal";
import { SavedReadingCard, savedReadingId } from "@/mycontent/SavedReadingCard";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { useSavedReadings } from "@/store/savedReadings";
import { syncSavedReadings } from "@/sync/account";
import { space } from "@/theme/tokens";

/**
 * Saved › Saved Readings (1.3, T1): the days' readings the member saved with Save beside them on
 * the calendar, newest saved first; each opens that day's readings in the Church it was saved
 * under. They are the account's (kept here to open offline). The week the readings plan keeps
 * on this device is not listed here: it is not something the member saved.
 */
export default function SavedReadings() {
  const t = useT();
  const emptyRef = useRef<ViewRef>(null);
  const items = useSavedReadings((s) => s.items);
  const ids = useMemo(() => items.map(savedReadingId), [items]);
  // The list as the account has it now (saved on another phone a moment ago).
  useEffect(() => {
    void syncSavedReadings();
  }, []);
  return (
    <Screen header="stack" title={t("saved.readings")} testID="screen-saved-readings">
      <View
        style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}
      >
        <RemovablePart ids={ids} heading={emptyRef}>
          {items.length ? (
            items.map((r) => <SavedReadingCard key={savedReadingId(r)} r={r} />)
          ) : (
            <CenteredEmpty
              text={t("saved.empty.readings")}
              focusRef={emptyRef}
              testID="readings-empty"
            />
          )}
        </RemovablePart>
      </View>
      <View style={{ height: space.section }} />
    </Screen>
  );
}
