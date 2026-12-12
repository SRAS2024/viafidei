/**
 * The prayer streak's rule (1.4, design D6; src/streak/days.ts). The first seven groups are the
 * 32 cases checked when the rule was designed; the rest are the zones, the calendar's turns and
 * the long streaks it has to hold in.
 */
import { addDays, at, civil, daysFrom } from "@/reminders/model";
import {
  cleanDays,
  datesToRecord,
  isPrayerDay,
  LOOK_MS,
  nextMidnight,
  STREAK_SHOWN_FROM,
  streakOf,
  untilNextLook,
} from "@/streak/days";

const MINUTE = 60_000;
const HOUR = 3_600_000;

/** What the phone keeps of it: the days, and the zone it last recorded a prayer in. */
type Kept = { days: string[]; lastZone: string | null; added: string[] };
const FRESH: Kept = { days: [], lastZone: null, added: [] };

const dateIn = (t: number, zone: string) => civil(new Date(t), zone);
const time = (date: string, h: number, m: number, zone: string) => at(date, h, m, zone).getTime();

/** A prayer prayed at the moment `t` with the phone in `zone` (begun at `startedAt`, if said). */
function pray(s: Kept, t: number, zone: string, startedAt?: number): Kept {
  const today = dateIn(t, zone);
  const there = s.lastZone ? dateIn(t, s.lastZone) : today;
  const started = startedAt === undefined ? null : dateIn(startedAt, zone);
  const added = datesToRecord(s.days, today, there, started);
  return { days: cleanDays([...s.days, ...added]), lastZone: zone, added };
}
const prayOn = (s: Kept, date: string, h: number, m: number, zone: string) =>
  pray(s, time(date, h, m, zone), zone);

/** The streak as Profile works it out at the moment `t` with the phone in `zone`. */
function shown(s: Kept, t: number, zone: string): number {
  return streakOf(s.days, dateIn(t, zone), s.lastZone ? dateIn(t, s.lastZone) : undefined);
}

const NY = "America/New_York";
const LA = "America/Los_Angeles";
const SYD = "Australia/Sydney";

