import { Children, Fragment, type ReactNode, type Ref } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import { spoken, type ViewRef } from "@/a11y";
import { Focusable, Text } from "@/components";
import { useTheme, valueUnderTitle } from "@/theme";
import { space } from "@/theme/tokens";
import { webPanel } from "./look";

/**
 * One of the website's profile and settings panels (src/app/profile/page.tsx and
 * profile/settings/page.tsx, .vf-panel): its serif subhead (.vf-subhead), an optional sentence
 * in the panel's serif (.vf-panel-text), its rows with a hairline between them (.vf-rows),
 * small print inside the panel (.vf-fineprint), and an optional note under it. The panel
 * itself is the website's quiet card: the card ground, a hairline rule, the 3 pt corner.
 * The caller places it (the profile's column adds the side margins).
 */
export function Group({
  title,
  body,
  fineprint,
  note,
  stretch = false,
  children,
  testID,
}: {
  title: string;
  /** The panel's sentence under its heading (.vf-panel-text). */
  body?: string;
  /** Small print inside the panel, after its rows (a hint, as the website's under a field). */
  fineprint?: string;
  /** Small print under the panel. */
  note?: string;
  /** Side by side with others (the profile's dashboard): as tall as the tallest, as the grid's. */
  stretch?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View testID={testID} style={{ gap: space.tight, flex: stretch ? 1 : undefined }}>
      <View style={[webPanel(colors), stretch && { flex: 1 }]}>
        <Text variant="subsection" accessibilityRole="header">
          {title}
        </Text>
        {body ? (
          <Text variant="factValue" tone="soft" style={{ marginTop: space.tight }}>
            {body}
          </Text>
        ) : null}
        <View style={{ marginTop: space.hair }}>
          {items.map((item, i) => (
            <Fragment key={i}>
              {i > 0 ? (
                <View aria-hidden style={{ height: 1, backgroundColor: colors.rule }} />
              ) : null}
              {item}
            </Fragment>
          ))}
        </View>
        {fineprint ? (
          <Text variant="meta" tone="faint" style={{ marginTop: space.tight }}>
            {fineprint}
          </Text>
        ) : null}
      </View>
      {note ? (
        <Text variant="meta" tone="faint">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** Content inside a panel that is not a row (a segmented choice under its name). */
export function GroupItem({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ paddingVertical: space.close, gap: space.close }}>
      {children}
    </View>
  );
}

/**
 * One row of a panel, as the website's (.vf-dash-link): the name in the serif, a count or a
 * value at the right in the small sans (under the name with large text, or when it is long).
 * One stop for the screen reader: "Downloads for offline, 12, link".
 */
export function GroupRow({
  title,
  value,
  detail,
  onPress,
  role = "link",
  hint,
  destructive = false,
  busy = false,
  focusRef,
  testID,
}: {
  title: string;
  value?: string;
  detail?: string;
  onPress?: () => void;
  role?: "link" | "button";
  hint?: string;
  /** What deletes (Erase prayer streak): red words, as the website's .vf-link-danger. */
  destructive?: boolean;
  /**
   * What the press started is under way: a spinner at the right, the row dimmed, spoken as
   * busy, and pressed again it does nothing.
   */
  busy?: boolean;
  /** Where the cursor returns to when the sheet this row opens is closed. */
  focusRef?: Ref<ViewRef>;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  // The value under the name with large text or when it is long: the name is never starved
  // into letter fragments ("Język modli / twy") by a value that keeps its own width.
  const stacked = valueUnderTitle(useWindowDimensions().fontScale, value);
  const label = spoken([title, detail, value].filter(Boolean).join(", "));
  const content = (
    <>
      <View style={{ flex: 1, minWidth: "40%", gap: 2, paddingVertical: space.close - 2 }}>
        <Text variant="rowTitle" tone={destructive ? "error" : "ink"}>
          {title}
        </Text>
        {detail ? (
          <Text variant="meta" tone="faint">
            {detail}
          </Text>
        ) : null}
        {value && stacked ? (
          <Text variant="meta" tone="faint">
            {value}
          </Text>
        ) : null}
      </View>
      {value && !stacked ? (
        <Text
          variant="meta"
          tone="faint"
          style={{
            marginLeft: space.close,
            flexShrink: 1,
            maxWidth: "55%",
            textAlign: "right",
            fontVariant: ["lining-nums", "tabular-nums"],
          }}
        >
          {value}
        </Text>
      ) : null}
      {busy ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ActivityIndicator color={colors.link} testID={testID ? `${testID}-busy` : undefined} />
        </View>
      ) : null}
    </>
  );
  // The pressed ground reaches a little past the words, as the website's rows hold their place.
  const rowStyle = {
    minHeight: minTarget,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: space.tight,
    marginHorizontal: -space.tight,
    paddingHorizontal: space.tight,
    borderRadius: 2,
  };
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={rowStyle} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Focusable
      ref={focusRef}
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={busy ? { busy: true, disabled: true } : undefined}
      disabled={busy ? true : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        rowStyle,
        pressed && { backgroundColor: colors.surfacePressed },
        busy && { opacity: 0.55 },
      ]}
    >
      {content}
    </Focusable>
  );
}
