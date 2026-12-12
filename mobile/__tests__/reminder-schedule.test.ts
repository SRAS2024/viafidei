/**
 * The reminders' schedule (src/reminders/model.ts planSchedule and scheduler.ts) against the
 * system's own limits: iOS keeps the 64 notifications of an app that come first and drops the
 * others without a word, Android refuses an app's 501st alarm. However many reminders a member
 * has, and however long the app stays closed, none is missed and nothing untrue is said.
 */
import { AppState, Platform } from "react-native";

import { translatorFor } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import type * as Feed from "@/inbox/feed";
import type * as Inbox from "@/inbox/store";
import { notificationRoute } from "@/inbox/open";
import {
  addDays,
  at,
  civil,
  comingTimes,
  MY_CONTENT_PATH,
  PENDING_MAX,
  planSchedule,
  SURE_DAYS,
  type Reminder,
  type Request,
} from "@/reminders/model";
import type * as Scheduler from "@/reminders/scheduler";
import type * as Phone from "@/store/phone";
import type * as Reminders from "@/store/reminders";
import type * as Settings from "@/store/settings";
import type * as Hours from "@/hours/availability";

const DAY = 86_400_000;
const TZ = "America/Chicago";
const start = at("2026-12-12", 9, 30, TZ);

const reminder = (id: string, over: Partial<Reminder> = {}): Reminder => ({
  id,
  kind: "general",
  enabled: true,
  hour: 8,
  minute: 0,
  repeat: { kind: "daily" },
  ...over,
});
const weekly = (id: string, weekday: number, over: Partial<Reminder> = {}) =>
  reminder(id, { repeat: { kind: "weekly", weekday: weekday as 0 }, ...over });
const fortnightly = (id: string, i: number, over: Partial<Reminder> = {}) => {
  const anchor = addDays("2026-11-29", i);
  const weekday = new Date(`${anchor}T12:00:00Z`).getUTCDay() as 0;
  return reminder(id, { repeat: { kind: "biweekly", weekday, anchor }, ...over });
};
const times = (n: number) => ({ hour: Math.floor(n / 60) % 24, minute: n % 60 });
const READINGS = { enabled: true, days: [] };
const OFF = { enabled: false, days: [] };

/** What a request is for, on the day it rings: its reminders, each with the day. */
const ringsFor = (r: Request, date: string) =>
  (r.several ?? [r]).map((x) => `${x.reminderId ?? x.kind}@${date}`);

/** What the system rings from what it was given, in (`from`, `to`]. */
function rung(given: readonly Request[], from: number, to: number): string[] {
  const out: string[] = [];
  for (const r of given) {
    const { trigger: tr } = r;
    if (tr.type === "date") {
      if (tr.at > from && tr.at <= to) out.push(...ringsFor(r, civil(new Date(tr.at), TZ)));
      continue;
    }
    for (let date = civil(new Date(from), TZ); date <= civil(new Date(to), TZ);) {
      const t = at(date, tr.hour, tr.minute, TZ).getTime();
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() + 1;
      if (t > from && t <= to && (tr.type === "daily" || tr.weekday === weekday)) {
        out.push(...ringsFor(r, date));
      }
      date = addDays(date, 1);
    }
  }
  return out;
}

/** Everything a member is to be reminded of in those days. */
function owed(items: readonly Reminder[], readings: boolean, from: Date, days: number): string[] {
  const all = items.flatMap((r) =>
    comingTimes(r, from, days, TZ).map((t) => ({ at: t.at, what: `${r.id}@${t.date}` })),
  );
  if (readings) {
    for (const t of comingTimes(reminder("readings"), from, days, TZ)) {
      all.push({ at: t.at, what: `readings@${t.date}` });
    }
  }
  return all.filter((x) => x.at <= from.getTime() + days * DAY).map((x) => x.what);
}

