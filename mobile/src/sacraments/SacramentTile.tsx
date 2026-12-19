import { useRef, type RefObject } from "react";
import { View } from "react-native";

import { useReduceMotion, type ViewRef } from "@/a11y";
import { Focusable, pressedLook, Text } from "@/components";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import {
  CAPTION_START,
  captionLines,
  captionSize,
  type CaptionFit,
  type CaptionLines,
} from "./captionFit";
import { MEDALLION } from "./icons";
import { iconOf, receivedName, type Received } from "./received";
import { SacramentMedallion } from "./SacramentMedallion";

export { CAPTION_WIDTH } from "./captionFit";

/**
 * One received sacrament in Saved › Sacraments (1.5): its medallion (96 pt) and its name under
 * it, in small type, centred. One stop for the screen reader, a button named as drawn ("First
 * Confession"), whose hint says that it shows what the Church teaches about it. `onPress` is
 * handed the tile, where the screen reader returns once the card closes.
 *
 * r4 sac (iPhone F2 / Pixel F9): the tile is as wide, and its name as large, as every other on the
 * page (`fit`, captionFit.ts); its name's lines go to `onLines`. (Each caption kept its words
 * whole by itself, Text's own fit, so at the larger text sizes one was smaller than the next.)
 */
export function SacramentTile({
  received,
  onPress,
  fit = CAPTION_START,
  said = "",
  onLines,
}: {
  received: Received;
  onPress: (tile: RefObject<ViewRef | null>) => void;
  fit?: CaptionFit;
  /** What `fit` is for (the text size and the names): the name is laid out afresh when it changes. */
  said?: string;
  onLines?: (lines: CaptionLines) => void;
}) {
  const t = useT();
  const { minTarget } = useTheme();
  const reduceMotion = useReduceMotion();
  const own = useRef<ViewRef>(null);
  const icon = iconOf(received);
  const name = receivedName(received, t);
  return (
    <View role="listitem" style={{ width: fit.width }}>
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
          // Laid out afresh at each fit, and for each text size and names: its lines are always
          // this fit's (a text the engine has laid out already says nothing more).
          key={`${said}@${fit.width}@${fit.factor}`}
          variant="meta"
          style={[{ textAlign: "center" }, fit.factor < 1 ? captionSize(fit.factor) : null]}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
          onTextLayout={(e) => onLines?.(captionLines(name, fit, e.nativeEvent.lines))}
          testID={`sacrament-caption-${icon}`}
        >
          {name}
        </Text>
      </Focusable>
    </View>
  );
}