describe("the cases the rule was checked with", () => {
  it("1: two days in a row, to 11:59 PM of the next day, to the second", () => {
    let s = prayOn(FRESH, "2026-12-14", 21, 0, NY);
    // One day is below what Profile shows.
    expect(shown(s, time("2026-12-14", 21, 5, NY), NY)).toBe(1);
    expect(STREAK_SHOWN_FROM).toBe(2);
    s = prayOn(s, "2026-12-15", 6, 0, NY);
    expect(shown(s, time("2026-12-15", 6, 1, NY), NY)).toBe(2);
    expect(shown(s, time("2026-12-16", 23, 59, NY) + 59_000, NY)).toBe(2);
    expect(shown(s, time("2026-12-17", 0, 0, NY), NY)).toBe(0);
    // Twice in one day counts once.
    s = prayOn(s, "2026-12-15", 23, 0, NY);
    expect(shown(s, time("2026-12-15", 23, 1, NY), NY)).toBe(2);
  });

  it.each([
    ["a day of 23 hours", NY, "2027-03-13"],
    ["a day of 25 hours", NY, "2026-10-31"],
    ["a clock moved forward at midnight", "America/Santiago", "2026-09-05"],
    ["a clock moved forward at midnight", "Africa/Cairo", "2026-04-23"],
  ])("2: %s (%s) neither shortens nor stretches it", (_what, zone, first) => {
    const second = addDays(first, 1);
    const third = addDays(first, 2);
    let s = prayOn(FRESH, first, 12, 0, zone);
    s = prayOn(s, second, 12, 0, zone);
    expect(shown(s, time(third, 23, 59, zone) + 59_000, zone)).toBe(2);
    expect(shown(s, time(addDays(third, 1), 1, 0, zone), zone)).toBe(0);
  });

  it("3: Los Angeles Monday night to Sydney Wednesday morning: Tuesday is not missed", () => {
    let s = prayOn(FRESH, "2026-12-13", 20, 0, LA);
    s = prayOn(s, "2026-12-14", 20, 0, LA);
    const land = time("2026-12-14", 22, 30, LA) + 15 * HOUR;
    expect(dateIn(land, SYD)).toBe("2026-12-16");
    expect(shown(s, land, SYD)).toBe(2);
    const there = pray(s, land + HOUR, SYD);
    expect(there.added).toEqual(["2026-12-16", "2026-12-15"]);
    expect(shown(there, land + HOUR, SYD)).toBe(4);
    // Not prayed there, it lives to 11:59 PM Tuesday in Los Angeles.
    const last = time("2026-12-15", 23, 59, LA);
    expect([shown(s, last, SYD), shown(s, last + 61_000, SYD)]).toEqual([2, 0]);
  });

  it("4: Sydney to Los Angeles, where a date is lived twice: three stays three", () => {
    let s = FRESH;
    for (const d of ["2026-12-14", "2026-12-15", "2026-12-16"]) s = prayOn(s, d, 9, 0, SYD);
    const land = time("2026-12-16", 11, 0, SYD) + 13.5 * HOUR;
    expect(dateIn(land, LA)).toBe("2026-12-16");
    expect(shown(s, land, LA)).toBe(3);
    // The same moment seen from a zone a day behind.
    const early = time("2026-12-16", 10, 0, SYD) + 1;
    expect([dateIn(early, LA), shown(s, early, LA)]).toEqual(["2026-12-15", 3]);
    const again = pray(s, early, LA);
    expect([again.added, shown(again, early, LA)]).toEqual([["2026-12-15"], 3]);
  });

  it("5: Los Angeles Sunday morning to Tokyo Tuesday afternoon, Monday night at home", () => {
    const tokyo = "Asia/Tokyo";
    let s = prayOn(FRESH, "2026-12-12", 9, 0, LA);
    s = prayOn(s, "2026-12-13", 9, 0, LA);
    const land = time("2026-12-15", 15, 0, tokyo);
    expect(dateIn(land, LA)).toBe("2026-12-14");
    expect(shown(s, land, tokyo)).toBe(2);
    const there = pray(s, land, tokyo);
    expect([there.added, shown(there, land, tokyo)]).toEqual([["2026-12-15", "2026-12-14"], 4]);
  });

  it("6: a clock ten days ahead never counts; put right, the streak goes on", () => {
    let s = prayOn(FRESH, "2026-12-14", 9, 0, NY);
    s = prayOn(s, "2026-12-15", 9, 0, NY);
    s = prayOn(s, "2026-12-25", 9, 0, NY);
    expect(shown(s, time("2026-12-16", 9, 0, NY), NY)).toBe(2);
  });

  it.each([
    [NY, "2026-12-14"],
    ["America/Santiago", "2026-09-05"],
    ["America/Santiago", "2027-04-03"],
    ["America/Havana", "2027-03-13"],
    ["Africa/Cairo", "2026-04-23"],
    ["Asia/Beirut", "2027-03-27"],
  ])("7: the next midnight in %s after %s is found within a minute", (zone, date) => {
    const now = time(date, 22, 0, zone);
    let found = nextMidnight(now, zone);
    while (dateIn(found, zone) === date) found = nextMidnight(found, zone);
    let first = now;
    while (dateIn(first, zone) === date) first += 1000;
    expect(Math.abs(found - first)).toBeLessThanOrEqual(MINUTE);
  });
});

/** One zone of every offset there is, and of every way clocks change (or do not). */
const ZONES = [
  "Pacific/Pago_Pago", // -11
  "Pacific/Honolulu", // -10
  "Pacific/Marquesas", // -9:30
  "America/Anchorage",
  LA,
  "America/Phoenix", // no change in Arizona
  "America/Denver",
  "America/Mexico_City",
  "America/Chicago",
  "America/Havana", // changes at midnight
  NY,
  "America/Santiago", // changes at midnight, in the southern summer
  "America/Halifax",
  "America/St_Johns", // -3:30
  "America/Sao_Paulo",
  "America/Noronha",
  "Atlantic/Azores",
  "Atlantic/Reykjavik",
  "Europe/London",
  "Europe/Dublin",
  "Africa/Casablanca", // changes around Ramadan
  "Europe/Rome",
  "Africa/Lagos",
  "Europe/Warsaw",
  "Africa/Cairo", // changes at midnight
  "Asia/Beirut", // changes at midnight
  "Asia/Jerusalem",
  "Europe/Moscow",
  "Africa/Nairobi",
  "Asia/Tehran", // +3:30
  "Asia/Dubai",
  "Asia/Kabul", // +4:30
  "Asia/Karachi",
  "Asia/Kolkata", // +5:30
  "Asia/Kathmandu", // +5:45
  "Asia/Dhaka",
  "Asia/Yangon", // +6:30
  "Asia/Ho_Chi_Minh",
  "Asia/Manila",
  "Asia/Shanghai",
  "Australia/Eucla", // +8:45
  "Asia/Seoul",
  "Australia/Darwin", // +9:30
  "Australia/Adelaide",
  SYD,
  "Australia/Lord_Howe", // half an hour of summer time
  "Pacific/Noumea",
  "Pacific/Auckland",
  "Pacific/Chatham", // +12:45
  "Pacific/Apia", // +13
  "Pacific/Kiritimati", // +14
];