const hours = [6, 7, 9, 12, 15, 18, 21].map((hour, i) => reminder(`hour-${i}`, { hour }));
const MEMBERS: Record<string, { items: Reminder[]; readings: boolean }> = {
  "two reminders": { items: [reminder("a"), weekly("w", 5, { hour: 15 })], readings: false },
  "all the Hours, the readings and a few prayers": {
    items: [
      ...hours,
      reminder("rosary", { hour: 20 }),
      weekly("stations", 5, { hour: 15 }),
      fortnightly("confession", 3, { hour: 16 }),
    ],
    readings: true,
  },
  "sixty daily ones, each at its own minute, the readings and ten every two weeks": {
    items: [
      ...Array.from({ length: 60 }, (_, i) => reminder(`d${i}`, times(300 + i * 13))),
      ...Array.from({ length: 10 }, (_, i) => fortnightly(`f${i}`, i, times(400 + i * 7))),
    ],
    readings: true,
  },
  "three hundred of every kind": {
    items: [
      ...Array.from({ length: 150 }, (_, i) => reminder(`d${i}`, times(i * 9))),
      ...Array.from({ length: 80 }, (_, i) => weekly(`w${i}`, i % 7, times(i * 17))),
      ...Array.from({ length: 60 }, (_, i) => fortnightly(`f${i}`, i % 14, times(i * 23))),
      ...Array.from({ length: 10 }, (_, i) =>
        reminder(`n${i}`, { until: addDays("2026-12-12", i), ...times(600 + i) }),
      ),
    ],
    readings: true,
  },
};

describe("every reminder comes, whatever the system takes at once", () => {
  for (const [who, { items, readings }] of Object.entries(MEMBERS)) {
    for (const [system, max] of Object.entries(PENDING_MAX)) {
      it(`${who} (${system}), the app opened every two weeks at the longest`, () => {
        let now = start.getTime();
        // Opened after these many days, over more than a year.
        for (const days of [1, 14, 3, 14, 14, 7, 14, 14, 14, 14, 10, 14]) {
          const plan = planSchedule(items, readings ? READINGS : OFF, new Date(now), TZ, max);
          expect(plan.length).toBeLessThanOrEqual(max);
          expect(new Set(plan.map((r) => r.id)).size).toBe(plan.length);
          const got = new Set(rung(plan, now, now + days * DAY));
          const missed = owed(items, readings, new Date(now), days).filter((x) => !got.has(x));
          expect(missed).toEqual([]);
          now += days * DAY;
        }
      });
    }
  }

  it("with room, each reminder has a notice of its own and the dated ones go two months ahead", () => {
    const { items } = MEMBERS["all the Hours, the readings and a few prayers"]!;
    const ios = planSchedule(items, READINGS, start, TZ, PENDING_MAX.ios);
    expect(ios).toHaveLength(64);
    expect(ios.some((r) => r.several)).toBe(false);
    // Nine repeat by themselves; the other places are the days that come first.
    const dated = ios.filter((r) => r.trigger.type === "date");
    expect(dated).toHaveLength(64 - 9);
    expect(dated.at(-1)!.date! > addDays("2026-12-12", 45)).toBe(true);
    const android = planSchedule(items, READINGS, start, TZ, PENDING_MAX.android);
    expect(android.filter((r) => r.kind === "readings")).toHaveLength(60);
  });

  it("where they do not fit, those of the same minute come as one notice, then the nearest", () => {
    // Sixty-three at three times of the day, and the readings: fifteen places are for the days.
    const items = Array.from({ length: 63 }, (_, i) => reminder(`d${i}`, { hour: 6 + (i % 3) }));
    const plan = planSchedule(items, READINGS, start, TZ, 64);
    const several = plan.filter((r) => r.several && r.trigger.type === "daily");
    expect(several.map((r) => [r.hour, r.minute, r.several!.length])).toEqual([
      [6, 0, 21],
      [7, 0, 21],
      [8, 0, 21],
    ]);
    expect(several.every((r) => r.url === MY_CONTENT_PATH)).toBe(true);
    // Two that share a minute are on their own while there is room.
    expect(planSchedule(items.slice(0, 6), OFF, start, TZ, 64).some((r) => r.several)).toBe(false);
  });

  it("the next fortnight's are always among them", () => {
    const { items } = MEMBERS["three hundred of every kind"]!;
    const plan = planSchedule(items, READINGS, start, TZ, 64);
    const got = new Set(rung(plan, start.getTime(), start.getTime() + SURE_DAYS * DAY));
    expect(owed(items, true, start, SURE_DAYS).filter((x) => !got.has(x))).toEqual([]);
  });

  it("past the next fortnight the other reminders come before the readings", () => {
    const items = [...hours, reminder("rosary", { hour: 20 }), fortnightly("f", 3)];
    const plan = planSchedule(items, READINGS, start, TZ, 64);
    expect(plan).toHaveLength(64);
    const dates = (kind: string) => plan.filter((r) => r.kind === kind).map((r) => r.date!);
    // Every second week as far as dated ones go, though the readings stop before.
    const last = addDays("2026-12-12", 60);
    const fridays = comingTimes(fortnightly("f", 3), start, 60, TZ).map((t) => t.date);
    expect(plan.filter((r) => r.reminderId === "f").map((r) => r.date)).toEqual(fridays);
    expect(fridays).toHaveLength(5);
    expect(dates("readings").at(-1)! < last).toBe(true);
    // The readings go on a month and more after the week that is saved, named or not.
    expect(dates("readings").length).toBeGreaterThanOrEqual(7 + 30);
  });

  it("with room to spare, one every two weeks comes for half a year without the app", () => {
    const [f, g] = [fortnightly("f", 3), fortnightly("g", 5)];
    const alone = planSchedule([f, g], OFF, start, TZ, 64);
    expect(alone.map((r) => r.date)).toEqual(
      [f, g]
        .flatMap((r) => comingTimes(r, start, 182, TZ))
        .map((t) => t.date)
        .sort(),
    );
    expect(alone.length).toBeGreaterThanOrEqual(25);
    // The readings' two months come first.
    const both = planSchedule([f], READINGS, start, TZ, PENDING_MAX.ios);
    expect(both.filter((r) => r.kind === "readings").length).toBeGreaterThanOrEqual(58);
    expect(both).toHaveLength(64);
  });

  it("only the last notice of a reminder that goes on asks to open the app", () => {
    const items = [
      reminder("daily"),
      fortnightly("f", 0, { hour: 10 }),
      reminder("novena", { until: "2026-12-20", hour: 11 }),
    ];
    const plan = planSchedule(items, READINGS, start, TZ, 64);
    const last = plan.filter((r) => r.last);
    expect(last.map((r) => r.reminderId ?? r.kind).sort()).toEqual(["f", "readings"]);
    for (const l of last) {
      const same = plan.filter((r) => r.kind === l.kind && r.reminderId === l.reminderId);
      expect(same.at(-1)!.id).toBe(l.id);
    }
    // What repeats by itself, and a novena whose nine days are all there, have nothing to ask.
    expect(plan.filter((r) => ["daily", "novena"].includes(r.reminderId ?? "") && r.last)).toEqual(
      [],
    );
  });
});

