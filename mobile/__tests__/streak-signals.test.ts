/**
 * What counts as praying on a day (1.4, design D6; src/streak/record.ts), where it happens:
 * Complete and "Mark as not prayed" (src/inbox/session.ts), and Pray along reaching its end, also
 * behind the lock screen (src/audio). A prayer's page kept open has its own file
 * (streak-open-page.test.tsx). None of them may change Complete, the Prayed marks or the player.
 */
import fs from "node:fs";
import path from "node:path";

import {
  getPlayer,
  PrayAlongEngine,
  type AudioBackend,
  type Playlist,
  type Snapshot,
} from "@/audio";
import { forgetCompletions, isDone, READINGS_SESSION, useCompletions } from "@/inbox/completions";
import { completeSession, undoSession } from "@/inbox/session";
import { addDays, type Reminder } from "@/reminders/model";
import { useAccount } from "@/store/account";
import { forgetPrayerDays, usePrayerDays } from "@/store/prayerDays";
import { useReminders } from "@/store/reminders";
import { recordKeptOpen, watchPrayAlong } from "@/streak/record";
import { streakHere } from "@/streak/useStreak";

jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  useSegments: () => [],
  useRouter: () => ({}),
}));
let mockZone = "America/New_York";
jest.mock("@/screens/time", () => ({
  ...jest.requireActual<object>("@/screens/time"),
  deviceTimeZone: () => mockZone,
}));

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};
/** Saturday 12 December 2026, noon in New York. */
const NOON = Date.parse("2026-12-12T17:00:00.000Z");
const TODAY = "2026-12-12";
const YESTERDAY = "2026-12-11";
const MINUTE = 60_000;

const store = () => usePrayerDays.getState();
const days = () => store().days;
const shown = () => streakHere("u1");
const prayed = (id: string) => isDone(useCompletions.getState().items, id, TODAY);

const reminder = (id: string, over: Partial<Reminder>): Reminder => ({
  id,
  kind: "prayer",
  enabled: true,
  hour: 7,
  minute: 0,
  repeat: { kind: "daily" },
  ...over,
});
const MORNING = reminder("rem-morning", {
  prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
});
const EVENING = { ...MORNING, id: "rem-evening", hour: 21 };
const ROSARY = reminder("rem-rosary", { kind: "rosary" });
const HOUR = reminder("rem-hour", { kind: "hour", hourKey: "evening" });
const MOMENT = reminder("rem-moment", { kind: "moment" as never });

/** The page at `path`, opened a minute ago, has been kept open long enough. */
const keptOpen = (...paths: string[]) =>
  recordKeptOpen(paths, {
    since: performance.now() - MINUTE,
    startedAt: new Date(Date.now() - MINUTE),
  });

