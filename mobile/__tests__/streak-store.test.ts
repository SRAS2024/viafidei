/**
 * The prayer streak's store (1.4, design D6; src/store/prayerDays.ts): what a prayer adds, what
 * "Mark as not prayed" takes back, the queue that waits for the account, and what is kept on the
 * phone across launches. The calls to the account are in streak-sync.test.ts, what records a
 * prayer in streak-signals.test.ts and streak-open-page.test.tsx.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { addDays } from "@/reminders/model";
import { PATIENCE_MS } from "@/store/phone";
import {
  cleanPrayerDays,
  giveBackPrayerDays,
  keepPrayerDaysOf,
  forgetPrayerDays,
  PRAYER_DAYS_STORAGE_KEY,
  prayerDaysWaiting,
  takeUnsentPrayerDays,
  usePrayerDays,
  whenPrayerDaysRead,
  withWaiting,
  type PrayerDaysState,
} from "@/store/prayerDays";
import { datesToRecord } from "@/streak/days";

const EMMA = "u1";
const MARCUS = "u2";
const NY = "America/New_York";
const LA = "America/Los_Angeles";
const SYD = "Australia/Sydney";
const TODAY = "2026-12-12";
const dates = { today: TODAY, there: TODAY };

const store = () => usePrayerDays.getState();
/** What is kept on the phone now (the last write). */
async function keptOnPhone(): Promise<{ state: Record<string, unknown> } | null> {
  const raw = await AsyncStorage.getItem(PRAYER_DAYS_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as { state: Record<string, unknown> }) : null;
}
/** A prayer prayed today, as src/streak/record.ts records it. */
function pray(
  evidence: string,
  over: { today?: string; there?: string; zone?: string; owner?: string } = {},
) {
  const { today = TODAY, there = today, zone = NY, owner = EMMA } = over;
  const s = store();
  const days = datesToRecord(s.owner === owner ? s.days : [], today, there);
  s.record(owner, { today, days, evidence, zone });
}
const undo = (evidence: string, today = TODAY, owner = EMMA) =>
  store().takeBack(owner, today, (e) => e === evidence);
/** The account's days are these, and nothing waits. */
function synced(days: string[], owner = EMMA) {
  forgetPrayerDays();
  store().answered(owner, days, null, dates);
}

beforeAll(async () => {
  await usePrayerDays.persist.rehydrate();
});
beforeEach(() => forgetPrayerDays());

describe("a prayer is prayed", () => {
  it("adds today, newest first, and waits for the account", () => {
    synced(["2026-12-11", "2026-12-10"]);
    const before = store().edits;
    pray("done:rem-1");
    expect(store().days).toEqual([TODAY, "2026-12-11", "2026-12-10"]);
    expect(store().pending).toEqual({ [TODAY]: { op: "add" } });
    expect(store().lastZone).toBe(NY);
    expect(store().edits).toBe(before + 1);
    expect(prayerDaysWaiting(false)).toBe(true);
    // Held by the Agreement, a prayer is not something the account would take.
    expect(prayerDaysWaiting(true)).toBe(false);
  });

  it("a second prayer that day only adds its evidence; the same one again changes nothing", () => {
    pray("done:rem-1");
    const edits = store().edits;
    pray("open:/prayers/hail-mary");
    expect(store().days).toEqual([TODAY]);
    expect(store().marks[TODAY]!.evidence).toEqual(["done:rem-1", "open:/prayers/hail-mary"]);
    expect(store().edits).toBe(edits);
    const same = store();
    const told = jest.fn();
    const stop = usePrayerDays.subscribe(told);
    pray("open:/prayers/hail-mary");
    stop();
    expect(store()).toBe(same);
    expect(told).not.toHaveBeenCalled();
  });

  it("a day the account already had (prayed on another phone) is not added again", () => {
    synced([TODAY, "2026-12-11"]);
    pray("done:rem-1");
    expect(store().pending).toEqual({});
    expect(store().marks[TODAY]).toEqual({ evidence: ["done:rem-1"], added: [], zoneBefore: null });
  });

  it("keeps the evidence of yesterday, today and tomorrow only", () => {
    for (let i = -3; i <= 0; i++) pray("along", { today: addDays(TODAY, i) });
    expect(Object.keys(store().marks).sort()).toEqual(["2026-12-11", TODAY]);
    expect(store().days).toHaveLength(4);
    // Flown east over the date line, it is the day before again: the mark of the 12th stays.
    pray("along", { today: "2026-12-11", there: TODAY, zone: LA });
    expect(Object.keys(store().marks).sort()).toEqual(["2026-12-11", TODAY]);
  });

  it("never takes what is not a day, and never mixes two members' days", () => {
    const same = store();
    store().record(EMMA, { today: "tomorrow", days: ["tomorrow"], evidence: "along", zone: NY });
    expect(store()).toBe(same);
    pray("along");
    pray("along", { owner: MARCUS, today: "2026-12-13" });
    expect(store().owner).toBe(MARCUS);
    expect(store().days).toEqual(["2026-12-13"]);
    expect(store().pending).toEqual({ "2026-12-13": { op: "add" } });
    expect(Object.keys(store().marks)).toEqual(["2026-12-13"]);
  });
});

