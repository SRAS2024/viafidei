/**
 * Dates with VoiceOver and TalkBack: the sheet of a goal's due date and of a journal's date, the
 * Calendar's, and the month beside the day on a tablet. What a press does is heard once, on both
 * systems, and the cursor is where the reader goes on from. (With them the filter of a list page,
 * whose sheet closes in the same way.)
 */
import { render } from "@testing-library/react-native";
import { act, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { todayHere } from "@/reminders/useToday";
import { FilterControl } from "@/screens/SectionParts";
import { addDays, addMonths, formatDate, monthOf } from "@/screens/time";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import { forgetJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";

import { heardAll, landedOn, listen, onDevice, openAt, passing, press, quiet } from "./support/app";

/** Whether the website can be reached for the Calendar's day. */
const mockSite = { reached: true };
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  const offline = async () => {
    throw new Err("offline", 0);
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      // The Calendar's day; everything else is out of reach.
      get: async (path: string, o: { query?: Record<string, string> }) =>
        path === "/today" && mockSite.reached
          ? {
              data: {
                date: o.query?.date,
                calendar: { church: o.query?.church, available: true, id: "us", name: "" },
                day: {
                  date: o.query?.date,
                  celebration: "A weekday",
                  rank: "WEEKDAY",
                  rankLabel: "Weekday",
                  color: "Violet",
                  season: "advent",
                  seasonLabel: "Advent",
                  lang: "en",
                },
                readings: null,
                saints: [],
                prayerOfTheDay: null,
              },
              source: "network",
              stale: false,
            }
          : offline(),
      store: async () => undefined,
      send: offline,
    }),
    getAccountApi: () => ({ me: async () => null, logout: async () => undefined }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const reader = jest.mocked(AccessibilityInfo.isScreenReaderEnabled);
beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  mockSite.reached = true;
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
  });
});
afterEach(async () => {
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null });
  });
  jest.restoreAllMocks();
  reader.mockResolvedValue(false);
});

const month = (date: string, locale = "en") =>
  formatDate(date, locale, { month: "long", year: "numeric" });
const day = (date: string) => formatDate(date, "en");
const sheet = () => within(screen.getByTestId("date-picker"));

describe("pure: the same day some months on", () => {
  it.each([
    ["2026-12-12", 1, "2027-01-12"],
    ["2026-12-12", -12, "2025-12-12"],
    ["2027-01-31", 1, "2027-02-28"],
    ["2027-12-31", 2, "2028-02-29"],
    ["2026-03-31", -1, "2026-02-28"],
    ["2026-10-31", 1, "2026-11-30"],
  ])("%s, %i: %s", (from, n, to) => expect(addMonths(from, n)).toBe(to));
});

/** The two forms with a date in them: the page, its field, and the date it has as it opens. */
const FORMS = [
  ["a goal's due date", "/profile/goals/new", "goal-form-due", null],
  ["a journal's date", "/saved/journals/new", "journal-date", "today"],
] as const;

