/**
 * The month and year wheel (modules/month-year-wheel), a native view of the app's own (1.4,
 * design D7). Here: what its JavaScript gives the native side, and that the three sides (JavaScript,
 * Swift, Kotlin) and the build files agree on every name, since no compiler checks that for them.
 * How it turns and speaks is proved on the simulators and the emulator.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import fs from "node:fs";
import path from "node:path";
import { Dimensions, StyleSheet } from "react-native";

import { dark, light } from "@/theme/tokens";
import { MonthYearWheel, type MonthYearWheelProps } from "../modules/month-year-wheel";

const MODULE = path.join(__dirname, "../modules/month-year-wheel");
const PACKAGE = "com.averentium.viafidei.monthyearwheel";
const read = (file: string) => fs.readFileSync(path.join(MODULE, file), "utf8");

const WORDS: Omit<MonthYearWheelProps, "onPick"> = {
  months: Array.from({ length: 12 }, (_, i) => `Month ${i + 1}`),
  years: ["1900", "1901", "1902"],
  firstYear: 1900,
  start: { month: 5, year: 1901 },
  ink: light.ink,
  dark: false,
  labels: { month: "Month", year: "Year", earlier: "10 years earlier", later: "10 years later" },
  testID: "wheel",
};
const wheel = () => screen.getByTestId("wheel");
const phone = Dimensions.get("window");
const textSize = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...phone, fontScale }, screen: phone }));
afterEach(() => textSize(phone.fontScale));

describe("what the page gives the native view", () => {
  it("the rows, where to stand, and the words for a screen reader", async () => {
    await render(<MonthYearWheel {...WORDS} onPick={jest.fn()} />);
    expect(wheel().props).toMatchObject({
      months: WORDS.months,
      years: WORDS.years,
      firstYear: 1900,
      month: 5,
      year: 1901,
      yearFirst: false,
      ink: light.ink,
      dark: false,
      monthLabel: "Month",
      yearLabel: "Year",
      earlierLabel: "10 years earlier",
      laterLabel: "10 years later",
      monthId: "wheel-month",
      yearId: "wheel-year",
    });
  });

  it("tells the page a month and a year, and nothing else of the event", async () => {
    const onPick = jest.fn();
    await render(<MonthYearWheel {...WORDS} onPick={onPick} />);
    await fireEvent(wheel(), "pick", { nativeEvent: { month: 6, year: 1902, target: 41 } });
    expect(onPick.mock.calls).toEqual([[{ month: 6, year: 1902 }]]);
  });

  it.each([
    [1, 22, 216, 361],
    // Small text has smaller rows on a wheel of the usual height.
    [0.82, 18, 216, 296],
    [1.35, 30, 238, 487],
    // Larger than this, a month and a year would no longer stand side by side on a phone.
    [1.7, 37, 299, 613],
    [3.1, 37, 299, 613],
  ])(
    "at text size %s the rows are %s points, the wheel %s high",
    async (scale, size, high, wide) => {
      await textSize(scale);
      await render(<MonthYearWheel {...WORDS} onPick={jest.fn()} />);
      expect(Math.round(wheel().props.fontSize as number)).toBe(size);
      expect(StyleSheet.flatten(wheel().props.style)).toMatchObject({
        height: high,
        maxWidth: wide,
        width: "100%",
        alignSelf: "center",
      });
    },
  );
});

describe("the three sides agree", () => {
  const swift = read("ios/MonthYearWheelModule.swift");
  const kotlin = read(
    `android/src/main/java/${PACKAGE.replaceAll(".", "/")}/MonthYearWheelModule.kt`,
  );
  const named = (source: string, what: string) =>
    [...source.matchAll(new RegExp(`\\b${what}\\("(\\w+)"\\)`, "g"))].map((m) => m[1]).sort();

  it("every prop the page gives is declared in Swift and in Kotlin, and no other", async () => {
    await render(<MonthYearWheel {...WORDS} onPick={jest.fn()} />);
    const own = ["testID", "style", "onPick", "children"];
    const given = Object.keys(wheel().props)
      .filter((name) => !own.includes(name))
      .sort();
    expect(given).toHaveLength(15);
    expect(named(swift, "Prop")).toEqual(given);
    expect(named(kotlin, "Prop")).toEqual(given);
  });

  it("the view and its one event have one name", () => {
    expect(read("src/NativeWheel.ts")).toContain(
      'requireNativeView<NativeWheelProps>("MonthYearWheel")',
    );
    for (const source of [swift, kotlin]) {
      expect(named(source, "Name")).toEqual(["MonthYearWheel"]);
      expect(named(source, "Events")).toEqual(["onPick"]);
    }
  });

  it("Expo finds the module on both systems", () => {
    expect(JSON.parse(read("expo-module.config.json"))).toEqual({
      platforms: ["apple", "android"],
      apple: { modules: ["MonthYearWheelModule"] },
      android: { modules: [`${PACKAGE}.MonthYearWheelModule`] },
    });
    expect(swift).toContain("public final class MonthYearWheelModule: Module");
    expect(kotlin).toContain(`package ${PACKAGE}\n`);
    expect(kotlin).toContain("class MonthYearWheelModule : Module()");
    expect(read("android/build.gradle")).toContain(`namespace "${PACKAGE}"`);
    expect(fs.existsSync(path.join(MODULE, "ios/MonthYearWheel.podspec"))).toBe(true);
  });

  it("Android's theme for the wheels has the app's own colours", () => {
    const styles = read("android/src/main/res/values/styles.xml");
    const colours = (style: string) =>
      Object.fromEntries(
        [
          ...styles
            .split(`<style name="${style}"`)[1]
            .split("</style>")[0]
            .matchAll(/name="android:(\w+)">(#\w+)</g),
        ].map((m) => [m[1], m[2]]),
      );
    expect(colours("MonthYearWheelLight")).toEqual({
      textColorPrimary: light.ink,
      colorControlNormal: light.ruleControl,
      colorControlActivated: light.focusRing,
    });
    expect(colours("MonthYearWheelDark")).toEqual({
      textColorPrimary: dark.ink,
      colorControlNormal: dark.ruleControl,
      colorControlActivated: dark.focusRing,
    });
  });
});
