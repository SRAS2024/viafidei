import {
  addDays,
  at,
  CHAPLET_PATH,
  civil,
  comesRound,
  comingTimes,
  DAILY_ITEM_TYPES,
  guideOfKind,
  hasEnded,
  isDailyItemType,
  novenaEnd,
  NOVENA_DAYS,
  pathFor,
  planSchedule,
  prayedItemType,
  readingsNeedRefresh,
  ROSARY_PATH,
  weekFrom,
  withoutEnd,
  type Reminder,
} from "@/reminders/model";
import { dayState } from "@/reminders/today";
import { dailyReminder, isNovenaTarget } from "@/components/ItemActions";
import { firedBetween } from "@/inbox/feed";
import { cleanReminders, hourReminders } from "@/store/reminders";
import { formatTime } from "@/components/TimeStepper";
import { translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { routeForIncoming } from "@/routes/links";
import { askPermission, zoneMoved } from "@/reminders/scheduler";

const base = (over: Partial<Reminder>): Reminder => ({
  id: "a",
  kind: "general",
  enabled: true,
  hour: 8,
  minute: 0,
  repeat: { kind: "daily" },
  ...over,
});
const now = new Date(2026, 10, 28, 9, 0); // Saturday 28 November 2026, 9:00 local

describe("what the system is given (its limits: reminder-schedule.test.ts)", () => {
  it("daily and weekly are one repeating request each; weekday 1 = Sunday", () => {
    const plan = planSchedule(
      [base({ id: "d" }), base({ id: "w", repeat: { kind: "weekly", weekday: 0 } })],
      { enabled: false, days: [] },
      now,
    );
    expect(plan.map((p) => p.trigger)).toEqual([
      { type: "daily", hour: 8, minute: 0 },
      { type: "weekly", weekday: 1, hour: 8, minute: 0 },
    ]);
  });

  it("every two weeks keeps its fortnight from the anchor, future dates only", () => {
    const r = base({ repeat: { kind: "biweekly", weekday: 5, anchor: "2026-11-20" }, hour: 18 });
    const dates = comingTimes(r, now, 40);
    expect(dates.map((d) => d.date)).toEqual(["2026-12-04", "2026-12-18", "2027-01-01"]);
    expect(dates.map((d) => new Date(d.at).getHours())).toEqual([18, 18, 18]);
    // From its last minute on, today's is past.
    expect(comingTimes(r, new Date(2026, 11, 4, 18, 0), 14).map((d) => d.date)).toEqual([
      "2026-12-18",
    ]);
  });

  it("the reading days are dated 8:00 a.m. local, past ones skipped", () => {
    const plan = planSchedule(
      hourReminders().map((h) => ({ ...h, enabled: true })),
      { enabled: true, days: [] },
      now,
    );
    const readings = plan.filter((p) => p.kind === "readings");
    expect(readings[0]!.date).toBe("2026-11-29"); // today's 8:00 has passed
    expect(new Date((readings[0]!.trigger as { at: number }).at).getHours()).toBe(8);
    // 1.2: the day's readings open on the calendar (as a session in My Content).
    expect(readings.every((p) => p.url === "/calendar")).toBe(true);
    expect(plan.filter((p) => p.kind === "hour")).toHaveLength(7);
  });

  it("off reminders and an off reading switch schedule nothing", () => {
    expect(
      planSchedule(
        [base({ enabled: false })],
        { enabled: false, days: [{ date: "2026-11-29", celebration: null }] },
        now,
      ),
    ).toEqual([]);
  });
});

describe("a novena is prayed for nine days, then its reminder ends (F47)", () => {
  const novena = {
    kind: "prayer" as const,
    type: "novena" as const,
    slug: "st-jude",
    title: "St. Jude",
  };

  it("Pray this novena: nine days, today the first; any other prayer never ends", () => {
    expect(isNovenaTarget(novena)).toBe(true);
    const r = dailyReminder(novena, [], now.getTime(), "2026-11-28");
    expect(r.until).toBe("2026-12-06");
    expect(NOVENA_DAYS).toBe(9);
    expect(novenaEnd("2026-11-28")).toBe("2026-12-06");
    const prayer = dailyReminder({ ...novena, type: "prayer" }, [], now.getTime(), "2026-11-28");
    expect(prayer.until).toBeUndefined();
    expect(withoutEnd(r).until).toBeUndefined();
  });

  it("each remaining day is one dated request; the 8:00 already past today is not scheduled", () => {
    const r = base({ id: "nov", kind: "prayer", until: "2026-12-06" });
    const plan = planSchedule([r], { enabled: false, days: [] }, now);
    // Begun today at 9:00: today's 8:00 has passed, so the eight days after it.
    expect(plan.map((p) => p.id)).toEqual(
      Array.from({ length: 8 }, (_, i) => `r:nov:${addDays("2026-11-29", i)}`),
    );
    expect(plan.every((p) => p.trigger.type === "date")).toBe(true);
    // Once the nine days are over nothing is scheduled.
    expect(planSchedule([r], { enabled: false, days: [] }, new Date(2026, 11, 6, 9, 0))).toEqual(
      [],
    );
  });

  it("it comes round until its last day, then says it ended", () => {
    const r = base({ until: "2026-12-06" });
    expect(comesRound(r, "2026-12-06")).toBe(true);
    expect(comesRound(r, "2026-12-07")).toBe(false);
    expect(hasEnded(r, "2026-12-06")).toBe(false);
    expect(hasEnded(r, "2026-12-07")).toBe(true);
    expect(dayState(r, false, "2026-12-06")).toEqual({ kind: "due", hour: 8, minute: 0 });
    expect(dayState(r, false, "2026-12-07")).toEqual({ kind: "ended", date: "2026-12-06" });
    expect(dayState(r, true, "2026-12-06")).toEqual({ kind: "done" });
  });

  it("the bell lists its days by their dated ids, and none after the last", () => {
    const r = base({ id: "nov", kind: "prayer", until: "2026-11-29" });
    const fired = firedBetween(
      [r],
      { enabled: false, days: [] },
      new Date(2026, 10, 27, 12, 0).getTime(),
      new Date(2026, 10, 30, 12, 0).getTime(),
    );
    expect(fired.map((f) => f.requestId)).toEqual(["r:nov:2026-11-29", "r:nov:2026-11-28"]);
  });

  it("a stored end is kept only as a civil date", () => {
    const kept = cleanReminders({ items: [base({ id: "n1", until: "2026-12-06" })] });
    expect(kept.find((r) => r.id === "n1")?.until).toBe("2026-12-06");
    const junk = cleanReminders({
      items: [{ ...base({ id: "n2" }), until: "next week" } as unknown as Reminder],
    });
    expect(junk.find((r) => r.id === "n2")).toBeDefined();
    expect(junk.find((r) => r.id === "n2")?.until).toBeUndefined();
  });
});

describe("a tap opens the exact screen", () => {
  it("each kind has its path, and the link check lets them through", () => {
    expect(pathFor(base({ kind: "rosary" }))).toBe("/guides/how-to-pray-the-rosary");
    expect(pathFor(base({ kind: "chaplet" }))).toBe("/guides/how-to-pray-the-divine-mercy-chaplet");
    expect(
      pathFor(
        base({ kind: "prayer", prayer: { type: "prayer", slug: "memorare", title: "Memorare" } }),
      ),
    ).toBe("/prayers/memorare");
    expect(pathFor(base({ kind: "hour", hourKey: "evening" }))).toBe("/hours/evening");
    expect(routeForIncoming("/hours/evening")).toBe("/hours/evening");
    // 1.2: a novena or a devotion prayed each day opens its own page, and the link check lets
    // it through; an item reminder of 1.1 (or of no known type) opens a prayer's page.
    const item = (type: string, slug: string) =>
      base({ kind: "prayer", prayer: { type, slug, title: "T" } });
    expect(pathFor(item("novena", "divine-mercy-novena"))).toBe("/novenas/divine-mercy-novena");
    expect(pathFor(item("devotion", "first-saturdays"))).toBe("/devotions/first-saturdays");
    expect(routeForIncoming("/novenas/divine-mercy-novena")).toBe("/novenas/divine-mercy-novena");
    expect(routeForIncoming("/devotions/first-saturdays")).toBe("/devotions/first-saturdays");
    expect(pathFor(item("no-such-type", "memorare"))).toBe("/prayers/memorare");
    expect(pathFor(item("", "memorare"))).toBe("/prayers/memorare");
    expect(routeForIncoming("/hours/vespers-bogus")).toBe("/");
    // 1.1's Reminders page is My Content since 1.2 (F50).
    expect(routeForIncoming("/reminders")).toBe("/my-content");
    expect(routeForIncoming("https://etviafidei.com/reminders")).toBe("/my-content");
  });
});

describe("stored reminders", () => {
  it("however many there are, all of them are read back", () => {
    const items = Array.from({ length: 300 }, (_, i) => base({ id: `r${i}`, minute: i % 60 }));
    expect(cleanReminders({ items }).filter((r) => r.kind !== "hour")).toEqual(items);
  });
  it("keeps well-formed ones, always the seven Hours, drops junk", () => {
    const out = cleanReminders({
      items: [
        base({ id: "ok" }),
        { ...base({ id: "bad" }), hour: 25 },
        { ...base({ id: "p" }), kind: "prayer" },
        { ...hourReminders()[1]!, enabled: true, hour: 6, minute: 30 },
      ],
    });
    expect(out.filter((r) => r.kind === "hour")).toHaveLength(7);
    expect(out.find((r) => r.hourKey === "morning")).toMatchObject({
      enabled: true,
      hour: 6,
      minute: 30,
    });
    expect(out.map((r) => r.id)).toContain("ok");
    expect(out.map((r) => r.id)).not.toContain("bad");
    expect(out.map((r) => r.id)).not.toContain("p");
  });
  it("1.1's prayer reminders stay as they were; 1.2's novenas and devotions keep their type", () => {
    const v11 = base({
      id: "v11",
      kind: "prayer",
      prayer: { type: "prayer", slug: "memorare", title: "Memorare" },
    });
    const novena = base({
      id: "nov",
      kind: "prayer",
      notify: false,
      prayer: { type: "novena", slug: "divine-mercy-novena", title: "Divine Mercy Novena" },
    });
    const devotion = base({
      id: "dev",
      kind: "prayer",
      prayer: { type: "devotion", slug: "first-saturdays", title: "First Saturdays" },
    });
    const noType = {
      ...base({ id: "old", kind: "prayer" }),
      prayer: { slug: "angelus", title: "The Angelus" },
    };
    const unknown = base({
      id: "odd",
      kind: "prayer",
      prayer: { type: "pilgrimage", slug: "lourdes", title: "Lourdes" },
    });
    const out = cleanReminders({ items: [v11, novena, devotion, noType, unknown] });
    const byId = (id: string) => out.find((r) => r.id === id);
    // The 1.1 reminder is unchanged, field for field.
    expect(byId("v11")).toEqual(v11);
    expect(byId("nov")).toEqual(novena);
    expect(byId("dev")).toEqual(devotion);
    // No type, or one with no page: kept, as a prayer (1.1 wrote only prayers).
    expect(byId("old")?.prayer).toEqual({ type: "prayer", slug: "angelus", title: "The Angelus" });
    expect(byId("odd")?.prayer?.type).toBe("prayer");
    expect(pathFor(byId("nov")!)).toBe("/novenas/divine-mercy-novena");
    // Stored and read again: the same.
    expect(cleanReminders({ items: out })).toEqual(out);
  });

  it("Pray this daily is for prayers, novenas, devotions, guides and practices (1.3); any item type with a page is kept", () => {
    expect(DAILY_ITEM_TYPES).toEqual([
      "prayer",
      "novena",
      "devotion",
      "guide",
      "spiritual-practice",
    ]);
    expect(isDailyItemType("novena")).toBe(true);
    // The owner's example: the Examination of Conscience prayed each night or week.
    expect(isDailyItemType("guide")).toBe(true);
    expect(isDailyItemType("spiritual-practice")).toBe(true);
    expect(isDailyItemType("saint")).toBe(false);
    expect(isDailyItemType("sacrament")).toBe(false);
    // The Rosary's and the Chaplet's guides are prayed as reminders of their own kinds.
    expect(guideOfKind("rosary")).toBe("how-to-pray-the-rosary");
    expect(guideOfKind("chaplet")).toBe("how-to-pray-the-divine-mercy-chaplet");
    expect(guideOfKind("prayer")).toBeNull();
    expect(ROSARY_PATH).toBe("/guides/how-to-pray-the-rosary");
    expect(CHAPLET_PATH).toBe("/guides/how-to-pray-the-divine-mercy-chaplet");
    expect(isDailyItemType(undefined)).toBe(false);
    expect(prayedItemType("devotion")).toBe("devotion");
    expect(prayedItemType("guide")).toBe("guide");
    expect(prayedItemType("history-event")).toBe("prayer");
    expect(prayedItemType(42)).toBe("prayer");
  });

  it("the week is fetched again each day, and once more that day only when days are few", () => {
    const days = weekFrom("2026-11-28").map((date) => ({ date, celebration: null }));
    expect(readingsNeedRefresh(days, "2026-11-28")).toBe(false);
    // Whoever goes away for a week has all its days with them.
    expect(readingsNeedRefresh(days, "2026-11-29")).toBe(true);
    expect(readingsNeedRefresh(days, "2026-11-29", true)).toBe(false);
    expect(readingsNeedRefresh(days, "2026-12-02", true)).toBe(false);
    expect(readingsNeedRefresh(days, "2026-12-03", true)).toBe(true);
    expect(readingsNeedRefresh([], "2026-11-28", true)).toBe(true);
  });
  it("times read in the person's language", () => {
    expect(formatTime(8, 0, "en")).toMatch(/^8:00\sAM$/);
    expect(formatTime(18, 5, "de")).toBe("18:05");
    // Latin has no clock of its own: the Holy See's 24 hours, never the phone's or English's.
    expect(formatTime(20, 0, "la")).toBe("20:00");
  });
  it("the reading reminder's time is the screen's own clock in every language, never written into the words", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const detail = translate(locale, "reminders.readings.detail", { time: "{T}" });
      expect(detail).toContain("{T}");
      // No other time of day in the sentence ("8:00 a.m.", "8 h", "8h", "8시", "octava").
      expect(detail.replace("{T}", "")).not.toMatch(/\d|octava|오전|上午|n\.u\.|sáng/);
    }
  });
});