beforeAll(async () => {
  await usePrayerDays.persist.rehydrate();
});
/** Each test starts later than the one before it, as one day of an app that stays open does. */
let hour = 0;
beforeEach(() => {
  jest.useFakeTimers();
  jest.advanceTimersByTime(++hour * 60 * MINUTE);
  jest.setSystemTime(NOON);
  mockZone = "America/New_York";
  useAccount.setState({ user: EMMA, agreementRequired: false });
  useReminders.setState({ items: [MORNING, EVENING, ROSARY, HOUR, MOMENT] });
  forgetCompletions();
  forgetPrayerDays();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("Complete", () => {
  it("counts today at once, and once, and marks the prayer exactly as before", () => {
    expect(completeSession("rem-morning")).toBe(true);
    expect(prayed("rem-morning")).toBe(true);
    expect(days()).toEqual([TODAY]);
    expect(store().pending).toEqual({ [TODAY]: { op: "add" } });
    const same = store();
    // Already prayed: nothing changes, as before.
    expect(completeSession("rem-morning")).toBe(false);
    expect(store()).toBe(same);
    expect(useCompletions.getState().items).toHaveLength(1);
    // Nothing but the evidence of today is kept of it, and only on this phone.
    expect(store().marks[TODAY]!.evidence).toEqual(["done:rem-morning"]);
  });

  it("five days in a row are a streak of five", () => {
    for (let i = 4; i >= 0; i--) {
      jest.setSystemTime(NOON - i * 86_400_000);
      completeSession("rem-morning");
    }
    expect(shown()).toBe(5);
    expect(days()).toEqual([0, 1, 2, 3, 4].map((i) => addDays(TODAY, -i)));
  });

  it("the date is the phone's own, in its zone as it is now", () => {
    // A quarter past eleven at night in New York; already the 13th in Rome.
    jest.setSystemTime(Date.parse("2026-12-13T04:15:00.000Z"));
    completeSession("rem-morning");
    expect(days()).toEqual([TODAY]);
    mockZone = "Europe/Rome";
    completeSession("rem-evening");
    expect(days()).toEqual(["2026-12-13", TODAY]);
    expect(store().lastZone).toBe("Europe/Rome");
  });

  it("signed out, the prayer is marked as before and no day is kept", () => {
    useAccount.setState({ user: null });
    expect(completeSession("rem-morning")).toBe(true);
    expect(prayed("rem-morning")).toBe(true);
    expect(store()).toMatchObject({ owner: null, days: [] });
  });

  it("works as before even if the streak cannot be kept", () => {
    const real = store().record;
    usePrayerDays.setState({
      record: () => {
        throw new Error("full");
      },
    });
    expect(completeSession("rem-morning")).toBe(true);
    expect(prayed("rem-morning")).toBe(true);
    usePrayerDays.setState({ record: real });
  });

  it("a prayer removed from Saved, or its reminder deleted, changes nothing", () => {
    completeSession("rem-morning");
    useCompletions.getState().forget("rem-morning");
    useReminders.setState({ items: [] });
    expect(days()).toEqual([TODAY]);
  });
});

describe("Mark as not prayed", () => {
  it("takes the day away when nothing else was prayed, and gives it back when it is prayed", () => {
    completeSession("rem-morning");
    undoSession("rem-morning");
    expect(prayed("rem-morning")).toBe(false);
    expect(days()).toEqual([]);
    completeSession("rem-morning");
    expect(days()).toEqual([TODAY]);
  });

  it("leaves the day while another prayer was prayed on it", () => {
    completeSession("rem-morning");
    completeSession("rem-evening");
    undoSession("rem-morning");
    expect(days()).toEqual([TODAY]);
    undoSession("rem-evening");
    expect(days()).toEqual([]);
  });

  it("takes back that prayer's page kept open as well, by either address, and no other page", () => {
    completeSession("rem-morning");
    keptOpen("/prayers/hail-mary");
    expect(store().marks[TODAY]!.evidence).toEqual(["done:rem-morning", "open:/prayers/hail-mary"]);
    undoSession("rem-morning");
    expect(days()).toEqual([]);
    // The item has moved: the reminder keeps its old address.
    jest.advanceTimersByTime(2 * MINUTE);
    completeSession("rem-morning");
    keptOpen("/prayers/the-hail-mary", "/prayers/hail-mary");
    keptOpen("/prayers/our-father", "/prayers/our-father");
    expect(store().marks[TODAY]!.evidence).toEqual([
      "done:rem-morning",
      "open:/prayers/the-hail-mary /prayers/hail-mary",
      "open:/prayers/our-father",
    ]);
    undoSession("rem-morning");
    expect(store().marks[TODAY]!.evidence).toEqual(["open:/prayers/our-father"]);
    expect(days()).toEqual([TODAY]);
  });

  it.each([
    ["the Rosary", "rem-rosary", "/guides/how-to-pray-the-rosary"],
    ["an Hour", "rem-hour", "/hours/evening"],
    ["the day's readings", READINGS_SESSION, "/calendar"],
  ])("knows the page of %s", (_what, id, page) => {
    completeSession(id);
    keptOpen(page);
    expect(store().marks[TODAY]!.evidence).toHaveLength(2);
    undoSession(id);
    expect(days()).toEqual([]);
  });

  it("the page that was open when it was pressed does not count again; opened anew it does", () => {
    const since = performance.now();
    const startedAt = new Date();
    completeSession("rem-morning");
    jest.advanceTimersByTime(5_000);
    undoSession("rem-morning");
    jest.advanceTimersByTime(MINUTE);
    recordKeptOpen(["/prayers/hail-mary"], { since, startedAt });
    expect(days()).toEqual([]);
    recordKeptOpen(["/prayers/hail-mary"], { since: performance.now(), startedAt: new Date() });
    expect(days()).toEqual([TODAY]);
  });

  it("a moment of prayer, which has no page, is taken back by itself", () => {
    completeSession("rem-moment");
    undoSession("rem-moment");
    expect(days()).toEqual([]);
  });

  it("leaves a prayer prayed along to its end", () => {
    const along = watchPrayAlong();
    for (const state of ["preparing", "playing", "finished"] as const) along({ state });
    completeSession("rem-morning");
    undoSession("rem-morning");
    expect(days()).toEqual([TODAY]);
  });

  it("yesterday's streak stands when today is undone", () => {
    jest.setSystemTime(NOON - 86_400_000);
    completeSession("rem-morning");
    jest.setSystemTime(NOON);
    completeSession("rem-morning");
    expect(shown()).toBe(2);
    undoSession("rem-morning");
    expect(days()).toEqual([YESTERDAY]);
    expect(shown()).toBe(1);
  });
});

const PLAYLIST: Playlist = {
  title: "Hail Mary",
  album: null,
  lang: "en",
  voice: "female",
  rate: 1,
  total: 3,
  ready: 3,
  missing: 0,
  items: [
    { type: "clip", url: "https://etviafidei.com/api/pray-along/clip/1?v=1", ready: true },
    { type: "pause", ms: 1000 },
    { type: "clip", url: "https://etviafidei.com/api/pray-along/clip/2?v=1", ready: true },
  ],
};

/**
 * The app's engine over a native player that says only what the real one says: a clip ended, it
 * failed, an update (several a second while anything plays, also behind the lock screen).
 */
function player() {
  const native: { ended?: () => void; error?: () => void; tick?: () => void } = {};
  const nothing = () => undefined;
  const backend: AudioBackend = {
    playClip: nothing,
    position: () => 0,
    playSilence: nothing,
    cueSilence: nothing,
    pause: nothing,
    resume: nothing,
    setRate: nothing,
    stop: nothing,
    quit: () => undefined,
    lockScreen: nothing,
    onEnded: (f) => (native.ended = f),
    onError: (f) => (native.error = f),
    onRemote: nothing,
    onTick: (f) => (native.tick = f),
  };
  let locked = false;
  const engine = new PrayAlongEngine(
    backend,
    {
      load: async () => ({ playlist: PLAYLIST }),
      localClip: () => null,
      isOffline: () => false,
    },
    {
      now: () => performance.now(),
      // Behind the lock screen Android runs no JavaScript timer.
      setTimeout: (f, ms) => setTimeout(() => (locked ? undefined : f()), ms),
      clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
    },
  );
  engine.subscribe(watchPrayAlong());
  return {
    engine,
    start: async () => {
      await engine.start({ kind: "prayer", slug: "hail-mary" }, "Hail Mary", 1);
      expect(engine.state.state).toBe("playing");
    },
    /** The clip now playing comes to its end. */
    clipEnds: () => native.ended!(),
    clipFails: () => native.error!(),
    /** Time passes; behind the lock screen only the native player's updates come. */
    pass: (ms: number) => {
      jest.advanceTimersByTime(ms);
      if (locked) native.tick!();
    },
    lock: () => (locked = true),
  };
}

describe("Pray along", () => {
  it("counts when the last line has been prayed, not before, and not when it is stopped", async () => {
    const p = player();
    await p.start();
    p.clipEnds();
    p.pass(1000);
    expect(p.engine.state.index).toBe(2);
    expect(days()).toEqual([]);
    p.engine.stop();
    expect(days()).toEqual([]);
    // Again, to the end.
    await p.start();
    p.clipEnds();
    p.pass(1000);
    p.clipEnds();
    expect(p.engine.state.state).toBe("finished");
    expect(days()).toEqual([TODAY]);
    expect(store().marks[TODAY]!.evidence).toEqual(["along"]);
  });

  it("with the phone locked, where no JavaScript timer runs, it is recorded all the same, at once", async () => {
    const p = player();
    await p.start();
    p.lock();
    p.clipEnds();
    p.pass(1000);
    p.clipEnds();
    expect(p.engine.state.state).toBe("finished");
    // No timer, no promise: it is in the phone's list in the same instant.
    expect(days()).toEqual([TODAY]);
  });

  it("the speed changed after the end, which the player says again, is not another prayer", async () => {
    const p = player();
    await p.start();
    p.clipEnds();
    p.pass(1000);
    p.clipEnds();
    store().erase("u1", TODAY);
    p.engine.setRate(0.8);
    p.engine.stop();
    expect(days()).toEqual([]);
    // Prayed again, it is.
    await p.start();
    p.clipEnds();
    p.pass(1000);
    p.clipEnds();
    expect(days()).toEqual([TODAY]);
  });

  it("a clip that stops loading and is tried again, or a pause, does not lose the prayer", async () => {
    const p = player();
    await p.start();
    p.engine.pause();
    p.pass(30 * MINUTE);
    p.engine.resume();
    p.clipFails();
    expect(p.engine.state.state).toBe("waiting");
    p.pass(3000);
    p.clipEnds();
    p.pass(1000);
    p.clipEnds();
    expect(days()).toEqual([TODAY]);
  });

  it("a Rosary begun at 11:50 PM and ended after midnight counts for both days", async () => {
    jest.setSystemTime(Date.parse("2026-12-13T04:50:00.000Z"));
    const p = player();
    await p.start();
    // Paused and taken up again after midnight, it still began the day before.
    p.pass(5 * MINUTE);
    p.engine.pause();
    p.pass(10 * MINUTE);
    p.engine.resume();
    p.clipEnds();
    p.pass(5 * MINUTE);
    p.clipEnds();
    expect(days()).toEqual(["2026-12-13", TODAY]);
    // Prayed again the next morning, it counts for that day only.
    forgetPrayerDays();
    jest.setSystemTime(Date.parse("2026-12-14T13:00:00.000Z"));
    await p.start();
    p.clipEnds();
    p.pass(1000);
    p.clipEnds();
    expect(days()).toEqual(["2026-12-14"]);
  });

  it("never disturbs the player: whatever fails here, the prayer ends as before", async () => {
    const p = player();
    const real = store().record;
    usePrayerDays.setState({
      record: () => {
        throw new Error("full");
      },
    });
    await p.start();
    p.clipEnds();
    p.pass(1000);
    expect(() => p.clipEnds()).not.toThrow();
    expect(p.engine.state.state).toBe("finished");
    usePrayerDays.setState({ record: real });
  });

  it("the app's one player is the one that is watched", () => {
    const engine = getPlayer() as unknown as { set: (s: Partial<Snapshot>) => void };
    engine.set({ state: "preparing" });
    engine.set({ state: "playing", count: 1 });
    expect(days()).toEqual([]);
    engine.set({ state: "finished" });
    expect(days()).toEqual([TODAY]);
  });
});

it("nothing else is praying: a reminder, a bookmark, a journal, a goal or the app opened", () => {
  const root = path.join(__dirname, "..");
  const files = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
      const file = `${dir}/${e.name}`;
      return e.isDirectory() ? files(file) : /\.tsx?$/.test(file) ? [file] : [];
    });
  const code = [...files("src"), ...files("app")].map(
    (file) => [file, fs.readFileSync(path.join(root, file), "utf8")] as const,
  );
  /** The files that call `name`, but for the one it is written in. */
  const callersOf = (name: string, home: string) =>
    code
      .filter(([file, text]) => file !== home && new RegExp(`\\b${name}\\(`).test(text))
      .map(([file]) => file.replace("(explore,parish,content,profile)", "*"))
      .sort();
  // The three signs, each called in the one place where it happens.
  expect(callersOf("recordCompleted", "src/streak/record.ts")).toEqual(["src/inbox/session.ts"]);
  expect(callersOf("watchPrayAlong", "src/streak/record.ts")).toEqual(["src/audio/index.ts"]);
  expect(callersOf("recordKeptOpen", "src/streak/record.ts")).toEqual([
    "src/streak/usePrayedHere.ts",
  ]);
  // Complete is a button on a prayer's page and on its card in Saved, and nothing else.
  expect(callersOf("completeSession", "src/inbox/session.ts")).toEqual([
    "src/inbox/SessionComplete.tsx",
    "src/mycontent/PrayingCard.tsx",
  ]);
  // The pages kept open: an item's, today's readings and an Hour.
  expect(callersOf("usePrayedHere", "src/streak/usePrayedHere.ts")).toEqual([
    "app/(tabs)/*/calendar.tsx",
    "app/(tabs)/*/hours/[hour].tsx",
    "src/screens/ItemScreen.tsx",
  ]);
  // And nobody writes a day past them.
  const writers = code.filter(
    ([, text]) => /\busePrayerDays\b/.test(text) && /\.record\(/.test(text),
  );
  expect(writers.map(([file]) => file)).toEqual(["src/streak/record.ts"]);
});
