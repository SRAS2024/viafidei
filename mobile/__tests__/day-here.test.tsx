/**
 * 1.4: today after a flight, and over midnight with the page open. The engine keeps the zone the
 * app started in, so its day can be yesterday or tomorrow where the phone is; every page asks for
 * the day in the phone's zone (src/reminders/useToday.ts), and puts dates and times into words
 * without any zone (src/i18n/civil.ts and format.ts).
 */
import { Linter } from "eslint";
import { act, renderHook, screen, within } from "expo-router/testing-library";

import { formatTime } from "@/components/TimeStepper";
import { whenLabel } from "@/explore/NotificationsPanel";
import { probeHours, resetHoursProbe, useHours } from "@/hours/availability";
import { translatorFor } from "@/i18n";
import { addDays, dateOf, daysFrom, isDate, weekdayOf } from "@/i18n/civil";
import { signedInForTests } from "@/onboarding/gate";
import { dayToPray, todayHere, usePrayingDay, useToday } from "@/reminders/useToday";
import { formatDate, monthCells, startOfWeek } from "@/screens/time";
import { useAccount } from "@/store/account";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { ageFrom } from "../app/account/sign-up";
import {
  comeBack,
  goAway,
  landedOn,
  listen,
  openAt,
  press,
  quiet,
  said,
  settle,
} from "./support/app";
import { phoneHome, phoneIn } from "./support/zone";

/** What the website was asked for, and its answers. */
const asked: { path: string; query: Record<string, unknown> }[] = [];
const mockAsked = asked;
const mockCelebration = "Saturday of the Christmas season";
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts: { query?: Record<string, unknown> } = {}) => {
        const query = opts.query ?? {};
        mockAsked.push({ path: p, query });
        const from = (data: unknown) => ({ data, source: "network", stale: false });
        if (p === "/today") {
          return from({
            date: query.date,
            calendar: { church: "roman", available: true, id: "roman-us", name: "" },
            day: {
              date: query.date,
              celebration: mockCelebration,
              rank: "WEEKDAY",
              rankLabel: "Weekday",
              color: "White",
              season: "christmas",
              seasonLabel: "Christmas",
              lang: "en",
            },
            readings: null,
            saints: [],
            prayerOfTheDay: null,
          });
        }
        if (p.startsWith("/hours/")) {
          const body = [{ kind: "paragraph", runs: [{ text: `For ${query.date}` }] }];
          return from({ title: "x", date: query.date, parts: [{ heading: "Psalmody", body }] });
        }
        if (p.startsWith("/items/guide/")) {
          const title = `Mysteries of day ${query.weekday}`;
          return from({ id: "g", type: "guide", slug: "how-to-pray-the-rosary", title, body: {} });
        }
        throw new ApiError("not_found", 404);
      },
      store: async () => undefined,
      keep: async () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

/**
 * 10:30 in the morning of 31 December 2026 in London. In Kiritimati it is half past midnight on
 * New Year's Day, in Pago Pago half past eleven at night on 30 December; on this machine, as
 * nearly everywhere, 31 December.
 */
const NOW = Date.parse("2026-12-31T10:30:00.000Z");
const PLACES = [
  ["Pacific/Kiritimati", "2027-01-01", "Friday, January 1, 2027"],
  ["Pacific/Pago_Pago", "2026-12-30", "Wednesday, December 30, 2026"],
] as const;
const HOUR = 3_600_000;
const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
  photoUrl: null,
};

const t = translatorFor("en");
const last = (p: string) => asked.filter((a) => a.path === p).at(-1)?.query;
const dates = (p: string) => asked.filter((a) => a.path === p).map((a) => a.query.date);

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  asked.length = 0;
  listen();
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
    useHours.setState({ available: true });
    useReminders.setState({ items: [] });
    useAccount.setState({ user: EMMA } as never);
  });
});
afterEach(async () => {
  phoneHome();
  await act(async () => {
    useHours.setState({ available: false });
    useReminders.setState({ items: [] });
    useAccount.setState({ user: null } as never);
  });
  jest.restoreAllMocks();
});

