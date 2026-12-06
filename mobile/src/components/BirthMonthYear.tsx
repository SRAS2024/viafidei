import { useRef, useState, type ComponentRef, type Ref, type RefObject } from "react";
import { Keyboard, useWindowDimensions, View } from "react-native";

import { focusScreenReaderOn, spoken, type ViewRef } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { fonts, siteRadius, space, type } from "@/theme/tokens";
import { FieldLabel } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { ListRow } from "./ListRow";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

const LATIN_MONTHS = [
  "Ianuarius",
  "Februarius",
  "Martius",
  "Aprilis",
  "Maius",
  "Iunius",
  "Iulius",
  "Augustus",
  "September",
  "October",
  "November",
  "December",
];

/** Pure and tested: the twelve month names in the reader's language (Latin from a list). */
export function monthNames(locale: string): string[] {
  if (locale === "la") return LATIN_MONTHS;
  const make = (tag: string) => {
    const f = new Intl.DateTimeFormat(tag, { month: "long", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => {
      const name = f.format(new Date(Date.UTC(2026, i, 15, 12)));
      return name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
    });
  };
  try {
    return make(locale);
  } catch {
    return make("en");
  }
}

/** The oldest year offered. */
export const FIRST_BIRTH_YEAR = 1900;

/** Pure and tested: the years to choose from, newest first, in decades ("2020 to 2026", …). */
export function birthDecades(now = new Date()): { from: number; to: number; years: number[] }[] {
  const last = now.getFullYear();
  const out: { from: number; to: number; years: number[] }[] = [];
  for (let start = last - (last % 10); start >= FIRST_BIRTH_YEAR; start -= 10) {
    const to = Math.min(start + 9, last);
    const years: number[] = [];
    for (let y = to; y >= start; y--) years.push(y);
    out.push({ from: start, to, years });
  }
  return out;
}

/** A field that opens a list: one stop that says its name and its value ("Month of birth, May"). */
function PickerField({
  ref,
  label,
  spokenLabel,
  value,
  onPress,
  testID,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  label: string;
  spokenLabel: string;
  value: string | null;
  onPress: () => void;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const shown = value ?? t("account.age.notChosen");
  return (
    <View style={{ gap: space.hair + 2 }}>
      <FieldLabel>{label}</FieldLabel>
      <Focusable
        ref={ref}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={spoken(`${spokenLabel}, ${shown}`)}
        accessibilityHint={t("account.age.pickHint")}
        onPress={onPress}
        // Drawn as the form's text fields (the same fill, edge, padding and type), with a
        // chevron for the list it opens.
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexDirection: "row",
          alignItems: "center",
          gap: space.tight,
          paddingHorizontal: space.close + 2,
          paddingVertical: space.tight,
          borderWidth: 1,
          borderColor: colors.ruleControl,
          borderRadius: siteRadius.control,
          backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
        })}
      >
        <Text
          style={{
            flex: 1,
            fontFamily: fonts.sans,
            fontSize: type.input.size,
            lineHeight: Math.round(type.input.size * type.input.line),
            color: value ? colors.ink : colors.inkFaint,
          }}
        >
          {shown}
        </Text>
        <Icon name="chevronDown" size={18} color={colors.inkFaint} />
      </Focusable>
    </View>
  );
}

/**
 * The sign-up's month and year of birth (the shared age contract): two fields that each open
 * a list in a sheet. Months are a radio group of twelve names; years are radio buttons under
 * one heading per decade, newest first, so VoiceOver's rotor and TalkBack's heading
 * navigation jump a decade at a time. Choosing closes the list and returns the cursor to the
 * field, which then says the choice. Nothing is saved: the answer lives in the form alone.
 *
 * The keyboard is put away before a list opens: iOS gives it back to the last text field
 * when the list closes, where it would cover Year (and the rest of the form).
 */
