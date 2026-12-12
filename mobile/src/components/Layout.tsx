import { Children, isValidElement, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { useAnnounced } from "@/a11y";
import { useTheme } from "@/theme";
import { siteRadius, space, type } from "@/theme/tokens";
import { FieldLabel } from "./Eyebrow";
import { roughWidth } from "./holds";
import { Text } from "./Text";

/**
 * A group of choices under its drawn name (Speed over 1×, 1.25×, 1.5×), kept close together so
 * the name plainly belongs to it, for the ear too (FieldLabel).
 */
export function Labelled({
  label,
  children,
  testID,
}: {
  label: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View style={{ gap: space.hair + 2 }} testID={testID}>
      <FieldLabel hidden="group">{label}</FieldLabel>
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
}: {
  text: string;
  live?: boolean;
  detail?: string;
  action?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  useAnnounced(live ? text : null);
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

/** About as wide as a form gets on a tablet, in points. */
const WIDEST_FORM = 600;

/**
 * Text actions under a form ("Forgot password?" and "Create account"), as the website sets
 * them: two at the two ends of one line, one centred; with large text, or where their words
 * are too long for one line ("Not now (logs out of the account)" beside "Delete my account
 * instead" ended outside an Android phone), centred one under the other.
 */
export function TextActions({ children, testID }: { children: ReactNode; testID?: string }) {
  const { fontScale, width } = useWindowDimensions();
  const items = Children.toArray(children).filter(Boolean);
  // The line as it is drawn: each action's words between its own insets, and the gap.
  const line = items.reduce<number>((sum, item) => {
    const label = isValidElement(item) ? (item.props as { label?: unknown }).label : undefined;
    const words = typeof label === "string" ? roughWidth(label) * type.action.size * fontScale : 0;
    return sum + words + 2 * space.tight;
  }, space.tight);
  // The narrowest place they stand in: a form's card, its edges and its own insets.
  const room = Math.min(width, WIDEST_FORM) - 4 * space.gutter;
  const stacked = fontScale > 1.3 || items.length !== 2 || line > room;
  return (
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
              // The text actions' own 8 pt inset lines their words up with the fields.
              marginHorizontal: -space.tight,
            }
      }
    >
      {items}
    </View>
  );
}
