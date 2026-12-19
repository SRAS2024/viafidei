import { useState, type Ref } from "react";
import { useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import { stackLabels, useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";
import { laidOutBroken, useWholeWords, WholeWords } from "./wholeWords";

/**
 * One choice among a few (Light / Dark / Same as phone): a radio group on Android; on iPhone and
 * iPad, which have no such thing, each is a button and the chosen one is selected ("Dark,
 * selected"; Focusable). The segments share the width equally; with large text, or a label too long to
 * sit whole in its share ("Jak w urządzeniu"), they stack. 1.4: also where the window is too
 * narrow for a word at the reader's text size ("Personnelles" in a third of a small phone), as
 * the text engine's own lines tell (wholeWords.tsx). A wider window or a smaller size puts them
 * side by side again.
 */
export function SegmentedControl<K extends string>({
  label,
  options,
  value,
  onChange,
  selectedRef,
  testID,
}: {
  label: string;
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  /** The chosen segment, for the screen reader to be put on (what it stood on has gone). */
  selectedRef?: Ref<ViewRef>;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const labels = options.map((o) => o.label);
  const measured = `${fontScale}|${width}|${labels.join("|")}`;
  const [brokenAt, setBrokenAt] = useState<string | null>(null);
  // With large text or long words the choices stack (full width each): no word is broken.
  const stacked = stackLabels(fontScale, labels) || brokenAt === measured;
  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: stacked ? "column" : "row",
        borderWidth: 1,
        borderColor: colors.ruleControl,
        borderRadius: siteRadius.control,
        overflow: "hidden",
      }}
    >
      {options.map((o, i) => {
        const selected = o.key === value;
        return (
          <Focusable
            key={o.key}
            ref={selected ? selectedRef : undefined}
            testID={testID ? `${testID}-${o.key}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            // One state (r4 sac): checked; iOS makes it selected (stateInWords).
            aria-checked={selected}
            onPress={() => {
              if (!selected) haptics.selection();
              onChange(o.key);
            }}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: stacked ? "auto" : 0,
              minHeight: minTarget,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: space.tight,
              paddingVertical: space.tight,
              borderLeftWidth: !stacked && i > 0 ? 1 : 0,
              borderTopWidth: stacked && i > 0 ? 1 : 0,
              borderColor: colors.ruleControl,
              // Dark theme: the website's light edge around a blue fill (#4A6FC4 alone is 2.8:1).
              ...(selected && colors.accentEdge
                ? { borderWidth: 2, borderColor: colors.accentEdge }
                : null),
              backgroundColor: selected
                ? colors.accent
                : pressed
                  ? colors.surfacePressed
                  : "transparent",
            })}
          >
            <SegmentLabel
              label={o.label}
              selected={selected}
              stacked={stacked}
              onBroken={() => setBrokenAt(measured)}
            />
          </Focusable>
        );
      })}
    </View>
  );
}

/**
 * A segment's words. A choice, not an action: sentence case, as the website's chips. Beside the
 * others, a word that breaks stacks them all; stacked, one wider than the whole control is set
 * just small enough to stay whole.
 */
function SegmentLabel({
  label,
  selected,
  stacked,
  onBroken,
}: {
  label: string;
  selected: boolean;
  stacked: boolean;
  onBroken: () => void;
}) {
  const fit = useWholeWords(label);
  const look = {
    variant: "chip",
    weight: "medium",
    tone: selected ? "onAccent" : "ink",
    style: { textAlign: "center" },
  } as const;
  if (stacked && fit.whole) return <WholeWords text={label} {...look} />;
  return (
    <Text
      {...look}
      android_hyphenationFrequency="normal"
      onTextLayout={
        stacked
          ? fit.onTextLayout
          : (e) => {
              if (laidOutBroken(label, e.nativeEvent.lines)) onBroken();
            }
      }
    >
      {label}
    </Text>
  );
}