// --- The app and the system ---------------------------------------------------------------------

type Input = {
  identifier: string;
  content: { title: string; body: string; data: Record<string, string> };
  trigger: { type: string; date?: Date; hour?: number; minute?: number; weekday?: number };
};

/** The system's schedule, kept over launches of the app. */
class System {
  pending = new Map<string, Input>();
  asked: string[] = [];
  granted = true;
  /** Whether notifications are allowed cannot be read. */
  silent = false;
  exact = true;
  refuses = (_id: string) => false;
  /** The app is stopped after this many changes. */
  stopAfter = Infinity;
  /** Runs after each change: the app could be stopped just there. */
  then = () => undefined as void;

  private change(what: string): Promise<void> {
    if (this.asked.length >= this.stopAfter) return new Promise(() => undefined);
    this.asked.push(what);
    return Promise.resolve();
  }

  api = () => ({
    getPermissionsAsync: async () => {
      if (this.silent) throw new Error("No answer");
      return { granted: this.granted };
    },
    getExactAlarmPermissionsAsync: async () => ({ granted: this.exact }),
    getAllScheduledNotificationsAsync: async () => [...this.pending.values()],
    scheduleNotificationAsync: async (r: Input) => {
      await this.change(`set ${r.identifier}`);
      if (this.refuses(r.identifier)) throw new Error("Maximum limit of concurrent alarms");
      this.pending.set(r.identifier, r);
      this.then();
      return r.identifier;
    },
    cancelScheduledNotificationAsync: async (id: string) => {
      await this.change(`cancel ${id}`);
      this.pending.delete(id);
      this.then();
    },
    cancelAllScheduledNotificationsAsync: async () => {
      await this.change("cancel all");
      this.pending.clear();
      this.then();
    },
  });

