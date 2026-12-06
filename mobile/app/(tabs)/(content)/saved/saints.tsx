import { useMemo, useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Screen } from "@/components";
import { useT } from "@/i18n";
import { cardKey, FavoriteCard } from "@/mycontent/cards";
import { RemovablePart } from "@/mycontent/removal";
import { savedSaints } from "@/mycontent/saved";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { useFavorites } from "@/store/favorites";
import { space } from "@/theme/tokens";

/**
 * Saved › Saints (1.3, T1): the saints the member saved, with Our Lady's titles and apparitions,
 * the Doctors of the Church and the popes (the menu's Saints group), newest first, each as the
 * website's favorites card (it opens the page; Remove asks first).
 */
export default function SavedSaints() {
  const t = useT();
  const emptyRef = useRef<ViewRef>(null);
  const favorites = useFavorites((s) => s.items);
  const saints = useMemo(() => savedSaints(favorites), [favorites]);
  const ids = useMemo(() => saints.map(cardKey), [saints]);
  return (
    <Screen header="stack" title={t("saved.saints")} testID="screen-saved-saints">
      <View
        style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}
      >
        <RemovablePart ids={ids} heading={emptyRef}>
          {saints.length ? (
            saints.map((f) => <FavoriteCard key={cardKey(f)} f={f} />)
          ) : (
            <CenteredEmpty
              text={t("saved.empty.saints")}
              focusRef={emptyRef}
              testID="saints-empty"
            />
          )}
        </RemovablePart>
      </View>
      <View style={{ height: space.section }} />
    </Screen>
  );
}
