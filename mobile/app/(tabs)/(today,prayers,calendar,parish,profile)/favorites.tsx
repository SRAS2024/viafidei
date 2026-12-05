import { View } from "react-native";

import { announce, spoken } from "@/a11y";
import { Button, EmptyState, GroupedList, GroupedRow, Screen, Text } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { withdrawnLine } from "@/screens/withdrawn";
import { useAccount } from "@/store/account";
import { useFavorites, type Favorite } from "@/store/favorites";
import { size, space } from "@/theme/tokens";

/** A favorite whose item was withdrawn: the name, why it is gone, and Remove. */
function WithdrawnRow({ f }: { f: Favorite }) {
  const t = useT();
  const remove = useFavorites((s) => s.remove);
  const line = withdrawnLine(t, f.withdrawn?.reason);
  return (
    <View
      testID={`favorite-withdrawn-${f.type}-${f.slug}`}
      style={{
        minHeight: size.linkRow,
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: space.tight,
        paddingHorizontal: space.gutter,
      }}
    >
      <View
        accessible
        accessibilityLabel={spoken(`${f.title}. ${line}`)}
        style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, paddingVertical: space.close }}
      >
        <Text variant="rowTitle" tone="soft">
          {f.title}
        </Text>
        <Text variant="meta" tone="faint">
          {line}
        </Text>
      </View>
      <Button
        variant="quiet"
        label={t("favorites.removeShort")}
        spokenLabel={t("favorites.removeNamed", { title: f.title })}
        testID={`favorite-remove-${f.type}-${f.slug}`}
        onPress={() => {
          remove(f.type, f.slug);
          announce(t("favorites.removed", { title: f.title }));
        }}
      />
    </View>
  );
}

/**
 * Favorites, newest first: kept on this phone, and with the account (on the member's other
 * devices and the website) while signed in. One that was withdrawn stays, marked, until the
 * member removes it.
 */
export default function FavoritesScreen() {
  const t = useT();
  const router = useNav();
  const items = useFavorites((s) => s.items);
  const signedIn = useAccount((s) => Boolean(s.user));
  return (
    <Screen
      header="stack"
      title={t("site:profile.section.favorites")}
      lede={signedIn ? t("favorites.synced") : t("favorites.onThisPhone")}
      ledeTestID="favorites-where"
      testID="screen-favorites"
    >
      {!items.length ? <EmptyState text={t("favorites.empty")} testID="favorites-empty" /> : null}
      {items.length ? (
        // One card of rows, newest first (DESIGN-1.1 §8.2).
        <GroupedList testID="favorites-list">
          {items.map((f) => {
            if (f.withdrawn) return <WithdrawnRow key={`${f.type}:${f.slug}`} f={f} />;
            const p = pathForItem(f);
            return (
              <GroupedRow
                key={`${f.type}:${f.slug}`}
                title={f.title}
                detail={f.subtitle || undefined}
                onPress={p ? () => router.push(p) : undefined}
              />
            );
          })}
        </GroupedList>
      ) : null}
    </Screen>
  );
}