  /** What each notice is for: a reminder ("r:<id>", and the day where it is for one), or more. */
  named = () =>
    new Set(
      [...this.pending.values()].flatMap((r) => r.content.data.several?.split(" ") ?? r.identifier),
    );

  /** What was asked since the last time. */
  since = () => this.asked.splice(0);
}

type App = typeof Scheduler &
  typeof Reminders &
  typeof Settings &
  typeof Feed &
  typeof Inbox &
  Pick<typeof Hours, "useHours"> &
  Pick<typeof Phone, "answered">;

/** The app is opened: everything it had in memory is new, the system's schedule is the same. */
function launch(system: System): App {
  let app: App;
  jest.isolateModules(() => {
    Object.assign(jest.requireMock("expo-notifications"), system.api());
    app = {
      ...jest.requireActual<typeof Scheduler>("@/reminders/scheduler"),
      ...jest.requireActual<typeof Reminders>("@/store/reminders"),
      ...jest.requireActual<typeof Settings>("@/store/settings"),
      ...jest.requireActual<typeof Feed>("@/inbox/feed"),
      ...jest.requireActual<typeof Inbox>("@/inbox/store"),
      ...jest.requireActual<typeof Hours>("@/hours/availability"),
      ...jest.requireActual<typeof Phone>("@/store/phone"),
    };
  });
  return app!;
}

async function ready(system: System, items: Reminder[], readings: object = {}): Promise<App> {
  const app = launch(system);
  for (let i = 0; i < 500; i++) await Promise.resolve();
  expect(app.answered(app.useReminders) && app.answered(app.useHours)).toBe(true);
  app.useSettings.setState({ locale: "en" });
  app.useInbox.setState({ entries: [], checkedAt: null });
  app.useReminders.setState({
    items,
    readings: { enabled: false, days: [], church: null, unavailable: false, ...readings },
    scheduledTz: null,
  });
  return app;
}

const onAndroid = async (work: () => Promise<void>) => {
  const { OS } = Platform;
  const set = (value: string) =>
    Object.defineProperty(Platform, "OS", { value, configurable: true });
  set("android");
  try {
    await work();
  } finally {
    set(OS);
  }
};

