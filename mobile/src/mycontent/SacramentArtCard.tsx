import { Alert, Image, View, type AccessibilityActionEvent } from "react-native";

import { useReduceMotion, useScreenReaderOn } from "@/a11y";
import { Focusable, pressedLook, Text, useCardFrame } from "@/components";
import { useT } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { SACRAMENT_CARDS, type SacramentKey } from "@/screens/sections";
import { useFavorites, type Favorite } from "@/store/favorites";
import { useTheme } from "@/theme";
import { site, space } from "@/theme/tokens";
import { cardKey } from "./cards";
import { CardFoot, DangerLink } from "./EntryCard";
import { useRemovableCard } from "./removal";
import { SACRAMENT_ART, SACRAMENT_ART_ASPECT } from "./sacramentArt";

/**
 * A sacrament the member saved, in Saved › Sacraments (1.3, K1): a large card, its painting (a
 * detail of Rogier van der Weyden's Seven Sacraments, 4:5, the card's full width) and under it
 * the sacrament's name as the website names it ("Holy Communion", "Confession"). The painting and
 * the name are one link stop that opens the sacrament's page, spoken "Baptism: a detail of The
 * Seven Sacraments by Rogier van der Weyden"; Remove is its action (and the red link at the foot,
 * asked first as the website asks).
 */
export function SacramentArtCard({ sacrament, f }: { sacrament: SacramentKey; f: Favorite }) {
  const t = useT();
  const nav = useNav();
  const frame = useCardFrame();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const screenReader = useScreenReaderOn();
  const removeFavorite = useFavorites((s) => s.remove);
  const { ref: cardRef, removed } = useRemovableCard(cardKey(f));
  const name = t(SACRAMENT_CARDS[sacrament].title);
  const path = pathForItem(f);
  const open = () => {
    if (path) nav.push(path);
  };
  const remove = () => {
    removeFavorite(f.type, f.slug);
    removed(t("favorites.removed", { title: name }));
  };
  const confirm = () =>
    Alert.alert(t("site:profile.saved.removeTitle"), t("site:profile.saved.removeBody", { name }), [
      { text: t("site:common.cancel"), style: "cancel" },
      { text: t("site:profile.saved.remove"), style: "destructive", onPress: remove },
    ]);
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "remove") confirm();
    else if (e.nativeEvent.actionName === "activate") open();
  };
  // The foot repeats the card's action: left out of a screen reader's reading (EntryCard's rule).
  const duplicate = screenReader
    ? ({
        importantForAccessibility: "no-hide-descendants",
        accessibilityElementsHidden: true,
      } as const)
    : null;
  return (
    <View testID={`sacrament-art-${f.slug}`} style={[frame, { overflow: "hidden" }]}>
      <Focusable
        ref={cardRef}
        testID={`sacrament-art-${f.slug}-open`}
        accessibilityRole="link"
        accessibilityLabel={t("saved.sacramentArt", { name })}
        accessibilityHint={path ? t("saved.sacramentHint") : undefined}
        accessibilityActions={[{ name: "remove", label: t("site:profile.saved.remove") }]}
        onAccessibilityAction={onAction}
        onPress={open}
        style={({ pressed }) => [pressedLook(pressed, reduceMotion)]}
      >
        {/* The frame holds the painting's shape (the card's width, 4:5) and the picture fills
            it. On the Image itself the shape lost: React Native puts the file's own size
            (1200 × 1500) under an Image's style, and that height beat the aspect ratio, so the
            painting stood 1500 points tall. */}
        <View
          testID={`sacrament-art-${f.slug}-frame`}
          style={{
            width: "100%",
            aspectRatio: SACRAMENT_ART_ASPECT,
            backgroundColor: colors.surfacePressed,
          }}
        >
          <Image
            source={SACRAMENT_ART[sacrament]}
            resizeMode="cover"
            accessible={false}
            accessibilityIgnoresInvertColors
            testID={`sacrament-art-${f.slug}-painting`}
            style={{ width: "100%", height: "100%" }}
          />
        </View>
        <View
          style={{
            paddingHorizontal: site.cardPadX,
            paddingTop: space.card,
            borderTopWidth: 1,
            borderTopColor: colors.rule,
          }}
        >
          <Text variant="cardTitle">{name}</Text>
        </View>
      </Focusable>
      <View
        {...duplicate}
        style={{
          paddingHorizontal: site.cardPadX,
          paddingTop: space.close,
          paddingBottom: space.card,
        }}
      >
        <CardFoot
          end={
            <DangerLink
              label={t("favorites.removeShort")}
              spokenLabel={t("favorites.removeNamed", { title: name })}
              testID={`favorite-remove-${f.type}-${f.slug}`}
              onPress={confirm}
            />
          }
        />
      </View>
    </View>
  );
}
