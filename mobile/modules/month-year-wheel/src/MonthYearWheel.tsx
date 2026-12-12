import { Platform, useWindowDimensions } from "react-native";

import { NativeWheel } from "./NativeWheel";

/** A month (1 to 12) and a year. */
export type MonthYear = { month: number; year: number };

export type MonthYearWheelProps = {
  /** The twelve names, as they are drawn and spoken. */
  months: string[];
  /** A name for each year from `firstYear` on. */
  years: string[];
  firstYear: number;
  /** Where the wheel stands at first; a later change moves it there. */
  start: MonthYear;
  /** The year stands before the month, as Korean and Chinese write a date. */
  yearFirst?: boolean;
  ink: string;
  dark: boolean;
  /** What a screen reader calls the two columns, and the years' two actions. */
  labels: { month: string; year: string; earlier: string; later: string };
  /** Each month and year that comes under the band, turned by a finger or by a screen reader. */
  onPick: (picked: MonthYear) => void;
  testID?: string;
};

/** The rows' text at the phone's standard text size. */
const TEXT = 22;
/** The rows grow with the reader's text size as far as a month and a year fit side by side. */
const MAX_SCALE = 1.7;
/** The wheel's width at most, in widths of its text (360 at the standard size): no wider on iPad. */
const WIDTH = 16.4;
/** The height each system gives its own date wheel, and how it follows larger text. */
const HEIGHT = Platform.select({
  android: { least: 180, perText: 5.6 },
  default: { least: 216, perText: 8 },
});

/**
 * The system's own wheel for a month and a year: on iPhone and iPad one UIPickerView with two
 * columns, on Android two NumberPickers side by side. Each column is one adjustable stop for a
 * screen reader ("Month, May"; "Year, 1990", which can also go ten years at a time).
 *
 * It only shows and tells: what it stands on when the reader is done is the page's to keep.
 */
export function MonthYearWheel({
  start,
  yearFirst = false,
  labels,
  onPick,
  testID = "month-year-wheel",
  ...shown
}: MonthYearWheelProps) {
  const { fontScale } = useWindowDimensions();
  const size = TEXT * Math.min(fontScale, MAX_SCALE);
  return (
    <NativeWheel
      testID={testID}
      {...shown}
      month={start.month}
      year={start.year}
      yearFirst={yearFirst}
      fontSize={size}
      monthLabel={labels.month}
      yearLabel={labels.year}
      earlierLabel={labels.earlier}
      laterLabel={labels.later}
      monthId={`${testID}-month`}
      yearId={`${testID}-year`}
      onPick={({ nativeEvent: { month, year } }) => onPick({ month, year })}
      style={{
        alignSelf: "center",
        width: "100%",
        maxWidth: Math.round(size * WIDTH),
        height: Math.max(HEIGHT.least, Math.round(size * HEIGHT.perText)),
      }}
    />
  );
}
