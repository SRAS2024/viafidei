import { requireNativeView } from "expo";
import type { NativeSyntheticEvent, ViewProps } from "react-native";

/**
 * What the native wheels take. ios/MonthYearWheelModule.swift and android/…/MonthYearWheelModule.kt
 * declare the same names (__tests__/month-year-wheel.test.tsx holds the three together).
 */
export type NativeWheelProps = ViewProps & {
  /** The rows, as they are drawn and spoken: the twelve months, and a year for each from `firstYear`. */
  months: string[];
  years: string[];
  firstYear: number;
  /** Where the wheels stand at first; a later change moves them there. */
  month: number;
  year: number;
  /** The year's column stands first. */
  yearFirst: boolean;
  ink: string;
  dark: boolean;
  /** The rows' text in points (iOS) or dp (Android), the reader's text size already in it. */
  fontSize: number;
  monthLabel: string;
  yearLabel: string;
  earlierLabel: string;
  laterLabel: string;
  /** The columns' test ids. */
  monthId: string;
  yearId: string;
  onPick: (event: NativeSyntheticEvent<{ month: number; year: number }>) => void;
};

/** The view itself. Jest has a plain one in its place (jest.setup.js). */
export const NativeWheel = requireNativeView<NativeWheelProps>("MonthYearWheel");