describe("Mark as not prayed", () => {
  it("leaves the day while anything else says that it was prayed", () => {
    pray("done:rem-1");
    pray("along");
    undo("done:rem-1");
    expect(store().days).toEqual([TODAY]);
    expect(store().marks[TODAY]!.evidence).toEqual(["along"]);
  });

  it("takes the day away with its last evidence: in silence if the account never heard of it", () => {
    synced(["2026-12-11"]);
    pray("done:rem-1");
    undo("done:rem-1");
    expect(store().days).toEqual(["2026-12-11"]);
    expect(store().pending).toEqual({});
    expect(store().marks).toEqual({});
    expect(store().lastZone).toBeNull();
  });

  it("tells the account when it may have heard of it, even if its answer was lost", () => {
    pray("done:rem-1");
    expect(store().nextChange(false)).toMatchObject({ add: [TODAY] });
    undo("done:rem-1");
    expect(store().pending).toEqual({ [TODAY]: { op: "remove" } });
    expect(store().days).toEqual([]);
    // Prayed again: added, and still known to the account if it is undone once more.
    pray("done:rem-1");
    expect(store().pending).toEqual({ [TODAY]: { op: "add", sent: true } });
    undo("done:rem-1");
    expect(store().pending).toEqual({ [TODAY]: { op: "remove" } });
  });

  it("leaves a day that this phone did not add", () => {
    synced([TODAY]);
    pray("done:rem-1");
    undo("done:rem-1");
    expect(store().days).toEqual([TODAY]);
    expect(store().pending).toEqual({});
  });

  it("after the account's answer, the day it took is removed from it", () => {
    pray("done:rem-1");
    const change = store().nextChange(false);
    store().answered(EMMA, [TODAY], change, dates);
    expect(store().pending).toEqual({});
    undo("done:rem-1");
    expect(store().days).toEqual([]);
    expect(store().pending).toEqual({ [TODAY]: { op: "remove" } });
  });

  it("a prayer over midnight takes back both days, but not one with a prayer of its own", () => {
    // Begun yesterday, ended today: both days, on the strength of one prayer.
    store().record(EMMA, {
      today: TODAY,
      days: [TODAY, "2026-12-11"],
      evidence: "open:/prayers/hail-mary",
      zone: NY,
    });
    undo("open:/prayers/hail-mary");
    expect(store().days).toEqual([]);
    // The same, with yesterday prayed for itself as well.
    pray("along", { today: "2026-12-11" });
    store().record(EMMA, {
      today: TODAY,
      days: [TODAY, "2026-12-11"],
      evidence: "open:/prayers/hail-mary",
      zone: NY,
    });
    undo("open:/prayers/hail-mary");
    expect(store().days).toEqual(["2026-12-11"]);
    // Nor one lived and prayed a second time after it: from Sydney back to Los Angeles.
    forgetPrayerDays();
    store().record(EMMA, {
      today: TODAY,
      days: [TODAY, "2026-12-11"],
      evidence: "done:rem-1",
      zone: SYD,
    });
    pray("along", { today: "2026-12-11", there: TODAY, zone: LA });
    undo("done:rem-1");
    expect(store().days).toEqual(["2026-12-11"]);
  });

  it("after a flight over the date line, undone and prayed again, the streak still goes on", () => {
    pray("along", { today: "2026-12-13", zone: LA });
    pray("along", { today: "2026-12-14", zone: LA });
    const landed = { today: "2026-12-16", there: "2026-12-15", zone: SYD };
    pray("done:rem-1", landed);
    expect(store().days).toEqual(["2026-12-16", "2026-12-15", "2026-12-14", "2026-12-13"]);
    undo("done:rem-1", "2026-12-16");
    expect(store().days).toEqual(["2026-12-14", "2026-12-13"]);
    // The zone of the prayer before it, or the skipped day could not be filled in again.
    expect(store().lastZone).toBe(LA);
    pray("done:rem-1", landed);
    expect(store().days).toEqual(["2026-12-16", "2026-12-15", "2026-12-14", "2026-12-13"]);
  });

  it("does nothing for another member, another day or a prayer that was not prayed", () => {
    pray("done:rem-1");
    const same = store();
    undo("done:rem-1", TODAY, MARCUS);
    undo("done:rem-1", "2026-12-11");
    undo("done:rem-2");
    expect(store()).toBe(same);
  });
});

