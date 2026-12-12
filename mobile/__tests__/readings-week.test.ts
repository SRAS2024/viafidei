import { addDays, civil, weekFrom } from "@/reminders/model";
import { parseWeek, refreshReadingsWeek } from "@/reminders/readings";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

type Q = Record<string, unknown>;
const mockCalls: { op: string; path: string; query: Q; data?: unknown }[] = [];
const mockAnswers: Record<string, (q: Q) => unknown> = {};
const mockSaved = new Map<string, unknown>();

jest.mock("@/api", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const key = (p: string, q: Q) => `${p}|${String(q.date ?? q.start ?? "")}`;
  return {
    getApiClient: () => ({
      get: async (path: string, opts: { query?: Q } = {}) => {
        mockCalls.push({ op: "get", path, query: opts.query ?? {} });
        const f = mockAnswers[path];
        if (!f) throw new ApiError("not_found", 404);
        return { data: f(opts.query ?? {}), source: "network", stale: false };
      },
      cached: async (path: string, opts: { query?: Q } = {}) =>
        mockSaved.get(key(path, opts.query ?? {})) ?? null,
      store: async (path: string, opts: { query?: Q } = {}, data: unknown) => {
        mockCalls.push({ op: "store", path, query: opts.query ?? {}, data });
      },
    }),
  };
});

const ROMAN = {
  church: "roman",
  country: "US",
  diocese: null,
  dioceseApplied: false,
  available: true,
  id: "roman-us",
  name: "Roman Calendar for the United States",
  note: null,
  message: null,
};

const dayOf = (date: string) => ({
  date,
  season: "advent",
  seasonLabel: "Advent",
  celebration: `Celebration of ${date}`,
  rankLabel: "Weekday",
  color: "Violet",
  lang: "en",
});
const readingsOf = (date: string) => ({
  date,
  title: `Readings of ${date}`,
  hasText: true,
  sections: [],
  url: `https://etviafidei.com/liturgy/readings?date=${date}&mass=day`,
});

/** The live answer's shape (GET /api/v1/readings/week, 2026-12-04). */
const liveWeek = (start: string) => {
  const dates = weekFrom(start);
  return {
    start,
    end: dates[6],
    calendar: ROMAN,
    days: dates.map((date) => ({ date, day: dayOf(date), readings: readingsOf(date) })),
    complete: true,
  };
};

describe("reading the week's answer", () => {
  it("the live shape: one calendar, each day with its day and readings", () => {
    const w = parseWeek(liveWeek("2026-12-07"), "roman");
    expect(w.kind).toBe("days");
    if (w.kind !== "days") return;
    expect(w.days).toHaveLength(7);
    expect(w.days[0]!.today).toMatchObject({
      date: "2026-12-07",
      calendar: { church: "roman" },
      day: { celebration: "Celebration of 2026-12-07" },
      readings: { title: "Readings of 2026-12-07" },
    });
  });

  it("a Church without its calendar: said, never Roman days instead", () => {
    // Today's server for another Church: available false and no days.
    expect(
      parseWeek(
        {
          start: "2026-12-07",
          calendar: { church: "maronite", available: false, message: "Not yet available." },
          days: null,
          complete: false,
        },
        "maronite",
      ),
    ).toEqual({ kind: "unavailable" });
    // The calendars lane: seven dated days with nothing in them.
    expect(
      parseWeek(
        {
          start: "2026-12-07",
          calendar: { church: "ukrainian", available: true },
          days: weekFrom("2026-12-07").map((date) => ({ date, day: null, readings: null })),
          complete: false,
        },
        "ukrainian",
      ),
    ).toEqual({ kind: "unavailable" });
  });

  it("an answer for another Church, or one it cannot read, is never used", () => {
    expect(parseWeek(liveWeek("2026-12-07"), "maronite")).toEqual({ kind: "unknown" });
    expect(parseWeek({ days: "x" }, "roman")).toEqual({ kind: "unknown" });
    expect(parseWeek(null, "roman")).toEqual({ kind: "unknown" });
    expect(parseWeek({ calendar: ROMAN, days: [{ date: "soon" }] }, "roman")).toEqual({
      kind: "unknown",
    });
  });

  it("an earlier draft (each day a whole /today answer) still reads", () => {
    const w = parseWeek(
      { days: [{ date: "2026-12-07", calendar: ROMAN, day: dayOf("2026-12-07") }] },
      "roman",
    );
    expect(w.kind).toBe("days");
  });
});

