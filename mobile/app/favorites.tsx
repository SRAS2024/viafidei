import { useRouter } from "expo-router";
import { View } from "react-native";

import { ListRow, Screen, Text } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useFavorites } from "@/store/favorites";
import { space } from "@/theme/tokens";

/** Favorites kept on this phone, newest first. */
export default function FavoritesScreen() {
  const t = useT();
  const router = useRouter();
  const items = useFavorites((s) => s.items);
  return (
    <Screen header="stack" title={t("site:profile.section.favorites")} testID="screen-favorites">
      <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
        <Text variant="meta" tone="faint">
          {t("favorites.onThisPhone")}
        </Text>
      </View>
      {!items.length ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Text variant="note" tone="soft">
            {t("favorites.empty")}
          </Text>
        </View>
      ) : null}
      {items.map((f) => {
        const p = pathForItem(f);
        return (
          <ListRow
            key={`${f.type}:${f.slug}`}
            title={f.title}
            detail={f.subtitle || undefined}
            onPress={p ? () => router.push(p) : undefined}
          />
        );
      })}
    </Screen>
  );
}