describe("every time zone family", () => {
  it.each(ZONES)("%s: alive to the last second of the next day, over at its midnight", (zone) => {
    for (const first of ["2026-12-30", "2027-06-29"]) {
      const second = addDays(first, 1);
      const third = addDays(first, 2);
      // From the first second of one day to the last second of the next.
      let s = prayOn(FRESH, first, 0, 0, zone);
      s = pray(s, time(second, 23, 59, zone) + 59_999, zone);
      expect(s.days).toEqual([second, first]);
      const midnight = time(addDays(third, 1), 0, 0, zone);
      expect(shown(s, midnight - 1, zone)).toBe(2);
      expect(shown(s, midnight, zone)).toBe(0);
    }
  });

  it.each(ZONES)("%s: a year of prayer at noon never breaks", (zone) => {
    let s = FRESH;
    let date = "2026-03-01";
    for (let i = 1; i <= 366; i++, date = addDays(date, 1)) {
      s = prayOn(s, date, 12, 0, zone);
      expect(s.added).toEqual([date]);
      if (shown(s, time(date, 12, 0, zone), zone) !== i) throw new Error(`${zone} ${date}: ${i}`);
    }
    expect(shown(s, time(addDays(date, -1), 12, 0, zone), zone)).toBe(366);
  });

  it("the days that have 23, 25, 23½ and 24½ hours are one day each", () => {
    const hours = (zone: string, date: string) =>
      (time(addDays(date, 1), 12, 0, zone) - time(date, 12, 0, zone)) / HOUR;
    const turns: [string, string, number][] = [
      [NY, "2027-03-13", 23],
      [NY, "2026-10-31", 25],
      ["Australia/Lord_Howe", "2026-10-03", 23.5],
      ["Australia/Lord_Howe", "2027-04-03", 24.5],
    ];
    for (const [zone, before, length] of turns) {
      expect([zone, hours(zone, before)]).toEqual([zone, length]);
      let s = prayOn(FRESH, addDays(before, -1), 23, 59, zone);
      s = prayOn(s, before, 0, 0, zone);
      s = prayOn(s, addDays(before, 1), 23, 59, zone);
      expect(shown(s, time(addDays(before, 2), 23, 59, zone), zone)).toBe(3);
      expect(shown(s, time(addDays(before, 3), 1, 0, zone), zone)).toBe(0);
    }
  });
});