export function BirthMonthYear({
  month,
  year,
  onMonth,
  onYear,
  monthRef,
  yearRef,
}: {
  month: number | null;
  year: number | null;
  onMonth: (m: number) => void;
  onYear: (y: number) => void;
  monthRef?: RefObject<ViewRef | null>;
  yearRef?: RefObject<ViewRef | null>;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const ownMonthRef = useRef<ViewRef>(null);
  const ownYearRef = useRef<ViewRef>(null);
  const mRef = monthRef ?? ownMonthRef;
  const yRef = yearRef ?? ownYearRef;
  const [open, setOpen] = useState<"month" | "year" | null>(null);
  const names = monthNames(t.locale);
  const close = (back: RefObject<ViewRef | null>) => {
    setOpen(null);
    focusScreenReaderOn(back, 650);
  };
  const show = (which: "month" | "year") => {
    Keyboard.dismiss();
    setOpen(which);
  };
  return (
    <View style={{ gap: space.close }} testID="birth-date">
      <View style={{ gap: 2 }}>
        <Text variant="fieldLabel" weight="medium" tone="ink" accessibilityRole="header">
          {t("site:auth.birthDate.legend")}
        </Text>
        <Text variant="meta" tone="faint" testID="birth-date-hint">
          {t("site:auth.birthDate.hint")}
        </Text>
      </View>
      {/* Side by side; with large text one under the other, so a month is never broken. */}
      <View
        style={{
          flexDirection: fontScale > 1.3 ? "column" : "row",
          flexWrap: "wrap",
          gap: space.close,
        }}
      >
        <View style={{ flexGrow: 1, flexBasis: fontScale > 1.3 ? "auto" : 140 }}>
          <PickerField
            ref={mRef}
            testID="sign-up-month"
            label={t("site:auth.birthDate.month")}
            spokenLabel={t("account.age.monthOfBirth")}
            value={month ? (names[month - 1] ?? null) : null}
            onPress={() => show("month")}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: fontScale > 1.3 ? "auto" : 140 }}>
          <PickerField
            ref={yRef}
            testID="sign-up-year"
            label={t("site:auth.birthDate.year")}
            spokenLabel={t("account.age.yearOfBirth")}
            value={year ? String(year) : null}
            onPress={() => show("year")}
          />
        </View>
      </View>

      <Sheet
        visible={open === "month"}
        title={t("account.age.monthOfBirth")}
        onClose={() => close(mRef)}
        testID="month-sheet"
      >
        <View accessibilityRole="radiogroup" accessibilityLabel={t("account.age.monthOfBirth")}>
          {names.map((name, i) => (
            <ListRow
              key={name}
              testID={`month-${i + 1}`}
              title={name}
              role="radio"
              selected={month === i + 1}
              onPress={() => {
                onMonth(i + 1);
                close(mRef);
              }}
            />
          ))}
        </View>
      </Sheet>

      <Sheet
        visible={open === "year"}
        title={t("account.age.yearOfBirth")}
        onClose={() => close(yRef)}
        testID="year-sheet"
      >
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
          {birthDecades().map((d) => {
            const name = t("account.age.decade", { from: d.from, to: d.to });
            return (
              <View key={d.from} style={{ gap: space.tight }}>
                <Text
                  variant="note"
                  weight="strong"
                  accessibilityRole="header"
                  accessibilityLabel={name}
                >
                  {`${d.from}–${d.to}`}
                </Text>
                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel={name}
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: space.tight }}
                >
                  {d.years.map((y) => {
                    const selected = y === year;
                    return (
                      <Focusable
                        key={y}
                        testID={`year-${y}`}
                        accessibilityRole="radio"
                        accessibilityLabel={String(y)}
                        aria-checked={selected}
                        onPress={() => {
                          onYear(y);
                          close(yRef);
                        }}
                        style={({ pressed }) => ({
                          minHeight: minTarget,
                          minWidth: 72,
                          alignItems: "center",
                          justifyContent: "center",
                          paddingHorizontal: space.close,
                          borderRadius: siteRadius.control,
                          borderWidth: 1,
                          borderColor: selected
                            ? (colors.accentEdge ?? colors.accent)
                            : colors.ruleControl,
                          backgroundColor: selected
                            ? colors.accent
                            : pressed
                              ? colors.surfacePressed
                              : "transparent",
                        })}
                      >
                        <Text variant="chip" weight="medium" tone={selected ? "onAccent" : "ink"}>
                          {String(y)}
                        </Text>
                      </Focusable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}