describe("a new time zone", () => {
  it("is a move only when the schedule was made in another zone", () => {
    expect(zoneMoved(null, "America/New_York")).toBe(false); // first schedule
    expect(zoneMoved("America/New_York", "America/New_York")).toBe(false);
    expect(zoneMoved("America/New_York", "Europe/Rome")).toBe(true);
  });
});

describe("the Android channel", () => {
  it("is created at DEFAULT importance in expo's numbering (3 would be MIN: silent and collapsed)", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Platform } = require("react-native") as typeof import("react-native");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const N = require("expo-notifications") as {
      setNotificationChannelAsync: jest.Mock;
      getPermissionsAsync: jest.Mock;
    };
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    try {
      N.setNotificationChannelAsync.mockClear();
      N.getPermissionsAsync.mockResolvedValueOnce({ granted: false });
      await askPermission();
      expect(N.setNotificationChannelAsync).toHaveBeenCalledWith(
        "reminders",
        expect.objectContaining({ importance: 5 }),
      );
    } finally {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });
});

describe("times are worked out in the phone's zone by name", () => {
  // Hermes keeps the zone the app started in; a zone change must not leave 8:00 a.m. at the old zone's 8:00.
  it("8:00 a.m. in another zone than the engine's own", () => {
    expect(at("2026-11-29", 8, 0, "America/Los_Angeles").toISOString()).toBe(
      "2026-11-29T16:00:00.000Z",
    );
    expect(at("2026-11-29", 8, 0, "America/Chicago").toISOString()).toBe(
      "2026-11-29T14:00:00.000Z",
    );
    expect(at("2026-07-01", 8, 0, "Europe/Rome").toISOString()).toBe("2026-07-01T06:00:00.000Z");
    // Across the March change in New York: 8:00 is EST the day before, EDT the day after.
    expect(at("2026-03-07", 8, 0, "America/New_York").toISOString()).toBe(
      "2026-03-07T13:00:00.000Z",
    );
    expect(at("2026-03-09", 8, 0, "America/New_York").toISOString()).toBe(
      "2026-03-09T12:00:00.000Z",
    );
  });
  it("the reading days follow the zone handed in", () => {
    const now = new Date("2026-11-29T06:00:00Z");
    const plan = planSchedule([], { enabled: true, days: [] }, now, "America/Los_Angeles");
    expect(
      plan
        .slice(0, 2)
        .map((p) => (p.trigger.type === "date" ? new Date(p.trigger.at).toISOString() : "")),
    ).toEqual(["2026-11-29T16:00:00.000Z", "2026-11-30T16:00:00.000Z"]);
  });
  it("civil dates and the week are calendar arithmetic", () => {
    expect(civil(new Date("2026-11-29T03:00:00Z"), "America/Los_Angeles")).toBe("2026-11-28");
    expect(civil(new Date("2026-11-29T03:00:00Z"), "Europe/Rome")).toBe("2026-11-29");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(weekFrom("2026-03-05")).toEqual([
      "2026-03-05",
      "2026-03-06",
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      "2026-03-10",
      "2026-03-11",
    ]);
  });
});