describe("what waits for the account", () => {
  it("what changed while it was on its way waits for the next call", () => {
    pray("done:rem-1");
    const change = store().nextChange(false)!;
    expect(change).toMatchObject({ clear: null, remove: [], add: [TODAY] });
    // Undone before the answer, which still has the day.
    undo("done:rem-1");
    store().answered(EMMA, [TODAY], change, dates);
    expect(store().days).toEqual([]);
    expect(store().pending).toEqual({ [TODAY]: { op: "remove" } });
    const next = store().nextChange(false)!;
    expect(next).toMatchObject({ remove: [TODAY], add: [] });
    store().answered(EMMA, [], next, dates);
    expect(store().pending).toEqual({});
    expect(store().nextChange(false)).toBeNull();
  });

  it("held by the Agreement, only what erases or takes back may go", () => {
    synced(["2026-12-11"]);
    pray("along");
    expect(store().nextChange(true)).toBeNull();
    // Asked, it is not marked as sent: the account has not heard of it.
    expect(store().pending).toEqual({ [TODAY]: { op: "add" } });
    store().erase(EMMA, TODAY);
    pray("along");
    expect(store().nextChange(true)).toMatchObject({ clear: { on: TODAY }, add: [], remove: [] });
  });

  it("more than 400 days go in several calls, the newest first", () => {
    const days = Array.from({ length: 1001 }, (_, i) => addDays(TODAY, -i));
    usePrayerDays.setState({
      owner: EMMA,
      days,
      pending: Object.fromEntries(days.map((d) => [d, { op: "add" as const }])),
    });
    const sizes: number[] = [];
    let change = store().nextChange(false);
    const account = new Set<string>();
    while (change) {
      sizes.push(change.add.length);
      expect(change.add[0]).toBe(days[sizes.slice(0, -1).reduce((a, b) => a + b, 0)]);
      for (const d of change.add) account.add(d);
      store().answered(EMMA, [...account].sort().reverse(), change, dates);
      expect(store().days).toEqual(days);
      change = store().nextChange(false);
    }
    expect(sizes).toEqual([400, 400, 201]);
  });

  it("an answer that says nothing new changes nothing: no write, nothing drawn", () => {
    synced([TODAY, "2026-12-11"]);
    const same = store();
    const told = jest.fn();
    const stop = usePrayerDays.subscribe(told);
    store().answered(EMMA, ["2026-12-11", TODAY], null, dates);
    stop();
    expect(store()).toBe(same);
    expect(told).not.toHaveBeenCalled();
  });

  it("an answer for another member is not taken", () => {
    synced([TODAY]);
    store().answered(MARCUS, ["2026-01-01"], null, dates);
    expect(store().owner).toBe(EMMA);
    expect(store().days).toEqual([TODAY]);
  });

  it("a streak the account let go after two months unheard is sent again whole", () => {
    const days = Array.from({ length: 100 }, (_, i) => addDays(TODAY, -i));
    const unheard = days.slice(0, 61);
    usePrayerDays.setState({
      owner: EMMA,
      days,
      pending: Object.fromEntries(unheard.map((d) => [d, { op: "add" as const }])),
    });
    const change = store().nextChange(false)!;
    // Its clean-up has taken the first 39 days; the rest are what it was sent.
    store().answered(EMMA, unheard, change, dates);
    expect(store().days).toEqual(days);
    const again = store().nextChange(false)!;
    expect(again.add).toEqual(days.slice(61));
    store().answered(EMMA, days, again, dates);
    expect([store().days, store().pending]).toEqual([days, {}]);
  });

  it("marked as not prayed on another phone, a day prayed here as well stands, until it is undone here", () => {
    // The other phone prayed today first; then this one did.
    synced([TODAY, "2026-12-11"]);
    pray("done:rosary");
    expect(store().pending).toEqual({});
    store().answered(EMMA, ["2026-12-11"], null, dates);
    expect(store().days).toEqual([TODAY, "2026-12-11"]);
    const again = store().nextChange(false)!;
    expect(again).toMatchObject({ clear: null, remove: [], add: [TODAY] });
    store().answered(EMMA, [TODAY, "2026-12-11"], again, dates);
    expect(store().pending).toEqual({});
    undo("done:rosary");
    expect(store().days).toEqual(["2026-12-11"]);
    expect(store().nextChange(false)).toMatchObject({ remove: [TODAY], add: [] });
  });

  it("erased on another phone, a day prayed here as well is not brought back", () => {
    synced([TODAY, "2026-12-11"]);
    pray("done:rosary");
    store().answered(EMMA, [], null, dates);
    expect([store().days, store().pending]).toEqual([[], {}]);
  });

  it("a day the account leaves out (a clock that was wrong) is let go, and not sent again", () => {
    synced([TODAY, "2026-12-11"]);
    pray("done:rosary", { today: "2026-12-13" });
    const change = store().nextChange(false)!;
    expect(change.add).toEqual(["2026-12-13"]);
    store().answered(EMMA, [TODAY, "2026-12-11"], change, dates);
    expect([store().days, store().pending]).toEqual([[TODAY, "2026-12-11"], {}]);
    store().answered(EMMA, [TODAY, "2026-12-11"], null, dates);
    expect([store().days, store().pending]).toEqual([[TODAY, "2026-12-11"], {}]);
  });

  it("days taken back or erased on another phone are not brought back", () => {
    const days = Array.from({ length: 30 }, (_, i) => addDays(TODAY, -i));
    synced(days);
    // Undone there today, then erased there altogether.
    store().answered(EMMA, days.slice(1), null, dates);
    expect(store().days).toEqual(days.slice(1));
    store().answered(EMMA, [], null, dates);
    expect([store().days, store().pending]).toEqual([[], {}]);
  });
});

