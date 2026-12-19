import type { Ref } from "react";
import { useWindowDimensions, View } from "react-native";

import { mainLanguage, spoken, useA11yFlag, useVoiceFor, type ViewRef } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import { useTheme } from "@/theme";
import { size, space } from "@/theme/tokens";
import { Focusable, pressedLook } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

/**
 * A row between hairlines (the website's link rows): serif title, sans detail, a value at the
 * right, a chevron when it opens a page, a tick when it is the chosen one. One stop.
 */
export function ListRow({
  ref,
  title,
  detail,
  value,
  onPress,
  role = "link",
  hint,
  selected,
  lang,
  divider = true,
  testID,
}: {
  /** A row that can be pressed, for the screen reader to be put on. */
  ref?: Ref<ViewRef>;
  title: string;
  /** The hairline under the row; off when what follows still belongs to it. */
  divider?: boolean;
  detail?: string;
  value?: string;
  onPress?: () => void;
  role?: "link" | "button" | "radio";
  hint?: string;
  selected?: boolean;
  lang?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const highContrast = useA11yFlag("highContrast");
  // With large text a value moves under the title instead of squeezing it off the row.
  const stacked = useWindowDimensions().fontScale > 1.3;
  const label = spoken([title, detail, value].filter(Boolean).join(", "));
  const language = useVoiceFor()(
    mainLanguage([{ text: title, lang }, { text: detail }, { text: value }]),
  );
  const content = (
    <>
      <View style={{ flex: 1, paddingVertical: space.close, gap: 2 }}>
        <Text variant="rowTitle" lang={lang}>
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
            textAlign: "right",
            fontVariant: ["lining-nums", "tabular-nums"],
          }}
        >
          {value}
        </Text>
      ) : null}

      {role === "radio" && selected ? (
        <View style={{ marginLeft: space.close }} aria-hidden>
          <Icon name="check" size={22} color={colors.link} />
        </View>
      ) : null}
      {onPress && role === "link" ? (
        <Icon name="chevronRight" size={20} color={colors.inkFaint} />
      ) : null}
    </>
  );
  const rowStyle = {
    minHeight: size.linkRow,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: space.tight,
    paddingHorizontal: space.gutter,
    borderBottomWidth: divider ? 1 : 0,
    // More contrast (iOS Increase Contrast, Android High contrast text): the stronger rule.
    borderBottomColor: highContrast ? colors.ruleStrong : colors.rule,
  };
  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={label}
        accessibilityLanguage={language}
        style={rowStyle}
        testID={testID}
      >
        {content}
      </View>
    );
  }
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityLanguage={language}
      accessibilityHint={hint}
      // One state for one of several (r4 sac, Pixel F5): checked. With selected besides,
      // TalkBack said both ("selected. checked."); iOS makes it selected (stateInWords).
      aria-checked={role === "radio" ? Boolean(selected) : undefined}
      onPress={() => {
        // A choice gives the selection tick (DESIGN-1.1 §9.6); opening a page gives none.
        if (role === "radio" && !selected) haptics.selection();
        onPress();
      }}
      // A row only dims when pressed (a scale would pull a full-width row off its hairlines).
      style={({ pressed }) => [
        rowStyle,
        pressed && { backgroundColor: colors.surfacePressed },
        pressedLook(pressed, true),
      ]}
    >
      {content}
    </Focusable>
  );
}
