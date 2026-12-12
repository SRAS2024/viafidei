import { useRef, useState } from "react";
import { Keyboard, View } from "react-native";

import { announceAfterClosing, focusAfterSheet, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
import { Button } from "./Button";
import { DatePicker } from "./DatePicker";
import { FieldLabel } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { useOnePress } from "./onePress";
import { Text } from "./Text";

/**
 * A date in a form (a journal's, a goal's due date): drawn as the fields are, its name above it
 * and the date in words in it; a press opens the calendar sheet, which closes back onto the
 * field. `value` is null with no date chosen, and `text` then says so. `remove` is for a date
 * that may be left out: its button stands under the field while there is one, and `said` is said
 * once it has been pressed.
 */
export function DateField({
  label,
  value,
  text,
  onChange,
  remove,
  disabled = false,
  testID,
}: {
  label: string;
  value: string | null;
  text: string;
  onChange: (date: string) => void;
  remove?: { label: string; said: string; onPress: () => void };
  disabled?: boolean;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const [picking, setPicking] = useState(false);
  const field = useRef<ViewRef>(null);
  const newPress = useOnePress();
  return (
    <View style={{ gap: space.hair + 2 }}>
      <FieldLabel>{label}</FieldLabel>
      <Focusable
        ref={field}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text }}
        accessibilityHint={t("journals.date.hint")}
        disabled={disabled || undefined}
        onPress={() => {
          // Before the sheet opens, or iOS gives the keyboard back to a field as it closes.
          Keyboard.dismiss();
          setPicking(true);
        }}
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.close,
          paddingHorizontal: space.close + 2,
          paddingVertical: space.tight,
          borderRadius: siteRadius.control,
          borderWidth: border.hairline,
          borderColor: colors.ruleControl,
          backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
        })}
      >
        <Text variant="input" style={{ flexShrink: 1 }}>
          {text}
        </Text>
        <Icon name="calendar" size={22} color={colors.ink} />
      </Focusable>
      {remove && value ? (
        <Button
          variant="quiet"
          label={remove.label}
          disabled={disabled}
          testID={testID ? `${testID}-remove` : undefined}
          onPress={() => {
            if (!newPress()) return;
            remove.onPress();
            // The button goes with the date.
            focusScreenReaderOn(field, 250);
            announceAfterClosing(remove.said);
          }}
        />
      ) : null}
      <DatePicker
        key={value ?? "none"}
        visible={picking}
        value={value}
        onChange={onChange}
        onClose={() => {
          setPicking(false);
          focusAfterSheet(field);
        }}
      />
    </View>
  );
}