describe("Erase prayer streak", () => {
  it("leaves nothing here at once, and waits until the account has heard of it", () => {
    synced([TODAY, "2026-12-11"]);
    pray("done:rem-1");
    store().erase(EMMA, TODAY);
    expect(store()).toMatchObject({
      owner: EMMA,
      days: [],
      pending: {},
      marks: {},
      lastZone: null,
      clear: { on: TODAY },
    });
    expect(prayerDaysWaiting(true)).toBe(true);
    const change = store().nextChange(false)!;
    store().answered(EMMA, [], change, dates);
    expect(store().clear).toBeNull();
    expect(prayerDaysWaiting(false)).toBe(false);
  });

  it("an answer on its way when it was asked for brings nothing back", () => {
    synced([TODAY, "2026-12-11"]);
    pray("along", { today: "2026-12-13" });
    const change = store().nextChange(false)!;
    store().erase(EMMA, TODAY);
    store().answered(EMMA, ["2026-12-13", TODAY, "2026-12-11"], change, dates);
    expect(store().days).toEqual([]);
    expect(store().clear).toEqual({ on: TODAY });
    // Erased again while the first erase was on its way: the second is sent as well.
    const first = store().nextChange(false)!;
    store().erase(EMMA, TODAY);
    store().answered(EMMA, [], first, dates);
    expect(store().clear).toEqual({ on: TODAY });
  });

  it("a prayer after it starts the streak again, and goes with it in one change", () => {
    synced([TODAY, "2026-12-11"]);
    store().erase(EMMA, TODAY);
    pray("along");
    expect(store().days).toEqual([TODAY]);
    expect(store().nextChange(false)).toMatchObject({ clear: { on: TODAY }, add: [TODAY] });
  });

  it("waiting for days, it takes only the days up to the one it was asked for", () => {
    synced(["2026-12-10", "2026-12-09"]);
    store().erase(EMMA, "2026-12-10");
    const clear = store().clear!;
    store().eraseUpTo(clear, [TODAY, "2026-12-11", "2026-12-10", "2026-12-09"]);
    expect(store().clear).toBeNull();
    expect(store().days).toEqual([TODAY, "2026-12-11"]);
    expect(store().nextChange(true)).toMatchObject({
      clear: null,
      remove: ["2026-12-10", "2026-12-09"],
    });
    // Asked for again meanwhile: the new one stands.
    store().erase(EMMA, TODAY);
    store().eraseUpTo(clear, [TODAY]);
    expect(store().clear).toEqual({ on: TODAY });
  });
});