describe.each(["ios", "android"] as const)("%s", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);
  const onTablet = (test: () => Promise<void>) => onDevice({ os, width: 1194, height: 834 }, test);
  /**
   * Where the sheet closed, the cursor is put back, on Android too (1.5 round 5, tablet F3):
   * TalkBack's own return was not sure, so it is out of reach while the window goes, then put on
   * the field (focusAfterSheet).
   */
  const back = (field: string) => [`focus:${field}`];
  /** What the field says: on Android its date is part of the name (stateInWords). */
  const value = (field: string): string => {
    const { accessibilityLabel, accessibilityValue } = screen.getByTestId(field).props;
    return `${accessibilityLabel} ${accessibilityValue?.text ?? ""}`;
  };

  describe.each(FORMS)("%s", (_what, url, field, chosen) => {
    it("the month an arrow leads to is said, once for each press, and none as the sheet opens", () =>
      onPhone(async () => {
        const today = todayHere();
        await openAt(url);
        quiet();
        await press(field);
        await passing(1500, 50);
        expect(heardAll()).toEqual([]);
        await press("next-month");
        await press("next-month");
        await press("previous-month");
        await passing(1500, 50);
        expect(heardAll()).toEqual([1, 2, 1].map((n) => `said:${month(addMonths(today, n))}`));
        expect(sheet().getByRole("header", { name: month(addMonths(today, 1)) })).toBeTruthy();
      }));

    it("Go to today shows today, with the cursor on it, and chooses nothing", () =>
      onPhone(async () => {
        const today = todayHere();
        await openAt(url);
        const before = value(field);
        await press(field);
        await press("next-month");
        await press("next-month");
        quiet();
        await press("date-today");
        await passing(1500, 50);
        expect(heardAll()).toEqual([`focus:day-${today}`]);
        expect(sheet().getByRole("header", { name: month(today) })).toBeTruthy();
        expect(value(field)).toBe(before);
        // The day is the reader's to choose, and the sheet closes onto the field, which says it.
        quiet();
        await press(`day-${today}`);
        await passing(1500, 50);
        expect(screen.queryByTestId("date-picker")).toBeNull();
        expect(value(field)).toContain(String(Number(today.slice(8))));
        expect(heardAll()).toEqual(back(field));
      }));

    it("closed with nothing chosen: back on the field, and the next opening begins afresh", () =>
      onPhone(async () => {
        const today = todayHere();
        await openAt(url);
        const before = value(field);
        await press(field);
        await press("next-month");
        quiet();
        await act(async () =>
          (screen.getByTestId("date-picker").props.onAccessibilityEscape as () => void)(),
        );
        await passing(1500, 50);
        expect(heardAll()).toEqual(back(field));
        expect(value(field)).toBe(before);
        await press(field);
        expect(sheet().getByRole("header", { name: month(today) })).toBeTruthy();
        expect(chosen === "today").toBe(
          Boolean(screen.getByTestId(`day-${today}`).props.accessibilityState.selected),
        );
      }));
  });

  it("the Calendar's sheet: the day chosen is said by the field the sheet closes onto", () =>
    onPhone(async () => {
      const today = todayHere();
      const other = addDays(`${today.slice(0, 8)}01`, today.endsWith("-15") ? 15 : 14);
      await openAt("/calendar");
      await press("choose-date");
      quiet();
      await press(`day-${other}`);
      await passing(1500, 50);
      expect(heardAll()).toEqual(back("choose-date"));
      expect(screen.getByTestId("choose-date").props.accessibilityLabel).toContain(day(other));
      // There Go to today is the way back to today's page.
      await press("choose-date");
      quiet();
      await press("date-today");
      await passing(1500, 50);
      expect(screen.queryByTestId("date-picker")).toBeNull();
      expect(heardAll()).toEqual(back("choose-date"));
      expect(screen.getByTestId("choose-date").props.accessibilityLabel).toContain(day(today));
    }));

  it("the Church chosen is said by its field, too", () =>
    onPhone(async () => {
      await openAt("/calendar");
      await press("church-row");
      quiet();
      await press("church-byzantine");
      await passing(1500, 50);
      expect(heardAll()).toEqual(back("church-row"));
      expect(screen.getByTestId("church-row").props.accessibilityLabel).toContain(
        translate("en", "church.byzantine"),
      );
    }));

  it.each([
    ["a day", "choose-date", "day-2027-03-10"],
    ["a Church", "church-row", "church-byzantine"],
  ])("offline, %s chosen: its field first, then why there is nothing, each whole", (_, field, to) =>
    onPhone(async () => {
      await openAt("/calendar?date=2027-03-20");
      mockSite.reached = false;
      await press(field);
      quiet();
      await press(to);
      await passing(2500, 50);
      // Round 4: the website out of reach while the phone tells of its network: Via Fidei is
      // not answering, never "You're offline".
      expect(heardAll()).toEqual([
        ...back(field),
        `said:${translate("en", "noAnswer.nothingSaved")}`,
      ]);
    }),
  );

  it("a list's filter says what was chosen as the cursor is back on it", () =>
    onPhone(async () => {
      const filters = ["marian", "saints", "morning", "evening"].map((key, i) => ({
        key,
        label: key,
        count: 10 + i,
      }));
      let value: string | null = null;
      const control = () => (
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 402, height: 874 },
            insets: { top: 59, left: 0, right: 0, bottom: 34 },
          }}
        >
          <FilterControl
            label="Filter"
            filters={filters}
            value={value}
            allowAll
            onChange={(v) => (value = v)}
          />
        </SafeAreaProvider>
      );
      const r = await render(control());
      await press("filter-trigger");
      quiet();
      await press("filter-saints");
      await r.rerender(control());
      await passing(1500, 50);
      expect(heardAll()).toEqual(back("filter-trigger"));
      expect(screen.getByTestId("filter-trigger").props.accessibilityLabel).toBe(
        "Filter: saints, 11",
      );
    }));

  describe("the month beside the day", () => {
    const grid = () => screen.getByTestId("month-grid");
    const swipe = (actionName: "increment" | "decrement") =>
      act(async () => grid().props.onAccessibilityAction({ nativeEvent: { actionName } }));

    it("with a screen reader an arrow moves the day by a month, and a swipe goes on from there", () =>
      onTablet(async () => {
        reader.mockResolvedValue(true);
        const today = todayHere();
        await openAt("/calendar");
        quiet();
        await press("grid-next-month");
        await press("grid-next-month");
        await passing(1500, 50);
        const there = addMonths(addMonths(today, 1), 1);
        expect(heardAll()).toEqual([`said:${day(addMonths(today, 1))}`, `said:${day(there)}`]);
        expect(grid().props.accessibilityValue.text).toContain(day(there));
        expect(screen.getByTestId("choose-date").props.accessibilityLabel).toContain(day(there));
        // The adjustable says its new value itself.
        quiet();
        await swipe("increment");
        await passing(1500, 50);
        expect(heardAll()).toEqual([]);
        expect(grid().props.accessibilityValue.text).toContain(day(addDays(there, 1)));
        expect(screen.getByRole("header", { name: month(addDays(there, 1)) })).toBeTruthy();
        expect(landedOn()).toBeUndefined();
      }));

    it("without one an arrow only turns the page", () =>
      onTablet(async () => {
        const today = todayHere();
        await openAt("/calendar");
        quiet();
        await press("grid-next-month");
        await passing(1500, 50);
        expect(heardAll()).toEqual([`said:${month(addMonths(today, 1))}`]);
        expect(grid().props.accessibilityValue.text).toContain(day(today));
        expect(screen.getByRole("header", { name: month(addMonths(today, 1)) })).toBeTruthy();
      }));

    it("past the last day there is, the one that stays is said again", () =>
      onTablet(async () => {
        reader.mockResolvedValue(true);
        await openAt("/calendar?date=2099-12-31");
        quiet();
        await press("grid-next-month");
        expect(heardAll()).toEqual([`said:${day("2099-12-31")}`]);
        expect(monthOf("2099-12-31")).toEqual({ y: 2099, m: 11 });
      }));
  });
});
