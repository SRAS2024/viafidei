import { Children, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { useAnnounced } from "@/a11y";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { FieldLabel } from "./Eyebrow";
import { Text } from "./Text";

/**
 * A control under its drawn name (Speed over its choices), kept close together so the name
 * plainly belongs to it. The control says the name itself, so the drawn one is not read.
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
      <FieldLabel>{label}</FieldLabel>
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

/**
 * Text actions under a form ("Forgot password?" and "Create account"), as the website sets
 * them: two at the two ends of one line, one centred; with large text, centred one under
 * the other.
 */
export function TextActions({ children, testID }: { children: ReactNode; testID?: string }) {
  const { fontScale } = useWindowDimensions();
  const items = Children.toArray(children).filter(Boolean);
  const stacked = fontScale > 1.3 || items.length !== 2;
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
