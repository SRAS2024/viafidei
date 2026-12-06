import { useMemo, useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Screen } from "@/components";
import { useT } from "@/i18n";
import { cardKey, FavoriteCard } from "@/mycontent/cards";
import { RemovablePart } from "@/mycontent/removal";
import { SacramentArtCard } from "@/mycontent/SacramentArtCard";
import { savedSacraments } from "@/mycontent/saved";
import { CenteredEmpty } from "@/mycontent/SavedParts";
import { useFavorites } from "@/store/favorites";
import { space } from "@/theme/tokens";

/**
 * Saved › Sacraments (1.3, T1 and K1): each sacrament the member saved as a large card with its
 * painting (a detail of Rogier van der Weyden's Seven Sacraments), in the Catechism's order; a
 * saved page about the sacraments that is none of the seven follows as a plain card.
 */
export default function SavedSacraments() {
  const t = useT();
  const emptyRef = useRef<ViewRef>(null);
  const favorites = useFavorites((s) => s.items);
  const { painted, plain } = useMemo(() => savedSacraments(favorites), [favorites]);
  const ids = useMemo(
    () => [...painted.map((p) => cardKey(p.favorite)), ...plain.map(cardKey)],
    [painted, plain],
  );
  return (
    <Screen header="stack" title={t("saved.sacraments")} testID="screen-saved-sacraments">
      <View
        style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.related }}
      >
        <RemovablePart ids={ids} heading={emptyRef}>
          {ids.length ? (
            <>
              {painted.map((p) => (
                <SacramentArtCard key={cardKey(p.favorite)} sacrament={p.key} f={p.favorite} />
              ))}
              {plain.map((f) => (
                <FavoriteCard key={cardKey(f)} f={f} />
              ))}
            </>
          ) : (
            <CenteredEmpty
              text={t("saved.empty.sacraments")}
              focusRef={emptyRef}
              testID="sacraments-empty"
            />
          )}
        </RemovablePart>
      </View>
      <View style={{ height: space.section }} />
    </Screen>
  );
}
