import type { ReactNode, RefObject } from "react";
import { useWindowDimensions, View, type AccessibilityActionEvent } from "react-native";

import { spoken, useReduceMotion, useScreenReaderOn, useVoiceFor, type ViewRef } from "@/a11y";
import { Focusable, Icon, pressedLook, Text, useCardFrame } from "@/components";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * 1.5 round 7 (Android final N2): how far a card's one stop (its `focusRef`) stands inside the
 * card's top edge: the card's padding and its 1 pt rule (useCardFrame). A page that lands the
 * screen reader on a card (Screen `landOn`) brings the card's own edge into view by it.
 */
export const CARD_STOP_INSET = space.card + 1;

/** One thing the screen reader can do to a card from the card itself (swipe up or down). */
export type CardAction = { name: string; label: string; onPress: () => void };

/**
 * My Content's card (1.2): the website's collection card (ContentCard, .vf-entry) — the name
 * first in the serif, then short lines in Inter (a type, a schedule), today's state, and the
 * card's foot of boxes (.vf-entry-foot: outlined buttons, Remove in red at the far end).
 *
 * For the screen reader the card is ONE stop: its name, then what its lines say, as a link that
 * opens it, with the foot's buttons as actions (swipe up or down: Mark as prayed, Turn reminder
 * off, Edit reminder, Remove). While a screen reader runs, the drawn foot and the switch are left
 * out of its reading (they are the same actions, and would be four more stops per card);
 * without one they are ordinary controls (Voice Control, a keyboard, Switch Control).
 */
export function EntryCard({
  title,
  titleLang,
  spokenLabel,
  lines,
  status,
  onOpen,
  openHint,
  spokenValue,
  actions,
  trailing,
  foot,
  focusRef,
  testID,
}: {
  title: string;
  titleLang?: string;
  /** The spoken name when it must say more than the title (a withdrawn favorite says why). */
  spokenLabel?: string;
  /** Short lines under the name (Inter, faint), as the website's .vf-entry-meta. */
  lines?: (string | null | undefined)[];
  /** Today's state, drawn under the lines; `done` adds the check in the link colour. */
  status?: { text: string; done?: boolean };
  /** The card opens a page (the name is a link). */
  onOpen?: () => void;
  openHint?: string;
  /** What the screen reader says after the name (default: the lines and the state). */
  spokenValue?: string;
  actions?: CardAction[];
  /** Beside the name, at the top right (a reminder's switch). */
  trailing?: ReactNode;
  /** The card's bottom line: its boxes. */
  foot?: ReactNode;
  /** The card's one stop for the screen reader (where the cursor goes after a removal). */
  focusRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const { colors } = useTheme();
  const frame = useCardFrame();
  const reduceMotion = useReduceMotion();
  const screenReader = useScreenReaderOn();
  const voice = useVoiceFor();
  const { fontScale } = useWindowDimensions();
  const shown = (lines ?? []).filter((l): l is string => Boolean(l && l.trim()));
  const value = spokenValue ?? spoken([status?.text, ...shown].filter(Boolean).join(". "));
  const a11yActions = actions?.map((a) => ({ name: a.name, label: a.label }));
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "activate") {
      onOpen?.();
      return;
    }
    actions?.find((a) => a.name === e.nativeEvent.actionName)?.onPress();
  };
  // Hidden from the screen reader while one runs (the card's actions do the same).
  const duplicate = screenReader
    ? ({
        importantForAccessibility: "no-hide-descendants",
        accessibilityElementsHidden: true,
      } as const)
    : null;
  const words = (
    <>
      <Text variant="cardTitle" lang={titleLang}>
        {title}
      </Text>
      {shown.map((line, i) => (
        <Text
          key={`${i}:${line}`}
          variant="meta"
          tone="faint"
          style={{ marginTop: i === 0 ? space.hair + 2 : 2 }}
        >
          {line}
        </Text>
      ))}
      {status ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.hair + 2,
            marginTop: space.tight,
          }}
        >
          {status.done ? (
            <Icon
              name="checkCircle"
              size={Math.round(18 * Math.min(fontScale, 2))}
              color={colors.link}
            />
          ) : (
            <Icon
              name="clock"
              size={Math.round(18 * Math.min(fontScale, 2))}
              color={colors.inkSoft}
            />
          )}
          <Text
            variant="meta"
            weight="medium"
            tone={status.done ? "link" : "soft"}
            style={{ flexShrink: 1 }}
          >
            {status.text}
          </Text>
        </View>
      ) : null}
    </>
  );
  const common = {
    accessible: true,
    accessibilityLabel: spokenLabel ?? title,
    accessibilityLanguage: voice(titleLang),
    accessibilityValue: value ? { text: value } : undefined,
    accessibilityActions: a11yActions?.length ? a11yActions : undefined,
    onAccessibilityAction: a11yActions?.length ? onAction : undefined,
  };
  // With large text the switch goes under the words, so the name keeps the whole width.
  const stacked = fontScale > 1.3;
  return (
    <View testID={testID} style={{ ...frame, padding: space.card }}>
      <View
        style={{
          flexDirection: stacked ? "column" : "row",
          alignItems: stacked ? "stretch" : "flex-start",
          gap: space.close,
        }}
      >
        {onOpen ? (
          <Focusable
            {...common}
            ref={focusRef}
            accessibilityRole="link"
            accessibilityHint={openHint}
            testID={testID ? `${testID}-open` : undefined}
            onPress={onOpen}
            style={({ pressed }) => [
              { flex: stacked ? undefined : 1 },
              pressedLook(pressed, reduceMotion),
            ]}
          >
            {words}
          </Focusable>
        ) : (
          <View
            {...common}
            ref={focusRef}
            testID={testID ? `${testID}-open` : undefined}
            style={{ flex: stacked ? undefined : 1 }}
          >
            {words}
          </View>
        )}
        {trailing ? (
          <View {...duplicate} style={stacked ? { alignSelf: "flex-start" } : undefined}>
            {trailing}
          </View>
        ) : null}
      </View>
      {foot ? (
        <View {...duplicate} style={{ paddingTop: space.close }}>
          {foot}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The card's foot (.vf-entry-foot): its boxes from the start, the red Remove at the far end;
 * they wrap onto a second line when the words are large.
 */
export function CardFoot({ children, end }: { children?: ReactNode; end?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: space.tight,
      }}
    >
      {children}
      {end ? <View style={{ marginLeft: "auto" }}>{end}</View> : null}
    </View>
  );
}

/**
 * The website's red text action for what removes (.vf-link-danger): small spaced capitals in
 * the error ink, no box; a full-size target all the same.
 */
export function DangerLink({
  label,
  spokenLabel,
  onPress,
  testID,
}: {
  label: string;
  spokenLabel?: string;
  onPress: () => void;
  testID?: string;
}) {
  const { minTarget } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTarget,
        minWidth: minTarget,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: space.hair,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text variant="label" weight="medium" tone="error" uppercase style={{ letterSpacing: 1.2 }}>
        {label}
      </Text>
    </Focusable>
  );
}