describe("over the date line", () => {
  it("to Sydney and back to Los Angeles, praying every day, nothing is lost or counted twice", () => {
    let s = prayOn(FRESH, "2026-12-13", 20, 0, LA);
    s = prayOn(s, "2026-12-14", 20, 0, LA);
    s = prayOn(s, "2026-12-16", 9, 0, SYD); // the 15th was skipped in the air
    s = prayOn(s, "2026-12-17", 9, 0, SYD);
    expect(shown(s, time("2026-12-17", 10, 0, SYD), SYD)).toBe(5);
    s = prayOn(s, "2026-12-17", 8, 0, LA); // the 17th again
    expect(s.days).toEqual(["2026-12-17", "2026-12-16", "2026-12-15", "2026-12-14", "2026-12-13"]);
    expect(shown(s, time("2026-12-17", 9, 0, LA), LA)).toBe(5);
    s = prayOn(s, "2026-12-18", 8, 0, LA);
    expect(shown(s, time("2026-12-18", 9, 0, LA), LA)).toBe(6);
  });

  it("a day really missed at home is not filled in by the flight", () => {
    let s = prayOn(FRESH, "2026-12-12", 20, 0, LA);
    s = prayOn(s, "2026-12-13", 20, 0, LA);
    // It is already the 15th at home: the 14th went by without a prayer.
    const land = time("2026-12-15", 9, 0, LA);
    expect(dateIn(land, SYD)).toBe("2026-12-16");
    expect(shown(s, land, SYD)).toBe(0);
    const there = pray(s, land, SYD);
    expect(there.added).toEqual(["2026-12-16"]);
    expect(shown(there, land, SYD)).toBe(1);
  });

  it("the first prayer ever, made just after the flight, starts at one", () => {
    const s = prayOn(FRESH, "2026-12-16", 9, 0, SYD);
    expect(s.added).toEqual(["2026-12-16"]);
    expect(shown(s, time("2026-12-16", 10, 0, SYD), SYD)).toBe(1);
  });

  it("between the two zones furthest apart (25 hours) a living streak still goes on", () => {
    const pago = "Pacific/Pago_Pago";
    const kiritimati = "Pacific/Kiritimati";
    let s = prayOn(FRESH, "2026-12-14", 9, 0, pago);
    s = prayOn(s, "2026-12-15", 9, 0, pago);
    const land = time("2026-12-16", 23, 30, pago);
    expect(dateIn(land, kiritimati)).toBe("2026-12-18");
    expect(shown(s, land, kiritimati)).toBe(2);
    const there = pray(s, land, kiritimati);
    expect(there.added).toEqual(["2026-12-18", "2026-12-17", "2026-12-16"]);
    expect(shown(there, land, kiritimati)).toBe(5);
    // And back: what was prayed there is not taken for a wrong clock.
    expect(shown(there, land + MINUTE, pago)).toBe(5);
  });

  it("travelling anywhere, a streak prayed before its end never gets shorter by praying", () => {
    // A fixed sequence (a small generator), so a failure can be read again.
    let seed = 20261212;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let journey = 0; journey < 40; journey++) {
      let zone = ZONES[Math.floor(random() * ZONES.length)]!;
      let t = time("2026-01-01", 12, 0, zone) + Math.floor(random() * 300) * 24 * HOUR;
      let s = pray(FRESH, t, zone);
      for (let i = 0; i < 60; i++) {
        const was = shown(s, t, zone);
        const next = t + Math.floor((2 + random() * 24) * HOUR);
        const to = random() < 0.4 ? ZONES[Math.floor(random() * ZONES.length)]! : zone;
        const alive = shown(s, next, to);
        const prayed = pray(s, next, to);
        const now = shown(prayed, next, to);
        if (alive > 0 && now < Math.max(was, alive)) {
          throw new Error(`${zone} → ${to} at ${new Date(next).toISOString()}: ${was}, ${now}`);
        }
        if (alive > 0) expect(now).toBeGreaterThanOrEqual(was);
        expect(now).toBeGreaterThanOrEqual(1);
        s = prayed;
        t = next;
        zone = to;
      }
    }
  });
});

describe("a prayer that began the day before", () => {
  it("counts both days: a Rosary from 11:50 PM to 12:10 AM", () => {
    let s = prayOn(FRESH, "2026-12-13", 9, 0, NY);
    const began = time("2026-12-14", 23, 50, NY);
    s = pray(s, began + 20 * MINUTE, NY, began);
    expect(s.added).toEqual(["2026-12-15", "2026-12-14"]);
    expect(shown(s, began + 21 * MINUTE, NY)).toBe(3);
  });

  it("counts only the day it ended when it began the same day, or two days before", () => {
    const end = time("2026-12-15", 9, 0, NY);
    expect(pray(FRESH, end, NY, end - 20 * MINUTE).added).toEqual(["2026-12-15"]);
    expect(pray(FRESH, end, NY, end - 48 * HOUR).added).toEqual(["2026-12-15"]);
  });
});

