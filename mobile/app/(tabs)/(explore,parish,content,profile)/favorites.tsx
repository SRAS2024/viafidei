import { useState } from "react";
import { View } from "react-native";

import { ChipGroup } from "@/components";
import { useT } from "@/i18n";
import { cardKey, FavoriteCard } from "@/mycontent/cards";
import { FAVORITE_GROUPS, favoriteGroup } from "@/mycontent/kinds";
import { SavedPage } from "@/mycontent/SavedParts";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { space } from "@/theme/tokens";

const ALL = "ALL";

/**
 * All saved content (the favorites page until 1.4), newest first, as the website's page (1.2):
 * its filter chips ("All", then only the kinds something is saved in) and a collection card for
 * each (the name, its kind, Remove in red at the foot, asked first), however many there are.
 * Its title is the words of the row in Saved that opens it ("All saved content (3)"). Kept on
 * this phone, and with the account (on the member's other devices and the website) while signed
 * in. One that was withdrawn stays, marked, until the member removes it.
 */
export default function FavoritesScreen() {
  const t = useT();
  const items = useFavorites((s) => s.items);
  const signedIn = useAccount((s) => Boolean(s.user));
  const [filter, setFilter] = useState(ALL);
  const groups = FAVORITE_GROUPS.map((g) => ({
    g,
    n: items.filter((f) => favoriteGroup(f.type).key === g.key).length,
  })).filter((x) => x.n > 0);
  // The last of a kind removed: back to All.
  const active = groups.some((x) => x.g.key === filter) ? filter : ALL;
  const shown = active === ALL ? items : items.filter((f) => favoriteGroup(f.type).key === active);
  return (
    <SavedPage
      title={t("saved.allTitle")}
      lede={signedIn ? t("favorites.synced") : t("favorites.onThisPhone")}
      ledeTestID="favorites-where"
      testID="screen-favorites"
      items={shown}
      idOf={cardKey}
      card={(f) => <FavoriteCard f={f} />}
      empty={{ text: t("favorites.empty"), testID: "favorites-empty" }}
      above={
        // One kind only: a filter would offer nothing to choose.
        groups.length > 1 ? (
          <View style={{ paddingBottom: space.gutter }}>
            <ChipGroup
              label={t("saved.filterLabel")}
              align="center"
              value={active}
              onChange={setFilter}
              options={[
                { key: ALL, label: t("site:ourLady.filter.all"), count: items.length },
                ...groups.map(({ g, n }) => ({ key: g.key, label: t(g.label), count: n })),
              ]}
            />
          </View>
        ) : null
      }
    />
  );
}