describe("signing out, another member, a deleted account", () => {
  it("only days the account has not heard of go on the shelf, with their marks, and come back once", () => {
    synced(["2026-12-11", "2026-12-10"]);
    // Everything is in the account: there is nothing to put away.
    expect(takeUnsentPrayerDays(EMMA)).toBeNull();
    pray("along");
    const part = takeUnsentPrayerDays(EMMA)!;
    expect(part).toEqual({
      pending: { [TODAY]: { op: "add" } },
      clear: null,
      lastZone: NY,
      marks: { [TODAY]: { evidence: ["along"], added: [TODAY], zoneBefore: null } },
    });
    // Taking does not wipe, and is for their owner alone.
    expect(store().days).toEqual([TODAY, "2026-12-11", "2026-12-10"]);
    expect(takeUnsentPrayerDays(MARCUS)).toBeNull();
    forgetPrayerDays();
    expect(store()).toMatchObject({ owner: null, days: [], pending: {}, marks: {} });
    // The same member again, the app stopped in between: what waits goes up, the rest comes back.
    const read = JSON.parse(JSON.stringify(part)) as unknown;
    giveBackPrayerDays(EMMA, read);
    const once = store();
    giveBackPrayerDays(EMMA, read);
    expect(store()).toMatchObject({ owner: EMMA, days: [TODAY], pending: once.pending });
    expect(keepPrayerDaysOf(EMMA)).toBe(false);
    const change = store().nextChange(false)!;
    expect(change.add).toEqual([TODAY]);
    store().answered(EMMA, [TODAY, "2026-12-11", "2026-12-10"], change, dates);
    expect(store().days).toEqual([TODAY, "2026-12-11", "2026-12-10"]);
    // "Mark as not prayed" still knows what it takes back.
    undo("along");
    expect(store().days).toEqual(["2026-12-11", "2026-12-10"]);
  });

  it("given back, what was recorded here since stands, and an erase asked for since is not undone", () => {
    pray("along", { today: "2026-12-11" });
    const part = takeUnsentPrayerDays(EMMA)!;
    forgetPrayerDays();
    pray("done:rem-1", { zone: LA });
    giveBackPrayerDays(EMMA, part);
    expect(store()).toMatchObject({
      days: [TODAY, "2026-12-11"],
      lastZone: LA,
      marks: { [TODAY]: { evidence: ["done:rem-1"] }, "2026-12-11": { evidence: ["along"] } },
    });
    store().erase(EMMA, TODAY);
    giveBackPrayerDays(EMMA, part);
    expect(store()).toMatchObject({ days: [], pending: {}, clear: { on: TODAY } });
    // An erase that was never sent comes back too: nothing the account has is shown meanwhile.
    const erased = takeUnsentPrayerDays(EMMA)!;
    synced(["2026-12-11"]);
    giveBackPrayerDays(EMMA, erased);
    expect(store()).toMatchObject({ days: [], clear: { on: TODAY } });
    // Whatever is on the disk, only what is well formed is taken.
    forgetPrayerDays();
    giveBackPrayerDays(EMMA, { pending: { "2026-13-40": { op: "add" }, x: 1 }, marks: 7 });
    expect(store()).toMatchObject({ days: [], pending: {}, marks: {} });
    for (const junk of [null, "text", 3, []]) giveBackPrayerDays(EMMA, junk);
    expect(store()).toMatchObject({ days: [], pending: {}, marks: {} });
  });

  it("another member never sees nor receives them; a deleted account leaves nothing", () => {
    pray("along");
    expect(keepPrayerDaysOf(MARCUS)).toBe(true);
    expect(store()).toMatchObject({
      owner: null,
      days: [],
      pending: {},
      marks: {},
      lastZone: null,
    });
    expect(keepPrayerDaysOf(MARCUS)).toBe(false);
    pray("along");
    store().erase(EMMA, TODAY);
    forgetPrayerDays();
    expect(store()).toMatchObject({ owner: null, days: [], pending: {}, clear: null });
  });
});

