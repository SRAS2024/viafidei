import {
  biweeklyDates,
  MAX_PENDING,
  pathFor,
  planSchedule,
  readingsNeedRefresh,
  weekFrom,
  type Reminder,
} from "@/reminders/model";
import { cleanReminders, hourReminders } from "@/store/reminders";
import { formatTime } from "@/components/TimeStepper";
import { routeForIncoming } from "@/routes/links";
import { zoneMoved } from "@/reminders/scheduler";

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

describe("the schedule stays under iOS's 64 pending notifications", () => {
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
    const dates = biweeklyDates(r as Reminder & { repeat: { kind: "biweekly" } }, now, 3);
    expect(dates.map((d) => d.toDateString())).toEqual([
      new Date(2026, 11, 4).toDateString(),
      new Date(2026, 11, 18).toDateString(),
      new Date(2027, 0, 1).toDateString(),
    ]);
    expect(dates[0]!.getHours()).toBe(18);
  });

  it("the reading days are dated 8:00 a.m. local, past ones skipped, and the total is capped", () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      base({ id: `b${i}`, repeat: { kind: "biweekly", weekday: 1, anchor: "2026-11-30" } }),
    );
    const days = weekFrom("2026-11-28").map((date) => ({ date, celebration: date }));
    const plan = planSchedule(
      [...hourReminders().map((h) => ({ ...h, enabled: true })), ...many],
      { enabled: true, days },
      now,
    );
    expect(plan.length).toBe(MAX_PENDING);
    const readings = plan.filter((p) => p.kind === "readings");
    expect(readings[0]!.date).toBe("2026-11-29"); // today's 8:00 has passed
    expect(new Date((readings[0]!.trigger as { at: number }).at).getHours()).toBe(8);
    expect(readings.every((p) => p.url === "/")).toBe(true);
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
    expect(routeForIncoming("/hours/vespers-bogus")).toBe("/");
    expect(routeForIncoming("/reminders")).toBe("/reminders");
  });
});

describe("stored reminders", () => {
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
  it("a week is fetched again when fewer than three days remain", () => {
    const days = weekFrom("2026-11-28").map((date) => ({ date, celebration: null }));
    expect(readingsNeedRefresh(days, "2026-11-28")).toBe(false);
    expect(readingsNeedRefresh(days, "2026-12-03")).toBe(true);
  });
  it("times read in the person's language", () => {
    expect(formatTime(8, 0, "en")).toMatch(/^8:00\sAM$/);
    expect(formatTime(18, 5, "de")).toBe("18:05");
  });
});

describe("a new time zone", () => {
  it("is a move only when the schedule was made in another zone", () => {
    expect(zoneMoved(null, "America/New_York")).toBe(false); // first schedule
    expect(zoneMoved("America/New_York", "America/New_York")).toBe(false);
    expect(zoneMoved("America/New_York", "Europe/Rome")).toBe(true);
  });
});
