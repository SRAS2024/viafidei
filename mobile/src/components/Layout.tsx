import { Children, useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { useAnnounced } from "@/a11y";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { FieldLabel } from "./Eyebrow";
import { Text } from "./Text";

/**
 * A group of choices under its drawn name (Speed over 1×, 1.25×, 1.5×), kept close together so
 * the name plainly belongs to it, for the ear too (FieldLabel).
 */
export function Labelled({
  label,
  children,
  testID,
  readOnBoth = false,
}: {
  label: string;
  children: ReactNode;
  testID?: string;
  /**
   * The drawn name is read on Android too, not only on iPhone and iPad (1.5 round 4): for a chip
   * group, which is not named on its own then (ChipGroup's `labelShown`), since TalkBack does
   * not say a radio group's name.
   */
  readOnBoth?: boolean;
}) {
  return (
    <View style={{ gap: space.hair + 2 }} testID={testID}>
      <FieldLabel hidden={readOnBoth ? false : "group"}>{label}</FieldLabel>
      {children}
    </View>
  );
}

/**
 * A form on its panel, as the website's account forms sit on a card (its fill and hairline
 * edge; the app's 12 pt corners), inside the page's gutters. Fields and buttons inside line up on its
 * 20 pt padding.
 */
export function FormPanel({
  children,
  inset = true,
  testID,
}: {
  children: ReactNode;
  /** Off when it already sits inside the page's gutters. */
  inset?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={{
        marginHorizontal: inset ? space.gutter : 0,
        padding: space.card,
        gap: space.gutter,
        backgroundColor: colors.surfaceCard,
        borderWidth: 1,
        borderColor: colors.rule,
        borderRadius: siteRadius.control,
      }}
    >
      {children}
    </View>
  );
}

/**
 * When a list or a page has nothing to show yet: the website's short rule over a centred
 * sentence, then an optional action, so an empty screen still looks composed. The sentence
 * is ordinary text for the screen reader; `live` says it once as it comes (useAnnounced), where
 * it is the answer to what the page was opened for.
 */
export function EmptyState({
  text,
  live = false,
  detail,
  action,
  testID,
  holdForPrayer = false,
}: {
  text: string;
  live?: boolean;
  detail?: string;
  action?: ReactNode;
  testID?: string;
  /** Round 8: it comes by itself; not said while a prayer is said aloud (useAnnounced). */
  holdForPrayer?: boolean;
}) {
  const { colors } = useTheme();
  useAnnounced(live ? text : null, false, { holdForPrayer });
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: space.wide,
        paddingTop: space.related,
        paddingBottom: space.wide,
        alignItems: "center",
        gap: space.close,
      }}
    >
      <View
        aria-hidden
        style={{ width: 56, height: 1, backgroundColor: colors.ink, opacity: 0.4 }}
      />
      <Text
        variant="note"
        tone="soft"
        style={{ textAlign: "center" }}
        textBreakStrategy="balanced"
        lineBreakStrategyIOS="push-out"
      >
        {text}
      </Text>
      {detail ? (
        <Text variant="meta" tone="faint" style={{ textAlign: "center" }}>
          {detail}
        </Text>
      ) : null}
      {action ? (
        <View style={{ alignSelf: "stretch", paddingTop: space.tight }}>{action}</View>
      ) : null}
    </View>
  );
}

/**
 * Text actions under a form ("Forgot password?" and "Create account"), as the website sets
 * them: two at the two ends of one line, one centred; with large text, or where the two do not
 * fit side by side in this language on this window (the page of new Terms on a phone), centred
 * one under the other.
 */
export function TextActions({ children, testID }: { children: ReactNode; testID?: string }) {
  const { fontScale } = useWindowDimensions();
  const items = Children.toArray(children).filter(Boolean);
  // Each one's own width, as drawn: the same beside the other and under it.
  const [line, setLine] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const needed = widths.reduce((sum, w) => sum + w, space.tight);
  const tooWide = line > 0 && widths.length === 2 && needed > line;
  const stacked = fontScale > 1.3 || items.length !== 2 || tooWide;
  return (
    // The text actions' own 8 pt inset lines their words up with the fields.
    <View
      style={{ marginHorizontal: -space.tight }}
      onLayout={(e) => setLine(e.nativeEvent.layout.width)}
    >
      <View
        testID={testID}
        style={
          stacked
            ? { alignItems: "center", gap: space.hair }
            : {
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: space.tight,
              }
        }
      >
        {items.map((item, i) => (
          <View
            key={i}
            onLayout={({ nativeEvent }) => {
              const { width } = nativeEvent.layout;
              setWidths((all) => {
                if (all[i] === width) return all;
                const next = [...all];
                next[i] = width;
                return next;
              });
            }}
          >
            {item}
          </View>
        ))}
      </View>
    </View>
  );
}