describe("what is kept on the phone", () => {
  it("the dates, what waits, and what never leaves the phone; nothing of the prayers' words", async () => {
    pray("done:rem-1");
    await new Promise((r) => setImmediate(r));
    const kept = await keptOnPhone();
    expect(kept!.state).toEqual({
      owner: EMMA,
      days: [TODAY],
      pending: { [TODAY]: { op: "add" } },
      clear: null,
      lastZone: NY,
      marks: { [TODAY]: { evidence: ["done:rem-1"], added: [TODAY], zoneBefore: null } },
    });
  });

  it("only what is well formed comes back, and the days always hold what waits", () => {
    const cleaned = cleanPrayerDays({
      owner: EMMA,
      days: ["2026-12-10", "2026-12-32", 7, "2026-12-11", "2026-12-09"],
      pending: {
        [TODAY]: { op: "add", sent: true, more: 1 },
        "2026-12-09": { op: "remove", sent: "yes" },
        "2026-12-08": { op: "keep" },
        never: { op: "add" },
        "2026-12-07": null,
      },
      clear: { on: "someday" },
      lastZone: 5,
      marks: {
        [TODAY]: { evidence: ["along", 3, ""], added: [TODAY, "x"], zoneBefore: NY },
        "2026-12-11": { evidence: [], added: [] },
        never: { evidence: ["along"] },
      },
    });
    expect(cleaned).toEqual({
      owner: EMMA,
      days: [TODAY, "2026-12-11", "2026-12-10"],
      pending: { [TODAY]: { op: "add", sent: true }, "2026-12-09": { op: "remove" } },
      clear: null,
      lastZone: null,
      marks: { [TODAY]: { evidence: ["along"], added: [TODAY], zoneBefore: NY } },
    });
    const nothing = { owner: null, days: [], pending: {}, clear: null, lastZone: null, marks: {} };
    for (const bad of [
      null,
      undefined,
      "x",
      3,
      [],
      { days: [TODAY] },
      { owner: "", days: [TODAY] },
    ]) {
      expect(cleanPrayerDays(bad)).toEqual(nothing);
    }
    expect(cleanPrayerDays({ owner: EMMA, clear: { on: TODAY } }).clear).toEqual({ on: TODAY });
    expect(withWaiting([TODAY], { [TODAY]: { op: "remove" } })).toEqual([]);
  });
});

describe("a prayer in the first moments after a launch", () => {
  const KEPT = JSON.stringify({
    version: 1,
    state: {
      owner: EMMA,
      days: ["2026-12-11", "2026-12-10"],
      pending: {},
      clear: null,
      lastZone: NY,
      marks: {},
    },
  });
  type Fresh = {
    usePrayerDays: { getState: () => PrayerDaysState; persist: { hasHydrated: () => boolean } };
    whenPrayerDaysRead: typeof whenPrayerDaysRead;
  };
  /** The store as a new launch makes it: what was kept has not been read yet. */
  function launch(read: () => Promise<string | null>): Fresh {
    let fresh: Fresh;
    jest.isolateModules(() => {
      const storage = jest.requireMock<typeof AsyncStorage>(
        "@react-native-async-storage/async-storage",
      );
      jest.spyOn(storage, "getItem").mockImplementation(read);
      fresh = jest.requireActual<Fresh>("@/store/prayerDays");
    });
    return fresh!;
  }
  const todays = { today: TODAY, days: [TODAY], evidence: "done:rem-1", zone: NY };

  it("is added to the days that were kept, not written over them", async () => {
    const app = launch(async () => KEPT);
    expect(app.usePrayerDays.getState().days).toEqual([]);
    app.whenPrayerDaysRead(() => app.usePrayerDays.getState().record(EMMA, todays));
    expect(app.usePrayerDays.getState().days).toEqual([]);
    await new Promise((r) => setImmediate(r));
    expect(app.usePrayerDays.getState().days).toEqual([TODAY, "2026-12-11", "2026-12-10"]);
    // From then on it is recorded at once.
    app.whenPrayerDaysRead(() =>
      app.usePrayerDays
        .getState()
        .record(EMMA, { ...todays, today: "2026-12-13", days: ["2026-12-13"] }),
    );
    expect(app.usePrayerDays.getState().days[0]).toBe("2026-12-13");
  });

  it("is recorded even when what was kept cannot be read", async () => {
    jest.useFakeTimers({ now: Date.now() });
    const app = launch(async () => {
      throw new Error("disk");
    });
    app.whenPrayerDaysRead(() => app.usePrayerDays.getState().record(EMMA, todays));
    // The phone is asked several times before the streak begins anew (src/store/phone.ts).
    await jest.advanceTimersByTimeAsync(PATIENCE_MS);
    jest.useRealTimers();
    expect(app.usePrayerDays.persist.hasHydrated()).toBe(true);
    expect(app.usePrayerDays.getState().days).toEqual([TODAY]);
  });
});