describe("downloading the week for the daily reading reminder", () => {
  const tz = deviceTimeZone();
  const today = civil(new Date(), tz);
  beforeEach(() => {
    mockCalls.length = 0;
    mockSaved.clear();
    for (const k of Object.keys(mockAnswers)) delete mockAnswers[k];
    useSettings.setState({ church: "roman" });
    useReminders.setState({
      readings: { enabled: true, days: [], church: null, unavailable: false },
    });
  });

  it("keeps the week's days for the reminder and Today, without making Today's copy poorer", async () => {
    mockAnswers["/readings/week"] = (q) => liveWeek(String(q.start));
    // Today was opened earlier: its saved copy has the saints and the prayer of the day.
    mockSaved.set(`/today|${today}`, {
      date: today,
      calendar: ROMAN,
      day: dayOf(today),
      saints: [{ id: "s1", type: "saint", slug: "saint-ambrose", title: "Saint Ambrose" }],
      prayerOfTheDay: { id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" },
    });
    expect(await refreshReadingsWeek(true)).toBe("saved");
    const r = useReminders.getState().readings;
    expect(r.unavailable).toBe(false);
    expect(r.days).toHaveLength(7);
    expect(r.days[0]).toEqual({ date: today, celebration: `Celebration of ${today}` });
    // One request for the week, none per day.
    expect(mockCalls.filter((c) => c.op === "get").map((c) => c.path)).toEqual(["/readings/week"]);
    const stored = mockCalls.filter((c) => c.op === "store");
    expect(stored).toHaveLength(7);
    expect(stored[0]!.data).toMatchObject({
      date: today,
      readings: { title: `Readings of ${today}` },
      saints: [{ slug: "saint-ambrose" }],
      prayerOfTheDay: { slug: "hail-mary" },
    });
    expect(stored[1]!.data).not.toHaveProperty("saints");
  });

  it("a Church without readings yet: the reminder says so and schedules nothing", async () => {
    useSettings.setState({ church: "maronite" });
    mockAnswers["/readings/week"] = (q) => ({
      start: q.start,
      calendar: { church: "maronite", available: true },
      days: weekFrom(String(q.start)).map((date) => ({ date, day: null, readings: null })),
      complete: false,
    });
    mockAnswers["/today"] = () => {
      throw new Error("no Roman fallback may be asked");
    };
    expect(await refreshReadingsWeek(true)).toBe("unavailable");
    expect(useReminders.getState().readings).toMatchObject({
      days: [],
      church: "maronite",
      unavailable: true,
    });
    expect(mockCalls.some((c) => c.path === "/today")).toBe(false);
  });

  it("a server without the week asks day by day, and a Church it calls unavailable is said", async () => {
    useSettings.setState({ church: "chaldean" });
    mockAnswers["/today"] = (q) => ({
      date: q.date,
      calendar: { church: "chaldean", available: false, message: "Not yet available." },
      day: null,
    });
    expect(await refreshReadingsWeek(true)).toBe("unavailable");
    expect(mockCalls.filter((c) => c.path === "/today")).toHaveLength(7);
    expect(useReminders.getState().readings.unavailable).toBe(true);
  });

  it("turning the reminder on asks for the week once, though the switch and the schedule both ask", async () => {
    mockAnswers["/readings/week"] = (q) => liveWeek(String(q.start));
    // The schedule's listener asks as the switch turns on (not forced: nothing is saved yet),
    // and the switch asks itself (forced) at the same moment: one request, one answer.
    const [fromSchedule, fromSwitch] = await Promise.all([
      refreshReadingsWeek(false),
      refreshReadingsWeek(true),
    ]);
    expect(fromSchedule).toBe("saved");
    expect(fromSwitch).toBe("saved");
    expect(mockCalls.filter((c) => c.op === "get" && c.path === "/readings/week")).toHaveLength(1);
    // Asked again afterwards (a new day, a forced refresh), it is a new request.
    await refreshReadingsWeek(true);
    expect(mockCalls.filter((c) => c.op === "get" && c.path === "/readings/week")).toHaveLength(2);
  });

  it("another Church asked meanwhile waits for the week in flight, then gets its own", async () => {
    mockAnswers["/readings/week"] = (q) => ({
      ...liveWeek(String(q.start)),
      calendar: { ...ROMAN, church: String(q.church) },
    });
    const first = refreshReadingsWeek(true);
    useSettings.setState({ church: "byzantine" });
    const second = refreshReadingsWeek(true);
    await Promise.all([first, second]);
    const asked = mockCalls.filter((c) => c.op === "get" && c.path === "/readings/week");
    expect(asked.map((c) => c.query.church)).toEqual(["roman", "byzantine"]);
    expect(useReminders.getState().readings.church).toBe("byzantine");
  });

  describe("opened day after day", () => {
    /** The member's Church, with these days of the week from today saved. */
    const saved = (church: string, offsets: number[]) => {
      useSettings.setState({ church } as never);
      const days = offsets.map((i) => ({ date: addDays(today, i), celebration: "Saved" }));
      useReminders.setState({ readings: { enabled: true, days, church, unavailable: false } });
    };
    const weekOf = (church: string, start: string) => ({
      ...liveWeek(start),
      calendar: { ...ROMAN, church },
    });
    const asked = () => mockCalls.filter((c) => c.path === "/readings/week").length;
    const kept = () => useReminders.getState().readings.days.map((d) => d.date);

    it("the week is whole again at the first opening, and asked for once", async () => {
      mockAnswers["/readings/week"] = (q) => weekOf("melkite", String(q.start));
      saved("melkite", [-1, 0, 1, 2, 3, 4, 5]); // yesterday's week
      expect(await refreshReadingsWeek()).toBe("saved");
      expect(kept()).toEqual(weekFrom(today));
      expect(await refreshReadingsWeek()).toBe("skipped");
      expect(asked()).toBe(1);
    });

    it("a week that came with a day missing is not asked for again at each return", async () => {
      mockAnswers["/readings/week"] = (q) => {
        const week = weekOf("ruthenian", String(q.start));
        return { ...week, days: week.days.slice(0, 5) };
      };
      saved("ruthenian", [0]);
      expect(await refreshReadingsWeek()).toBe("saved");
      expect(kept()).toHaveLength(5);
      expect(await refreshReadingsWeek()).toBe("skipped");
      expect(asked()).toBe(1);
      // Few days are few: those are asked for again.
      saved("ruthenian", [0, 1]);
      expect(await refreshReadingsWeek()).toBe("saved");
    });

    it("nor is a Church that has none today", async () => {
      mockAnswers["/readings/week"] = (q) => ({
        ...weekOf("armenian", String(q.start)),
        calendar: { ...ROMAN, church: "armenian", available: false },
        days: null,
      });
      saved("armenian", []);
      expect(await refreshReadingsWeek()).toBe("unavailable");
      expect(await refreshReadingsWeek()).toBe("skipped");
      expect(asked()).toBe(1);
    });

    it("without the internet it is asked for again at the next return", async () => {
      saved("syriac", [0, 1, 2, 3]);
      expect(await refreshReadingsWeek()).toBe("failed");
      expect(kept()).toHaveLength(4);
      mockAnswers["/readings/week"] = (q) => weekOf("syriac", String(q.start));
      expect(await refreshReadingsWeek()).toBe("saved");
      expect(kept()).toHaveLength(7);
    });
  });

  it("offline with nothing new: what was saved stays", async () => {
    useReminders.setState({
      readings: {
        enabled: true,
        days: [{ date: today, celebration: "Saved" }],
        church: "roman",
        unavailable: false,
      },
    });
    expect(await refreshReadingsWeek(true)).toBe("failed");
    expect(useReminders.getState().readings.days).toEqual([{ date: today, celebration: "Saved" }]);
  });
});
