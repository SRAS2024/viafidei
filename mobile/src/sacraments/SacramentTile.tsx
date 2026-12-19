import { useRef, type RefObject } from "react";
import { View } from "react-native";

import { useReduceMotion, type ViewRef } from "@/a11y";
import { Focusable, pressedLook, Text } from "@/components";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { MEDALLION } from "./icons";
import { iconOf, receivedName, type Received } from "./received";
import { SacramentMedallion } from "./SacramentMedallion";

/**
 * The caption may take the medallion's width and a little more on each side: enough for the
 * longest word of a name with what clings to it, at the usual text size, Bold Text too
 * ("Weihesakrament:", 125 pt in Inter Medium), so no line begins with a name's colon or the end
 * of a word. A larger text size draws a word too wide for it a little smaller (Text), and so a
 * word whose colon would begin the next line ("Orders" / ": Priest" at the largest sizes).
 */
export const CAPTION_WIDTH = MEDALLION.large + 32;

/**
 * One received sacrament in Saved › Sacraments (1.5): its medallion (96 pt) and its name under
 * it, in small type, centred. One stop for the screen reader, a button named as drawn ("First
 * Confession"), whose hint says that it shows what the Church teaches about it. `onPress` is
 * handed the tile, where the screen reader returns once the card closes.
 */
export function SacramentTile({
  received,
  onPress,
}: {
  received: Received;
  onPress: (tile: RefObject<ViewRef | null>) => void;
}) {
  const t = useT();
  const { minTarget } = useTheme();
  const reduceMotion = useReduceMotion();
  const own = useRef<ViewRef>(null);
  const icon = iconOf(received);
  const name = receivedName(received, t);
  return (
    <View role="listitem" style={{ width: CAPTION_WIDTH }}>
      <Focusable
        ref={own}
        testID={`sacrament-tile-${icon}`}
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityHint={t("saved.sacramentTileHint")}
        onPress={() => onPress(own)}
        style={({ pressed }) => [
          {
            minHeight: minTarget,
            alignItems: "center",
            gap: space.tight,
            paddingVertical: space.hair,
            borderRadius: siteRadius.large,
          },
          pressedLook(pressed, reduceMotion),
        ]}
      >
        <SacramentMedallion icon={icon} size={MEDALLION.large} />
        <Text
          variant="meta"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {name}
        </Text>
      </Focusable>
    </View>
  );
}