describe("the calendar's turns", () => {
  it.each([
    ["a month", "2026-04-28"],
    ["a year", "2026-12-29"],
    ["the end of February", "2027-02-26"],
    ["a leap day", "2028-02-26"],
  ])("%s does not break it", (_what, first) => {
    let s = FRESH;
    for (let i = 0; i < 6; i++) s = prayOn(s, addDays(first, i), 7, 0, "Europe/Rome");
    expect(shown(s, time(addDays(first, 6), 23, 0, "Europe/Rome"), "Europe/Rome")).toBe(6);
  });

  it("29 February is a day of its own: without it the run ends", () => {
    expect(streakOf(["2028-03-01", "2028-02-28", "2028-02-27"], "2028-03-01")).toBe(1);
    expect(streakOf(["2028-03-01", "2028-02-29", "2028-02-28"], "2028-03-01")).toBe(3);
    expect(streakOf(["2027-03-01", "2027-02-28"], "2027-03-01")).toBe(2);
  });
});

describe("what counts and what does not", () => {
  it("counts back to the first gap, whatever the order the days come in", () => {
    expect(streakOf(["2026-12-10", "2026-12-12", "2026-12-08", "2026-12-11"], "2026-12-12")).toBe(
      3,
    );
    expect(streakOf(["2026-12-10", "2026-12-09"], "2026-12-11")).toBe(2);
    expect(streakOf(["2026-12-10", "2026-12-09"], "2026-12-12")).toBe(0);
    expect(streakOf([], "2026-12-12")).toBe(0);
  });

  it("a day later than tomorrow is ignored; tomorrow's (prayed east of here) counts", () => {
    expect(streakOf(["2026-12-13", "2026-12-12"], "2026-12-12")).toBe(2);
    expect(streakOf(["2026-12-14", "2026-12-12"], "2026-12-12")).toBe(1);
    expect(streakOf(["2026-12-14"], "2026-12-12")).toBe(0);
    // A clock a year behind records a day long past: it neither counts nor breaks the run.
    expect(streakOf(["2026-12-12", "2026-12-11", "2025-12-12"], "2026-12-12")).toBe(2);
  });

  it("ten years of prayer are counted, and quickly", () => {
    const days: string[] = [];
    for (let i = 0, d = "2026-12-12"; i < 3653; i++, d = addDays(d, -1)) days.push(d);
    expect(days[days.length - 1]).toBe("2016-12-12");
    const began = performance.now();
    expect(streakOf(days, "2026-12-12")).toBe(3653);
    expect(streakOf(days, "2026-12-13")).toBe(3653);
    expect(streakOf(days, "2026-12-14")).toBe(0);
    expect(performance.now() - began).toBeLessThan(500);
    expect(daysFrom("2016-12-12", "2026-12-12")).toBe(3652);
  });
});

describe("the days that can be kept", () => {
  it("only real dates of the calendar's years, each once, newest first", () => {
    expect(
      cleanDays([
        "2026-12-10",
        "2026-12-12",
        "2026-12-10",
        "2026-02-30",
        "2026-13-01",
        "2026-12-1",
        "1969-12-31",
        "2100-01-01",
        " 2026-12-11",
        20261211,
        null,
        { date: "2026-12-11" },
        "2028-02-29",
        "2027-02-29",
      ]),
    ).toEqual(["2028-02-29", "2026-12-12", "2026-12-10"]);
    for (const none of [undefined, null, "2026-12-12", {}, 7]) expect(cleanDays(none)).toEqual([]);
    expect(isPrayerDay("1970-01-01")).toBe(true);
    expect(isPrayerDay("2099-12-31")).toBe(true);
  });
});

describe("when the date is looked at again", () => {
  it("at the nearest midnight of the two zones, at most a minute away, never at once", () => {
    const late = time("2026-12-14", 23, 59, NY);
    expect(untilNextLook(late + 20_000, [NY])).toBe(40_000);
    expect(untilNextLook(time("2026-12-14", 12, 0, NY), [NY])).toBe(LOOK_MS);
    // The zone of the last prayer turns first.
    const inLondon = time("2026-12-15", 4, 59, "Europe/London") + 30_000; // 11:59:30 PM in New York
    expect(untilNextLook(inLondon, ["Europe/London", NY])).toBe(30_000);
    expect(untilNextLook(late + 59_999, [NY])).toBe(250);
  });

  it("a midnight that the clock skips is a moment that comes, not one that has passed", () => {
    // Beirut, 28 March 2027: 00:00 is 01:00.
    const now = time("2027-03-27", 23, 30, "Asia/Beirut");
    const look = nextMidnight(now, "Asia/Beirut");
    expect(look).toBeGreaterThan(now);
    expect(look - now).toBeLessThanOrEqual(HOUR);
  });
});