describe("civil dates, by the calendar alone", () => {
  it("count every day the calendar covers, whatever zone the engine is in", () => {
    // 47,482 days; Samoa has no 30 December 2011, and the app counts it all the same.
    let date = "1970-01-01";
    let n = 0;
    for (; date <= "2099-12-31"; n++) {
      if (weekdayOf(date) !== (4 + n) % 7 || !isDate(date)) throw new Error(date);
      const next = addDays(date, 1);
      if (next <= date || daysFrom("1970-01-01", date) !== n) throw new Error(date);
      date = next;
    }
    expect(n).toBe(47_482);
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dateOf(2026, 14, 0)).toBe("2027-01-31");
    expect(startOfWeek("2026-12-12", 0)).toBe("2026-12-06");
    expect(startOfWeek("2026-12-06", 1)).toBe("2026-11-30");
    expect(monthCells(2028, 1).filter(Boolean)).toHaveLength(29);
  });

  it("a day that does not exist is no date", () => {
    for (const no of ["2026-02-30", "2026-13-01", "2026-1-1", "", "2026-12-12\n", null, 5]) {
      expect(isDate(no)).toBe(false);
    }
    expect(isDate("2028-02-29")).toBe(true);
  });
});

describe.each(PLACES)("with the phone in %s", (zone, today, inWords) => {
  beforeEach(() => phoneIn(zone));

  it("today is the phone's", () => {
    expect(todayHere()).toBe(today);
    // The reason: where the app was started it is another day.
    expect(new Date().getFullYear() * 100 + new Date().getMonth() + 1).toBe(202612);
  });

  it("a date and a time are put into words as they are, not as that moment is here", () => {
    for (const date of ["2026-12-12", "2026-01-01", "2027-06-30"]) {
      const wanted = new Date(`${date}T12:00:00Z`);
      const words = { weekday: "long", month: "long", day: "numeric", year: "numeric" } as const;
      expect(formatDate(date, "en")).toBe(
        wanted.toLocaleDateString("en", { ...words, timeZone: "UTC" }),
      );
    }
    expect(formatDate("2026-12-12", "la")).toBe("Sabbato, 12 Decembris 2026");
    expect(formatDate("2027-01-01", "fr")).toBe("vendredi 1er janvier 2027");
    expect(formatTime(8, 5, "en").replace(/\s/, " ")).toBe("8:05 AM");
    expect(formatTime(20, 5, "de")).toBe("20:05");
  });

  it("the bell says when a notification came by the phone's clock", () => {
    // Twenty minutes ago, and a day before that.
    const at = (ago: number) => new Date(NOW - ago).toISOString();
    const clock = zone === "Pacific/Kiritimati" ? "12:10 AM" : "11:10 PM";
    const plain = (s: string) => s.replace(/\s/g, " ");
    expect(plain(whenLabel(at(20 * 60_000), today, t))).toBe(`Today, ${clock}`);
    expect(plain(whenLabel(at(24 * HOUR + 20 * 60_000), today, t))).toBe(`Yesterday, ${clock}`);
  });

  it("Explore shows the phone's day, its saint and its readings", async () => {
    await openAt("/");
    expect(screen.getByTestId("home-date").props.accessibilityLabel).toBe(`2. ${inWords}`);
    expect(dates("/today").at(-1)).toBe(today);
    expect(last("/today")!.tz).toBe(zone);
  });

  it("the Calendar opens on it, marks it, and is already on today", async () => {
    await openAt("/calendar");
    expect(dates("/today").at(-1)).toBe(today);
    expect(screen.getByTestId("day-date")).toHaveTextContent(inWords);
    const day = screen.getByTestId(`week-day-${today}`);
    expect(day.props.accessibilityLabel).toContain("Today");
    expect(day.props["aria-checked"] ?? day.props.accessibilityState?.checked).toBe(true);
    expect(screen.getAllByLabelText(/, Today$/)).toHaveLength(1);
    expect(screen.getByTestId("go-to-today").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    // From another day, Go to today goes to the phone's.
    await press(`week-day-${addDays(startOfWeek(today, 0), weekdayOf(today) === 0 ? 1 : 0)}`);
    await settle();
    await press("go-to-today");
    await settle();
    expect(screen.getByTestId("day-date")).toHaveTextContent(inWords);
  });

  it("the calendar sheet opens on its month and marks it", async () => {
    await openAt("/calendar");
    await press("choose-date");
    await settle();
    expect(within(screen.getByTestId("date-picker")).getByTestId(`day-${today}`)).toBeTruthy();
    expect(
      within(screen.getByTestId("date-picker")).getByLabelText(`${inWords}, Today`),
    ).toBeTruthy();
  });

  it("a new journal is dated with it", async () => {
    await openAt("/saved/journals/new");
    expect(screen.getByTestId("journal-date").props.accessibilityValue.text).toBe(inWords);
  });

  it("an Hour is today's, and so is the question whether the Hours are there", async () => {
    await openAt("/hours/evening");
    expect(last("/hours/evening")).toMatchObject({ date: today, tz: zone });
    resetHoursProbe();
    await act(async () => void (await probeHours()));
    expect(last("/hours/morning")).toMatchObject({ date: today, tz: zone });
  });

  it("the Rosary's mysteries are the day's", async () => {
    await openAt("/guides/how-to-pray-the-rosary");
    expect(last("/items/guide/how-to-pray-the-rosary")).toEqual({ weekday: weekdayOf(today) });
  });

  it("a weekly reminder is offered on this weekday, one every two weeks begins today", async () => {
    await openAt("/reminders/edit");
    await press("kind-rosary");
    await press("repeat-biweekly");
    await press("reminder-save");
    await settle();
    expect(useReminders.getState().items).toEqual([
      expect.objectContaining({
        repeat: { kind: "biweekly", weekday: weekdayOf(today), anchor: today },
      }),
    ]);
  });

  it("the age is counted, and the years of birth are offered, up to this year", async () => {
    const year = Number(today.slice(0, 4));
    expect(ageFrom(12, year - 13)).toBe(year === 2027 ? 12 : 12);
    expect(ageFrom(1, year)).toBe(year === 2027 ? null : 0);
    expect(ageFrom(1, year + 1)).toBeNull();
  });
});

describe("over midnight, with the page open", () => {
  // Half past eleven at night on 30 December.
  beforeEach(() => phoneIn("Pacific/Pago_Pago"));
  const BEFORE = "2026-12-30";
  const AFTER = "2026-12-31";
  /** The phone is put away at once, and taken up again `ms` later. */
  const awayFor = async (ms: number) => {
    jest.setSystemTime(Date.now() + ms);
    await comeBack();
    await settle();
  };

  it("today follows: at midnight itself, and after a flight within a minute", async () => {
    const { result } = await renderHook(() => useToday());
    await act(async () => jest.advanceTimersByTime(30 * 60_000 - 1));
    expect(result.current).toBe(BEFORE);
    await act(async () => jest.advanceTimersByTime(1));
    expect(result.current).toBe(AFTER);
    phoneIn("Pacific/Kiritimati");
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(result.current).toBe("2027-01-01");
  });

  it("nothing runs while the app is away, nor after the page is closed", async () => {
    const zone = jest.fn(() => [{ timeZone: "Pacific/Pago_Pago" }]);
    jest.requireMock("expo-localization").getCalendars = zone;
    /** How often the day is looked at in ten minutes. */
    const looks = async () => {
      zone.mockClear();
      await act(async () => jest.advanceTimersByTime(10 * 60_000));
      return zone.mock.calls.length;
    };
    const { result, unmount } = await renderHook(() => [useToday(), usePrayingDay()]);
    expect(await looks()).toBeGreaterThanOrEqual(20);
    await goAway();
    expect(await looks()).toBe(0);
    jest.setSystemTime(NOW + 24 * HOUR);
    await comeBack();
    expect(result.current).toEqual(["2026-12-31", "2026-12-31"]);
    expect(await looks()).toBeGreaterThanOrEqual(20);
    await act(async () => unmount());
    expect(await looks()).toBe(0);
  });

  it("a page that is prayed stays on its day until three, then is today's", () => {
    const at = (h: number, min = 0, day = 31) => new Date(Date.UTC(2026, 11, day, h + 11, min));
    expect(dayToPray(BEFORE, at(23, 59, 30))).toBe(BEFORE);
    expect(dayToPray(BEFORE, at(0))).toBe(BEFORE);
    expect(dayToPray(BEFORE, at(2, 59))).toBe(BEFORE);
    expect(dayToPray(BEFORE, at(3))).toBe(AFTER);
    // Opened after midnight it is today's already; a day that is not here yet is left at once.
    expect(dayToPray(AFTER, at(0, 10))).toBe(AFTER);
    expect(dayToPray("2027-01-01", at(1))).toBe(AFTER);
    expect(dayToPray("2026-12-29", at(1))).toBe(AFTER);
  });

  it("Explore moves on to the new day", async () => {
    await openAt("/");
    await settle(31 * 60_000);
    expect(screen.getByTestId("home-date").props.accessibilityLabel).toBe(
      "2. Thursday, December 31, 2026",
    );
    expect(dates("/today").at(-1)).toBe(AFTER);
  });

  it("the Calendar stays on the readings being read, marks the new day, and goes to it", async () => {
    await openAt("/calendar");
    asked.length = 0;
    quiet();
    await settle(31 * 60_000);
    expect(screen.getByTestId("day-date")).toHaveTextContent("Wednesday, December 30, 2026");
    expect(asked.filter((a) => a.path === "/today" && a.query.date !== AFTER)).toEqual([]);
    expect(screen.getByLabelText(/, Today$/).props.testID).toBe(`week-day-${AFTER}`);
    // What is today's only does not go from under the reader.
    expect(screen.getByTestId("day-hours")).toBeTruthy();
    expect([landedOn(), ...said()]).toEqual([undefined]);
    await press("go-to-today");
    await settle();
    expect(screen.getByTestId("day-date")).toHaveTextContent("Thursday, December 31, 2026");
    expect(screen.getByTestId("day-hours")).toBeTruthy();
  });

  it("the Calendar left open is today's in the morning; a day that was chosen stays", async () => {
    await openAt("/calendar");
    await awayFor(9 * HOUR);
    expect(screen.getByTestId("day-date")).toHaveTextContent("Thursday, December 31, 2026");
    await press("week-day-2026-12-28");
    await settle();
    await awayFor(24 * HOUR);
    expect(screen.getByTestId("day-date")).toHaveTextContent("Monday, December 28, 2026");
    expect(screen.getByLabelText(/, Today$/).props.testID).toBe("week-day-2027-01-01");
  });

  it("the Calendar opened on a day that a link asked for stays on it", async () => {
    await openAt("/calendar?date=2026-12-25");
    await awayFor(9 * HOUR);
    expect(screen.getByTestId("day-date")).toHaveTextContent("Friday, December 25, 2026");
  });

  it("Night Prayer keeps its day while it is prayed, and is the new day's in the morning", async () => {
    await openAt("/hours/night");
    await settle(40 * 60_000);
    await awayFor(5 * 60_000);
    expect(new Set(dates("/hours/night"))).toEqual(new Set([BEFORE]));
    await awayFor(8 * HOUR);
    expect(dates("/hours/night").at(-1)).toBe(AFTER);
  });

  it("the Rosary keeps its mysteries while it is prayed, and has the new day's in the morning", async () => {
    const weekdays = () =>
      asked.filter((a) => a.path.startsWith("/items/guide/")).map((a) => a.query.weekday);
    await openAt("/guides/how-to-pray-the-rosary");
    await settle(40 * 60_000);
    expect(new Set(weekdays())).toEqual(new Set([weekdayOf(BEFORE)]));
    await awayFor(8 * HOUR);
    expect(weekdays().at(-1)).toBe(weekdayOf(AFTER));
  });
});

describe("the rule that keeps it so", () => {
  type Part = { files?: string[]; rules?: Record<string, unknown> };
  // The rule as `npm run lint` has it for the app's own code.
  const rule = (jest.requireActual("../eslint.config.js") as Part[])
    .flat()
    .find((part) => part.rules?.["no-restricted-syntax"]);
  const refused = (code: string) =>
    new Linter().verify(code, {
      rules: { "no-restricted-syntax": rule!.rules!["no-restricted-syntax"] as Linter.RuleEntry },
    }).length;

  it("is for all of the app's code", () => {
    expect(rule!.files).toEqual(
      ["app", "src", "modules"].map((folder) => `${folder}/**/*.{ts,tsx}`),
    );
  });

  it.each([
    "new Date().getDate()",
    "new Date().getDay()",
    "at.getHours()",
    "at.setDate(1)",
    "new Date(2026, 11, 12)",
    'at.toLocaleDateString("en")',
    'at.toLocaleTimeString("en")',
    'new Intl.DateTimeFormat("en").format(at)',
  ])("%s is refused", (code) => expect(refused(`${code};`)).toBe(1));

  it.each([
    "new Date()",
    "new Date(1)",
    "new Date(Date.UTC(2026, 1, 1)).getUTCDay()",
    'n.toLocaleString("en")',
  ])("%s is not", (code) => expect(refused(`${code};`)).toBe(0));
});
