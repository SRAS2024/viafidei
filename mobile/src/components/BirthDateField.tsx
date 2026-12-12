import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { space } from "@/theme/tokens";
import { BirthMonthYear } from "./BirthMonthYear";
import { Text } from "./Text";

/** A month (1 to 12) and a year of birth, both chosen. */
export type BirthDate = { month: number; year: number };

/**
 * The sign-up's one answer about age: the month and the year of birth, given to the form as one
 * value (1.4, design D7). Nothing is saved: the answer lives in the form alone.
 *
 * `onChange` is called once for a choice, when both are known. `ref` is what the form puts the
 * screen reader on when it asks for the answer again. `error` is drawn under the field.
 *
 * It wraps the two lists of 1.3 for now, so the sign-up works; the wheel lane makes it the one
 * field that opens the standard pop-up, with the same props.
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
  const monthRef = useRef<ViewRef>(null);
  const yearRef = useRef<ViewRef>(null);
  // The month chosen before the year (or the year first): kept here until both are known, then
  // the form's `value` is the only answer there is.
  const [half, setHalf] = useState<Partial<BirthDate>>({});
  const month = value?.month ?? half.month ?? null;
  const year = value?.year ?? half.year ?? null;
  // The list still to be answered; with both answered (or neither), the first one.
  const next = month !== null && year === null ? yearRef : monthRef;
  useImperativeHandle(ref, () => next.current as ViewRef, [next]);
  const choose = (part: Partial<BirthDate>) => {
    const chosen = { month: month ?? undefined, year: year ?? undefined, ...part };
    if (chosen.month === undefined || chosen.year === undefined) {
      setHalf(chosen);
      return;
    }
    setHalf({});
    onChange({ month: chosen.month, year: chosen.year });
  };
  return (
    <View testID={testID} style={{ gap: space.tight }}>
      <BirthMonthYear
        month={month}
        year={year}
        onMonth={(m) => choose({ month: m })}
        onYear={(y) => choose({ year: y })}
        monthRef={monthRef}
        yearRef={yearRef}
      />
      {error ? (
        <Text variant="meta" tone="error" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
