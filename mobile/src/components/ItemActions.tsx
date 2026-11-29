import { useRouter } from "expo-router";
import { Share, View } from "react-native";

import { announce } from "@/a11y";
import type { ItemType } from "@/api/types";
import { useT } from "@/i18n";
import { useFavorites, useIsFavorite } from "@/store/favorites";
import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Button } from "./Button";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** Only etviafidei.com links are shared (a payload's URL is checked, never trusted). */
export function shareUrl(url: string | undefined, fallbackPath: string): string {
  if (url && /^https:\/\/(www\.)?etviafidei\.com\//.test(url)) return url;
  return `https://etviafidei.com${fallbackPath}`;
}

/** Share (the page's etviafidei.com address) and Favorite (kept on this phone for now). */
export function ItemActions({
  item,
  url,
  path,
}: {
  item: { id: string; type: ItemType; slug: string; title: string; subtitle?: string };
  url?: string;
  path: string;
}) {
  const t = useT();
  const router = useRouter();
  const { colors, minTarget } = useTheme();
  const fav = useIsFavorite(item.type, item.slug);
  const toggle = useFavorites((s) => s.toggle);
  const link = shareUrl(url, path);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.tight }}>
      <Button
        variant="secondary"
        label={t("common.share")}
        hint={t("item.shareHint")}
        testID="share"
        onPress={() => void Share.share({ message: link, url: link, title: item.title })}
      />
      {item.type === "prayer" ? (
        <Button
          variant="secondary"
          label={t("reminders.setForPrayer")}
          hint={t("reminders.setForPrayerHint")}
          testID="set-reminder"
          onPress={() =>
            router.push(
              `/reminders/edit?type=prayer&slug=${encodeURIComponent(item.slug)}&title=${encodeURIComponent(item.title.slice(0, 200))}`,
            )
          }
        />
      ) : null}
      <Focusable
        testID="favorite"
        accessibilityRole="togglebutton"
        accessibilityLabel={t("site:save.favorite")}
        accessibilityState={{ checked: fav }}
        accessibilityHint={t("item.favoriteHint")}
        onPress={() => {
          const on = toggle({
            id: item.id,
            type: item.type,
            slug: item.slug,
            title: item.title,
            subtitle: item.subtitle,
          });
          announce(
            on
              ? t("item.favorited", { title: item.title })
              : t("item.unfavorited", { title: item.title }),
          );
        }}
        style={({ pressed }) => ({
          minHeight: minTarget,
          paddingHorizontal: space.gutter + 4,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: fav ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
          backgroundColor: fav ? colors.accent : pressed ? colors.surfacePressed : "transparent",
          alignItems: "center",
          justifyContent: "center",
        })}
      >
        <Text variant="button" weight="medium" uppercase tone={fav ? "onAccent" : "ink"}>
          {fav ? t("site:save.favorited") : t("site:save.favorite")}
        </Text>
      </Focusable>
    </View>
  );
}
