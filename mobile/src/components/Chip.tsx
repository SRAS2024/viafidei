import { View } from "react-native";

import { haptics } from "@/feedback/haptics";
import { useLocale } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

export type ChipOption<K extends string> = { key: K; label: string; count?: number };

/**
 * The website's filter chips (.vf-chip): one choice at a time ("Marian, 103, selected"): a radio
 * group on Android; on iPhone and iPad each is a button that is selected or not (Focusable).
 * 1.2, as the website again: Inter 500 14 in sentence case,
 * the control edge, the website's 3 pt corners; the chosen one filled with the action blue,
 * its words white (a fill, not a hue alone, so it reads in grey too).
 *
 * 1.5 round 4: the group's name ("Filter saved content by type") is heard once, as the screen
 * reader comes to the chips, on both platforms. React Native gives iOS no group for a radio
 * group, and TalkBack does not say a radio group's own name either (TalkBack 15, heard on the
 * Pixel), so the name is a stop of its own just before the first chip, drawn nowhere
 * (GroupName). The group itself carries no name, so it is never said twice.
 */
export function ChipGroup<K extends string>({
  label,
  options,
  value,
  onChange,
  align = "start",
  labelShown = false,
}: {
  /** The group's name, heard once before its first chip (unless `labelShown`). */
  label: string;
  options: ChipOption<K>[];
  value: K | null;
  onChange: (key: K) => void;
  /** "center" under a list's centred title (the website's list controls). */
  align?: "start" | "center";
  /**
   * The same name is drawn just before the group and read there on both platforms (a field's
   * label read on both, the section's heading): nothing more is said for it.
   */
  labelShown?: boolean;
}) {
  const { colors, minTarget } = useTheme();
  const locale = useLocale();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: space.tight,
        justifyContent: align === "center" ? "center" : "flex-start",
      }}
    >
      {labelShown ? null : <GroupName label={label} />}
      {options.map((o) => {
        const selected = o.key === value;
        // Counts in the reader's own figures ("1,279"), as the hub shows them.
        const n = o.count != null ? formatNumber(o.count, locale) : null;
        const text = n != null ? `${o.label} ${n}` : o.label;
        return (
          <Focusable
            key={o.key}
            accessibilityRole="radio"
            accessibilityLabel={n != null ? `${o.label}${comma(locale)}${n}` : o.label}
            aria-checked={selected}
            onPress={() => {
              if (!selected) haptics.selection();
              onChange(o.key);
            }}
            style={({ pressed }) => ({
              minHeight: minTarget,
              minWidth: minTarget,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: siteRadius.control,
              borderWidth: 1,
              borderColor: selected
                ? (colors.accentEdge ?? (pressed ? colors.accentPressed : colors.accent))
                : pressed
                  ? colors.ink
                  : colors.ruleControl,
              backgroundColor: selected
                ? pressed
                  ? colors.accentPressed
                  : colors.accent
                : pressed
                  ? colors.surfacePressed
                  : "transparent",
            })}
          >
            <Text
              variant="chip"
              weight="medium"
              tone={selected ? "onAccent" : "soft"}
              style={{ textAlign: "center", flexShrink: 1 }}
            >
              {text}
            </Text>
          </Focusable>
        );
      })}
    </View>
  );
}

/**
 * A chip group's name for the screen reader alone (1.5 round 4): a stop before the first chip that
 * draws nothing and takes no touch, out of the chips' flow, along the group's top edge. Both
 * screen readers go by place: VoiceOver from top to bottom and left to right, and Android puts a
 * group's views in that order for TalkBack too, the taller first where two begin at the same
 * point (the first chip would then come before the name). So the name begins a point above the
 * chips, and comes first whichever line or side they start on; the point below keeps it on the
 * screen (a view wholly outside its group can count as not shown).
 */
function GroupName({ label }: { label: string }) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      pointerEvents="none"
      style={{ position: "absolute", top: -1, left: 0, right: 0, height: 2 }}
    />
  );
}