describe("the system's schedule is made the plan", () => {
  const prayer = (id: string, title: string, over: Partial<Reminder> = {}) =>
    reminder(id, { kind: "prayer", prayer: { type: "prayer", slug: id, title }, ...over });
  const three = [
    prayer("angelus", "The Angelus", { hour: 12 }),
    reminder("rosary", { kind: "rosary", hour: 20 }),
    weekly("w", 5),
  ];

  it("only what differs is touched: nothing is missing while it is made", async () => {
    const system = new System();
    const app = await ready(system, three);
    await app.reschedule();
    expect(system.since()).toEqual(["set r:angelus", "set r:rosary", "set r:w"]);
    await app.reschedule();
    expect(system.since()).toEqual([]);
    // A new time is one change, a reminder removed another.
    app.useReminders.setState({ items: [{ ...three[0]!, hour: 18 }, three[1]!] });
    await app.reschedule();
    expect(system.since()).toEqual(["set r:angelus", "cancel r:w"]);
    expect(system.pending.get("r:angelus")!.trigger).toMatchObject({ type: "daily", hour: 18 });
    // Another language is in every notice, not only in the next one made.
    app.useSettings.setState({ locale: "fr" });
    await app.reschedule();
    expect(system.since()).toEqual(["set r:angelus", "set r:rosary"]);
    expect(system.pending.get("r:rosary")!.content.title).toBe("Le Rosaire");
  });

  it("stopped in the middle, the app leaves every reminder it found", async () => {
    const system = new System();
    let app = await ready(system, three);
    await app.reschedule();
    system.since();
    system.stopAfter = 1;
    app = await ready(system, [...three.map((r) => ({ ...r, minute: 5 })), reminder("new")]);
    void app.reschedule();
    for (let i = 0; i < 50; i++) await Promise.resolve();
    expect([...system.pending.keys()].sort()).toEqual(["r:angelus", "r:rosary", "r:w"]);
    // The next launch does the rest.
    system.stopAfter = Infinity;
    app = await ready(system, [...three.map((r) => ({ ...r, minute: 5 })), reminder("new")]);
    await app.reschedule();
    expect([...system.pending.values()].map((r) => [r.identifier, r.trigger.minute])).toEqual([
      ["r:angelus", 5],
      ["r:rosary", 5],
      ["r:w", 5],
      ["r:new", 0],
    ]);
  });

  it("put away and taken up again with nothing changed, the app touches nothing", async () => {
    const system = new System();
    const app = await ready(system, three, { enabled: true, church: "roman" });
    const front: ((state: string) => void)[] = [];
    const listen = jest.spyOn(AppState, "addEventListener").mockImplementation(((
      _event: string,
      told: (state: string) => void,
    ) => {
      front.push(told);
      return { remove: () => undefined };
    }) as never);
    const { setInterval: every } = globalThis;
    globalThis.setInterval = (() => 0) as never; // the look at the zone, once a minute
    try {
      app.startReminders();
      for (let i = 0; i < 2000; i++) await Promise.resolve();
      expect(system.since().length).toBeGreaterThan(50);
      const written = jest.fn();
      app.useReminders.subscribe(written);
      for (const state of ["background", "active", "background"]) {
        for (const told of front) told(state);
        for (let i = 0; i < 2000; i++) await Promise.resolve();
      }
      expect(system.since()).toEqual([]);
      expect(written).not.toHaveBeenCalled();
    } finally {
      globalThis.setInterval = every;
      listen.mockRestore();
    }
  });

  it("while it is made, every reminder that stays has its notice, and iPhone is never over full", async () => {
    // At their own minutes, every seventh of them every two weeks; some share a minute.
    const list = Array.from({ length: 160 }, (_, i) =>
      i % 7 === 6
        ? fortnightly(`m${i}`, i % 14, times(i * 37))
        : reminder(`m${i}`, times(300 + (i % 110) * 8)),
    );
    const system = new System();
    const missing: string[] = [];
    let before = 0;
    for (const n of [5, 44, 47, 50, 46, 70, 160, 62, 90, 48, 12, 160, 3]) {
      const app = await ready(system, list.slice(0, n), { enabled: true, church: "roman" });
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const stay = list.slice(0, Math.min(before, n));
      const days = (r: Reminder) => comingTimes(r, new Date(), 13, tz).map((t) => t.date);
      const owedNow = [
        ...stay.map((r) => [`r:${r.id}`, days(r)] as const),
        ...(before ? [["readings", days(reminder("x"))] as const] : []),
      ];
      system.then = () => {
        expect(system.pending.size).toBeLessThanOrEqual(PENDING_MAX.ios);
        const named = system.named();
        for (const [who, dates] of owedNow) {
          if (named.has(who)) continue;
          missing.push(...dates.filter((d) => !named.has(`${who}:${d}`)).map((d) => `${who} ${d}`));
        }
      };
      await app.reschedule();
      system.then = () => undefined;
      expect([n, missing.splice(0).slice(0, 3)]).toEqual([n, []]);
      const again = system.since();
      await app.reschedule();
      expect([again.length > 0, system.since()]).toEqual([true, []]);
      before = n;
    }
  });

  it("a reminder in another form keeps its old notice until the new ones are there", async () => {
    const system = new System();
    const confession = fortnightly("c", 3);
    let app = await ready(system, [{ ...confession, repeat: { kind: "daily" } }]);
    await app.reschedule();
    system.since();
    app = await ready(system, [confession]);
    await app.reschedule();
    const asked = system.since();
    expect(asked.length).toBeGreaterThan(4);
    expect(asked.slice(0, -1).every((a) => a.startsWith("set r:c:"))).toBe(true);
    expect(asked.at(-1)).toBe("cancel r:c");
    // One of the new ones is refused: the old one stays until it is taken.
    system.refuses = (id) => id === "r:c";
    app = await ready(system, [{ ...confession, repeat: { kind: "daily" } }]);
    await app.reschedule();
    expect(system.since()).toEqual(["set r:c"]);
    expect(system.pending.size).toBe(asked.length - 1);
  });

  it("without an answer about the permission the schedule stays as it is", async () => {
    const system = new System();
    const app = await ready(system, three);
    await app.reschedule();
    system.since();
    system.silent = true;
    await app.reschedule();
    expect(system.since()).toEqual([]);
  });

  it("one that the system refuses does not stop the others, and is asked for again", async () => {
    const system = new System();
    const app = await ready(system, three);
    system.refuses = (id) => id === "r:angelus";
    await app.reschedule();
    expect([...system.pending.keys()]).toEqual(["r:rosary", "r:w"]);
    expect(app.useReminders.getState().scheduledTz).toBeNull();
    system.refuses = () => false;
    system.since();
    await app.reschedule();
    expect(system.since()).toEqual(["set r:angelus"]);
    expect(app.useReminders.getState().scheduledTz).not.toBeNull();
  });

  it("reminders the phone has not given back yet are not none: what is scheduled stays", async () => {
    const storage = jest.requireMock("@react-native-async-storage/async-storage") as {
      getItem: unknown;
    };
    const { getItem } = storage;
    jest.useFakeTimers();
    try {
      const system = new System();
      system.pending.set("r:angelus", {} as Input);
      let answer = () => undefined as void;
      const kept = JSON.stringify({ state: { items: three }, version: 1 });
      storage.getItem = (key: string) =>
        key === "viafidei-reminders"
          ? new Promise((resolve) => (answer = () => resolve(kept)))
          : Promise.resolve(null);
      const app = launch(system);
      app.startReminders();
      // The pages went on without it long ago.
      await jest.advanceTimersByTimeAsync(30_000);
      expect(app.useReminders.persist.hasHydrated()).toBe(true);
      expect(system.since()).toEqual([]);
      answer();
      await jest.advanceTimersByTimeAsync(0);
      expect([...system.pending.keys()].sort()).toEqual(["r:angelus", "r:rosary", "r:w"]);
    } finally {
      storage.getItem = getItem;
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  });

  it("without the permission nothing waits in the system", async () => {
    const system = new System();
    const app = await ready(system, three);
    await app.reschedule();
    system.since();
    system.granted = false;
    await app.reschedule();
    expect(system.since()).toEqual(["cancel all"]);
  });

  it("Android: given anew at launch, in a new zone, and once exact reminders are allowed", () =>
    onAndroid(async () => {
      const system = new System();
      const all = ["set r:angelus", "set r:rosary", "set r:w"];
      let app = await ready(system, three);
      await app.reschedule();
      await app.reschedule();
      expect(system.since()).toEqual(all);
      // Stopped by force and opened again: Android lists them still, and rings none of them.
      for (const exact of [true, false]) {
        system.exact = exact;
        app = await ready(system, three);
        await app.reschedule();
        await app.reschedule();
        expect(system.since()).toEqual(all);
      }
      system.exact = true;
      await app.reschedule();
      expect(system.since()).toEqual(all);
      app.useReminders.setState({ scheduledTz: "Asia/Tokyo" });
      await app.reschedule();
      expect(system.since()).toEqual(all);
      await app.reschedule();
      expect(system.since()).toEqual([]);
    }));

  it("iPhone: a launch gives nothing anew that is there already", async () => {
    const system = new System();
    await (await ready(system, three)).reschedule();
    system.since();
    await (await ready(system, three)).reschedule();
    expect(system.since()).toEqual([]);
  });

  it("the readings come every day, whatever days of them are saved, but not where there are none", async () => {
    const system = new System();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tomorrow = addDays(civil(new Date(), tz), 1);
    const days = [{ date: tomorrow, celebration: "Saint Lucy" }];
    const app = await ready(system, [], { enabled: true, days, church: "roman" });
    await app.reschedule();
    const bodies = [...system.pending.values()].map((r) => [r.identifier, r.content.body]);
    const general = translatorFor("en")("reminders.readings.body");
    const ask = translatorFor("en")("reminders.last");
    const named = bodies.find(([id]) => id === `readings:${tomorrow}`)!;
    expect(named[1]).toBe("Saint Lucy");
    expect(bodies.length).toBeGreaterThanOrEqual(60);
    expect(bodies.at(-1)![1]).toBe(`${general}\n${ask}`);
    expect(
      bodies
        .filter((b) => b !== named)
        .slice(0, -1)
        .every((b) => b[1] === general),
    ).toBe(true);
    app.useReminders.getState().setReadings({ days: [], unavailable: true });
    await app.reschedule();
    expect(system.pending.size).toBe(0);
  });

  it("one notice for several names each of them, opens My Content, and the bell lists each", async () => {
    const system = new System();
    const many = [
      ...Array.from({ length: 47 }, (_, i) => prayer(`p${i}`, `Prayer ${i}`, times(60 + i * 20))),
      prayer("angelus", "The Angelus", { hour: 12 }),
      reminder("rosary", { kind: "rosary", hour: 12 }),
      reminder("moment", { hour: 12 }),
    ];
    const app = await ready(system, many, { enabled: true, church: "roman" });
    await app.reschedule();
    // One place stays free, for what takes the place of another.
    expect(system.pending.size).toBe(63);
    const noon = [...system.pending.values()].find(
      (r) => r.trigger.type === "daily" && r.trigger.hour === 12 && r.trigger.minute === 0,
    )!;
    expect(noon.content.title).toBe("Via Fidei");
    const t = translatorFor("en");
    const names = ["Prayer 33", "The Angelus", t("reminders.kind.rosary")];
    expect(noon.content.body).toBe([...names, t("reminders.kind.general")].join(", "));
    expect(notificationRoute(noon.content.data, noon.identifier)).toBe(MY_CONTENT_PATH);
    // The bell lists the four prayers, each under its own name, once.
    const shown = { date: at("2026-12-12", 12, 0).getTime(), request: noon as never };
    app.recordNotifications([shown]);
    app.recordNotifications([shown], { read: true });
    const entries = app.useInbox.getState().entries;
    expect(entries.map((e) => e.title).sort()).toEqual(
      [...names, "Via Fidei"].sort(), // a moment of prayer has no name of its own
    );
    expect(entries.every((e) => e.readAt)).toBe(true);
    expect(entries.map((e) => e.id)).toContain("r:angelus@2026-12-12");
  });

  it("at different times, each is named with its own", async () => {
    const system = new System();
    const many = Array.from({ length: 200 }, (_, i) =>
      prayer(`p${i}`, `Prayer ${i}`, times(i * 7)),
    );
    const app = await ready(system, many);
    await app.reschedule();
    expect(system.pending.size).toBeLessThanOrEqual(64);
    const first = [...system.pending.values()].find((r) => r.trigger.hour === 0)!;
    expect(first.content.body).toMatch(/^12:00\sAM Prayer 0, 12:07\sAM Prayer 1, /);
    const daily = [...system.pending.values()].filter((r) => r.trigger.type === "daily");
    expect(daily.flatMap((r) => r.content.body.split(", "))).toHaveLength(200);
  });

  it("the bell's entry is without the sentence that asks to open the app: it is open", async () => {
    const system = new System();
    const app = await ready(system, [], { enabled: true, church: "roman" });
    await app.reschedule();
    const last = [...system.pending.values()].at(-1)!;
    const ask = translatorFor("en")("reminders.last");
    expect(last.content.body).toContain(ask);
    app.recordNotifications([{ date: Date.now(), request: last as never }]);
    const entries = app.useInbox.getState().entries;
    expect(entries.map((e) => e.body)).toEqual([translatorFor("en")("reminders.readings.body")]);
  });

  it("the sentence is there in every language", () => {
    const words = SUPPORTED_LOCALES.map((l) => translatorFor(l)("reminders.last"));
    expect(new Set(words).size).toBe(SUPPORTED_LOCALES.length);
    expect(words.every((w) => w.includes("Via Fidei"))).toBe(true);
  });
});
