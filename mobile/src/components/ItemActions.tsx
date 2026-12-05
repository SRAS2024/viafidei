import { Share } from "react-native";

import { announce } from "@/a11y";
import { promptAgreement } from "@/account/agreementPrompt";
import type { ItemType } from "@/api/types";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { downloadItem, useDownloads } from "@/offline/downloads";
import { useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { useFavorites, useIsFavorite } from "@/store/favorites";
import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Button, ButtonRow, useInButtonRow } from "./Button";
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
  const router = useNav();
  const key = `${item.type}:${item.slug}`;
  const downloaded = useDownloads((s) => s.items.some((d) => `${d.type}:${d.slug}` === key));
  const working = useDownloads((s) => s.busy.includes(key));
  const fav = useIsFavorite(item.type, item.slug);
  const toggle = useFavorites((s) => s.toggle);
  const link = shareUrl(url, path);
  // Equal widths, two to a row (an odd last one takes the row), stacked with large text.
  return (
    <ButtonRow testID="item-actions">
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
      {item.type !== "parish" ? (
        <Button
          variant="secondary"
          label={downloaded ? t("downloads.saved") : t("downloads.download")}
          hint={downloaded ? t("downloads.savedHint") : t("downloads.downloadHint")}
          busy={working}
          testID="download"
          onPress={() => {
            if (downloaded) {
              router.push("/downloads");
              return;
            }
            void downloadItem({ type: item.type, slug: item.slug, title: item.title }).then(
              () => {
                haptics.success();
                announce(t("downloads.done", { title: item.title }));
              },
              () => {
                haptics.error();
                announce(t("downloads.failed", { title: item.title }));
              },
            );
          }}
        />
      ) : null}
      <FavoriteToggle
        fav={fav}
        label={t("site:save.favorite")}
        drawn={fav ? t("site:save.favorited") : t("site:save.favorite")}
        hint={t("item.favoriteHint")}
        onPress={() => {
          const on = toggle({
            id: item.id,
            type: item.type,
            slug: item.slug,
            title: item.title,
            subtitle: item.subtitle,
          });
          // Saved: the success feeling (DESIGN-1.1 §9.6); removed: none.
          if (on) haptics.success();
          announce(
            on
              ? t("item.favorited", { title: item.title })
              : t("item.unfavorited", { title: item.title }),
          );
          // Kept on this phone at once; the account takes it once the Agreement is
          // accepted, which is shown now (as the website's save button does).
          const account = useAccount.getState();
          if (on && account.user && account.agreementRequired) promptAgreement("favorite");
        }}
      />
    </ButtonRow>
  );
}

/**
 * Favorite: a toggle button drawn as the website's save button (outlined; the blue fill of
 * "selected" once favorited). Spoken "Favorite, toggle button, checked".
 */
function FavoriteToggle({
  fav,
  label,
  drawn,
  hint,
  onPress,
}: {
  fav: boolean;
  label: string;
  drawn: string;
  hint: string;
  onPress: () => void;
}) {
  const { colors, minTarget } = useTheme();
  const inRow = useInButtonRow();
  return (
    <Focusable
      testID="favorite"
      accessibilityRole="togglebutton"
      accessibilityLabel={label}
      accessibilityState={{ checked: fav }}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTarget,
        alignSelf: inRow ? "stretch" : undefined,
        flexGrow: inRow ? 1 : undefined,
        paddingHorizontal: space.gutter + 4,
        paddingVertical: space.tight,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: fav ? (colors.accentEdge ?? colors.accent) : colors.ruleControl,
        backgroundColor: fav ? colors.accent : pressed ? colors.surfacePressed : "transparent",
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Text
        variant="button"
        weight="medium"
        uppercase
        tone={fav ? "onAccent" : "ink"}
        style={{ textAlign: "center" }}
      >
        {drawn}
      </Text>
    </Focusable>
  );
}
