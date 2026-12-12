import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { Keyboard, Platform, View } from "react-native";

import { focusScreenReaderOn, spoken, type ViewRef } from "@/a11y";
import { useT } from "@/i18n";
import { formatDate } from "@/screens/time";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
import { MonthYearWheel } from "../../modules/month-year-wheel";
import { FieldLabel } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Text } from "./Text";
import { fieldA11y } from "./TextField";
import { useWholeWords, WholeWords } from "./wholeWords";

/** A month (1 to 12) and a year of birth, both chosen. */
export type BirthDate = { month: number; year: number };

/** The oldest year offered. */
const FIRST_BIRTH_YEAR = 1900;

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

/** Korean and Chinese write the year first, each number with its unit ("1990년 5월"). */
const YEAR_UNIT: Record<string, string> = { ko: "년", zh: "年" };

const capital = (text: string, tag: string) =>
  text.charAt(0).toLocaleUpperCase(tag) + text.slice(1);

/** The phone knows Tagalog as Filipino: asked for "tl", an iPhone answers in its own language. */
const intlName = (locale: string) => (locale === "tl" ? "fil" : locale);

/**
 * Pure and tested: the twelve month names in the reader's language (Latin from a list; Chinese
 * in figures, "5月", as the system's own wheel and as the date is written).
 */
export function monthNames(locale: string): string[] {
  if (locale === "la") return LATIN_MONTHS;
  const make = (tag: string) => {
    const f = new Intl.DateTimeFormat(intlName(tag), {
      month: tag === "zh" ? "short" : "long",
      timeZone: "UTC",
    });
    return Array.from({ length: 12 }, (_, i) =>
      capital(f.format(new Date(Date.UTC(2026, i, 15, 12))), tag),
    );
  };
  try {
    return make(locale);
  } catch {
    return make("en");
  }
}

/** Pure and tested: the choice as it is written ("May 1990", "Mayo de 1990", "1990년 5월"). */
export function birthText({ month, year }: BirthDate, locale: string): string {
  if (locale === "la") return `${LATIN_MONTHS[month - 1]} ${year}`;
  const day = `${year}-${String(month).padStart(2, "0")}-15`;
  const text = formatDate(day, intlName(locale), { month: "long", year: "numeric" });
  return capital(text, locale);
}

const thisMonth = (): BirthDate => {
  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
};

/** The wheel with the reader's words: the twelve months, and the years from 1900 to this one. */
function BirthWheel({
  start,
  onPick,
  testID,
}: {
  start: BirthDate;
  onPick: (picked: BirthDate) => void;
  testID: string;
}) {
  const t = useT();
  const { colors, scheme } = useTheme();
  const unit = YEAR_UNIT[t.locale];
  return (
    <MonthYearWheel
      testID={testID}
      months={monthNames(t.locale)}
      years={Array.from(
        { length: thisMonth().year - FIRST_BIRTH_YEAR + 1 },
        (_, i) => `${FIRST_BIRTH_YEAR + i}${unit ?? ""}`,
      )}
      firstYear={FIRST_BIRTH_YEAR}
      start={start}
      yearFirst={unit !== undefined}
      ink={colors.ink}
      dark={scheme === "dark"}
      labels={{
        month: t("site:auth.birthDate.month"),
        year: t("site:auth.birthDate.year"),
        earlier: t("birth.earlier"),
        later: t("birth.later"),
      }}
      onPick={onPick}
    />
  );
}

/**
 * The sign-up's one answer about age: the month and the year of birth, given to the form as one
 * value (1.4, design D7). Nothing is saved: the answer lives in the form alone.
 *
 * One field, drawn as the form's text fields, that opens the system's own wheel in a sheet. The
 * wheel opens on the choice made before, else on this month (no age is suggested). The field is
 * "Not chosen" until a wheel has been turned; then Done, a pull down, the escape gesture and
 * Back all give the form the month and year under the band, once.
 *
 * `ref` is what the form puts the screen reader on when it asks for the answer. `error` takes
 * the hint's place under the field and is spoken with the field's name, as TextField does after
 * a submit (liveError={false}).
 */
export function BirthDateField({
  ref,
  value,
  onChange,
  error,
  testID = "sign-up-birth",
}: {
  ref?: Ref<ViewRef>;
  value: BirthDate | null;
  onChange: (value: BirthDate) => void;
  error?: string | null;
  testID?: string;
}) {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const field = useRef<ViewRef>(null);
  useImperativeHandle(ref, () => field.current as ViewRef, []);
  const [open, setOpen] = useState(false);
  // Where the wheel stands as it opens. Kept while the sheet fades away with the wheel in it.
  const [start, setStart] = useState(thisMonth);
  // What has been under the band since it opened: null until a wheel is turned.
  const turned = useRef<BirthDate | null>(null);

  const show = () => {
    // iOS hands the keyboard back to the last text field when the sheet closes, over the form.
    Keyboard.dismiss();
    turned.current = null;
    setStart(value ?? thisMonth());
    setOpen(true);
  };
  const close = () => {
    // On iOS the sheet stays on the page until it has faded away, its wheel perhaps still rolling:
    // Done pressed again is no second choice.
    if (!open) return;
    const choice = turned.current;
    turned.current = null;
    setOpen(false);
    if (choice && (choice.month !== value?.month || choice.year !== value?.year)) onChange(choice);
    // TalkBack goes back to the field by itself as the sheet's window closes; asked to as well,
    // it cuts short what it says there.
    if (Platform.OS === "ios") focusScreenReaderOn(field, 650);
  };

  const label = t("site:auth.birthDate.legend");
  const hint = t("site:auth.birthDate.hint");
  const shown = value ? birthText(value, t.locale) : t("account.age.notChosen");
  const a11y = fieldA11y(`${label}, ${shown}`, error, `${hint} ${t("birth.open")}`, false);
  const words = useWholeWords(shown);
  const look = { variant: "input", tone: value ? "ink" : "faint" } as const;
  return (
    <View style={{ gap: space.hair + 2 }}>
      <FieldLabel>{label}</FieldLabel>
      <Focusable
        ref={field}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={spoken(a11y.label)}
        accessibilityHint={a11y.hint}
        onPress={show}
        // Drawn as the form's text fields (the same fill, edge, padding and type), with a
        // chevron for the sheet it opens.
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexDirection: "row",
          alignItems: "center",
          gap: space.tight,
          paddingHorizontal: space.close + 2,
          paddingVertical: space.tight,
          borderWidth: error ? border.focusRing : border.hairline,
          borderColor: error ? colors.errorText : colors.ruleControl,
          borderRadius: siteRadius.control,
          backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
        })}
      >
        <View style={{ flex: 1 }}>
          {words.whole ? (
            <WholeWords text={shown} align="start" {...look} />
          ) : (
            <Text onTextLayout={words.onTextLayout} {...look}>
              {shown}
            </Text>
          )}
        </View>
        <Icon name="chevronDown" size={18} color={colors.inkFaint} />
      </Focusable>
      {/* Drawn only: the field says both with its name. */}
      <View testID={error ? `${testID}-error` : "birth-date-hint"}>
        <Text
          variant="meta"
          tone={error ? "error" : "faint"}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          {error || hint}
        </Text>
      </View>

      <Sheet
        visible={open}
        title={label}
        closeLabel={t("birth.done")}
        still
        onClose={close}
        testID={`${testID}-sheet`}
      >
        <BirthWheel
          testID={`${testID}-wheel`}
          start={start}
          onPick={(picked) => {
            turned.current = picked;
          }}
        />
      </Sheet>
    </View>
  );
}
