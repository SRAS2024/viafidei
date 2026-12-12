/**
 * The days of prayer follow the account (1.4; src/sync/prayerDays.ts), through the app's own
 * client and against a website that keeps every rule of docs/api-v1.md §7.10: what is sent and
 * when, what happens offline, with a lost answer, an older website, too many requests or the
 * Agreement waiting, and between two phones and two members.
 */
import { onAgreementPrompt, resetAgreementPrompt } from "@/account/agreementPrompt";
import { AccountApi } from "@/api/account";
import { ApiClient } from "@/api/client";
import { addDays, civil, daysFrom } from "@/reminders/model";
import { useAccount } from "@/store/account";
import { forgetPrayerDays, usePrayerDays } from "@/store/prayerDays";
import { recordCompleted, takeBackCompleted } from "@/streak/record";
import { streakHere } from "@/streak/useStreak";
import { setAccountApi, syncPrayerDays } from "@/sync/account";
import { atMost } from "@/sync/atMost";

jest.mock("expo-router", () => ({ useFocusEffect: () => undefined }));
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
const MARCUS = { ...EMMA, id: "u2", email: "marcus.bryan@example.com", firstName: "Marcus" };
/** A Saturday morning in New York. */
const NOON = Date.parse("2026-12-12T17:00:00.000Z");
const TODAY = "2026-12-12";
const DAY = 86_400_000;

type Body = { clear?: boolean; remove?: string[]; add?: string[] };
type Call = { method: string; url: string; body: Body | null; member: string };

/** The website's /api/v1/me/prayer-days, as built (src/lib/api-v1/prayer-days.ts there). */
class Website {
  kept = new Map<string, Set<string>>();
  calls: Call[] = [];
  /** The member accepted the current Agreement. */
  agreed = true;
  /** It cannot be asked, or answers this status whatever is asked. */
  down: "offline" | "lost answer" | "a login page" | 404 | 429 | 500 | null = null;
  /** An answer waits for this (a slow network). */
  slow: Promise<void> | null = null;

  of(member: string): Set<string> {
    if (!this.kept.has(member)) this.kept.set(member, new Set());
    return this.kept.get(member)!;
  }
  list = (member = EMMA.id) => [...this.of(member)].sort().reverse();
  /** What was asked, shortly: "GET", or the body of a change. */
  get asked(): (string | Body)[] {
    return this.calls.map((c) => c.body ?? c.method);
  }

  private static real(d: unknown): boolean {
    return (
      typeof d === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      d >= "1970-01-01" &&
      d <= "2099-12-31" &&
      new Date(`${d}T00:00:00.000Z`).toISOString().slice(0, 10) === d
    );
  }

  private change(member: string, raw: string): Response {
    if (raw.length > 16 * 1024) return error(413, "too_large");
    const { clear = false, remove = [], add = [] } = JSON.parse(raw) as Body;
    for (const list of [remove, add]) {
      if (!Array.isArray(list) || list.length > 400 || !list.every(Website.real)) {
        return error(400, "invalid_request");
      }
    }
    if (add.length && !this.agreed) return error(403, "forbidden", "agreement_required");
    const days = this.of(member);
    if (clear) days.clear();
    for (const d of remove) days.delete(d);
    const latest = civil(new Date(), "Pacific/Kiritimati");
    for (const d of add) if (d <= latest && d >= addDays(latest, -400)) days.add(d);
    return answer(200, { days: this.list(member) });
  }

  /** The daily clean-up: a streak goes whole once its last day is more than 60 days ago. */
  cleanUp(member = EMMA.id): void {
    const today = civil(new Date(), "UTC");
    const days = this.list(member);
    let last: string | null = null;
    for (const d of days) {
      if (last === null || !days.includes(addDays(d, 1))) last = d;
      if (daysFrom(last, today) > 60) this.of(member).delete(d);
    }
  }

  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const headers = init?.headers as Record<string, string>;
    const member = (headers.Authorization ?? "").replace("Bearer ", "");
    const raw = (init?.body as string | undefined) ?? null;
    const method = init?.method ?? "GET";
    this.calls.push({ method, url, body: raw ? (JSON.parse(raw) as Body) : null, member });
    if (this.down === "offline") throw new TypeError("Network request failed");
    if (this.down === "a login page") return new Response("<html>Wi-Fi login</html>");
    if (typeof this.down === "number") return error(this.down, "x");
    const res =
      method === "GET" ? answer(200, { days: this.list(member) }) : this.change(member, raw!);
    if (this.slow) await this.slow;
    if (this.down === "lost answer") throw new TypeError("The network connection was lost");
    return res;
  };
}
const answer = (status: number, data: unknown) => new Response(JSON.stringify(data), { status });
const error = (status: number, code: string, reason?: string) =>
  answer(status, { error: { code, message: "", ...(reason ? { reason } : null) } });

let website: Website;
/** The Agreement was asked to open, and why. */
let opened: string[];
const store = () => usePrayerDays.getState();
const shown = () => streakHere(useAccount.getState().user?.id ?? null);
const waits = () => Object.entries(store().pending).map(([d, p]) => `${p.op} ${d}`);
const signedInAs = (user: typeof EMMA | null, agreementRequired = false) =>
  useAccount.setState({ user, agreementRequired });

beforeAll(async () => {
  await usePrayerDays.persist.rehydrate();
});
beforeEach(() => {
  jest.useFakeTimers({ now: NOON });
  mockZone = "America/New_York";
  forgetPrayerDays();
  signedInAs(EMMA);
  resetAgreementPrompt();
  opened = [];
  onAgreementPrompt((why) => opened.push(why));
  website = new Website();
  const client = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "en",
    fetch: website.fetch as never,
    cache: null,
    sleep: async () => undefined,
    getAccessToken: async () => useAccount.getState().user?.id ?? null,
  });
  setAccountApi(new AccountApi(client, {} as never, (n) => new Uint8Array(n)));
});
afterEach(() => {
  // Whatever happened, no date was ever part of an address, and the Agreement never opened.
  for (const c of website.calls) {
    expect(c.url).toBe("https://etviafidei.com/api/v1/me/prayer-days");
  }
  expect(opened).toEqual([]);
  onAgreementPrompt(null);
  jest.useRealTimers();
});

describe("the account and the phone", () => {
  it("nothing waits: the account is asked, and its days are the phone's (a new phone, a reinstall)", async () => {
    for (let i = 0; i < 5; i++) website.of("u1").add(addDays(TODAY, -i));
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET"]);
    expect(store().days).toEqual(website.list());
    expect(shown()).toBe(5);
  });

  it("a day prayed here goes in one call, whose answer is the merged list", async () => {
    website.of("u1").add("2026-12-11").add("2026-12-10");
    recordCompleted("rem-1");
    expect(shown()).toBe(1);
    await syncPrayerDays();
    expect(website.asked).toEqual([{ add: [TODAY] }]);
    expect(website.calls[0]).toMatchObject({ method: "PATCH", member: "u1" });
    expect(store().days).toEqual([TODAY, "2026-12-11", "2026-12-10"]);
    expect(shown()).toBe(3);
    expect(waits()).toEqual([]);
    // The next time there is nothing to send.
    await syncPrayerDays();
    expect(website.asked.slice(1)).toEqual(["GET"]);
  });

  it("marked as not prayed, the account is told; prayed and undone before it heard, it is not", async () => {
    recordCompleted("rem-1");
    takeBackCompleted("rem-1", null);
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET"]);
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(website.list()).toEqual([TODAY]);
    takeBackCompleted("rem-1", null);
    await syncPrayerDays();
    expect(website.asked.at(-1)).toEqual({ remove: [TODAY] });
    expect([website.list(), store().days, waits()]).toEqual([[], [], []]);
  });

  it("two phones pray the same streak: each has every day after its next sync", async () => {
    website.of("u1").add("2026-12-10");
    await syncPrayerDays();
    // The other phone prays on the 11th and, as this one does, on the 12th.
    website.of("u1").add("2026-12-11").add(TODAY);
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(store().days).toEqual([TODAY, "2026-12-11", "2026-12-10"]);
    expect(shown()).toBe(3);
  });

  it("two phones pray on one day, and one marks its prayer as not prayed: the day stands", async () => {
    website.of("u1").add("2026-12-11").add(TODAY);
    await syncPrayerDays();
    recordCompleted("rem-1");
    // The other phone, which had added the day, takes it back.
    website.of("u1").delete(TODAY);
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET", "GET", { add: [TODAY] }]);
    expect(website.list()).toEqual([TODAY, "2026-12-11"]);
    expect([shown(), waits()]).toEqual([2, []]);
    // Undone here as well, nothing says any more that it was prayed.
    takeBackCompleted("rem-1", null);
    await syncPrayerDays();
    expect([website.list(), shown()]).toEqual([["2026-12-11"], 1]);
  });

  it("signed out, nothing is asked", async () => {
    signedInAs(null);
    await syncPrayerDays();
    expect(website.calls).toEqual([]);
  });

  it("a day the website leaves out (a clock that was wrong) leaves the phone too", async () => {
    recordCompleted("rem-1", new Date(NOON + 30 * DAY));
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(website.asked).toEqual([{ add: ["2027-01-11", TODAY] }]);
    expect([store().days, waits()]).toEqual([[TODAY], []]);
  });
});

describe("what cannot go waits", () => {
  it.each(["offline", "a login page", 404, 429, 500] as const)(
    "%s: the day waits, the streak shows, and the next sync sends it",
    async (down) => {
      website.of("u1").add("2026-12-11");
      await syncPrayerDays();
      website.down = down;
      recordCompleted("rem-1");
      await syncPrayerDays();
      await syncPrayerDays();
      expect(waits()).toEqual([`add ${TODAY}`]);
      expect(shown()).toBe(2);
      expect(useAccount.getState().user?.id).toBe("u1");
      website.down = null;
      await syncPrayerDays();
      expect(waits()).toEqual([]);
      expect(website.list()).toEqual([TODAY, "2026-12-11"]);
    },
  );

  it.each(["offline", "a login page", 404, 429, 500] as const)(
    "%s: with nothing waiting, the days on the phone stay as they are",
    async (down) => {
      website.of("u1").add("2026-12-11").add(TODAY);
      await syncPrayerDays();
      website.down = down;
      await syncPrayerDays();
      expect(shown()).toBe(2);
    },
  );

  it("a lost answer: the same change again does no harm", async () => {
    website.down = "lost answer";
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(website.list()).toEqual([TODAY]);
    expect(waits()).toEqual([`add ${TODAY}`]);
    website.down = null;
    await syncPrayerDays();
    expect(website.asked).toEqual([{ add: [TODAY] }, { add: [TODAY] }]);
    expect([website.list(), waits()]).toEqual([[TODAY], []]);
  });

  it("a lost answer, then undone: the account, which may have the day, is told", async () => {
    website.down = "lost answer";
    recordCompleted("rem-1");
    await syncPrayerDays();
    takeBackCompleted("rem-1", null);
    website.down = null;
    await syncPrayerDays();
    expect(website.asked).toEqual([{ add: [TODAY] }, { remove: [TODAY] }]);
    expect(website.list()).toEqual([]);
  });

  it("more than 400 days go in several calls, the newest first, and nothing is lost between them", async () => {
    // (401 is the most a website of §7.10 takes: from 400 days ago to today.)
    const days = Array.from({ length: 401 }, (_, i) => addDays(TODAY, -i));
    usePrayerDays.setState({
      owner: "u1",
      days,
      pending: Object.fromEntries(days.map((d) => [d, { op: "add" as const }])),
    });
    await syncPrayerDays();
    expect(website.calls.map((c) => c.body?.add?.length)).toEqual([400, 1]);
    expect(website.calls[0]!.body!.add![0]).toBe(TODAY);
    // The date line's far side is already the 13th: the oldest day is 401 days before it.
    expect(civil(new Date(), "Pacific/Kiritimati")).toBe("2026-12-13");
    expect(website.list()).toHaveLength(400);
    expect(shown()).toBe(400);
    expect(waits()).toEqual([]);
  });

  it("asked again while a sync is on its way, one more follows it and is waited for", async () => {
    let go = () => undefined as void;
    website.slow = new Promise((resolve) => (go = resolve));
    const first = syncPrayerDays();
    await jest.advanceTimersByTimeAsync(0);
    recordCompleted("rem-1");
    const second = syncPrayerDays();
    expect(second).toBe(first);
    website.slow = null;
    go();
    await second;
    expect(website.asked.slice(0, 2)).toEqual(["GET", { add: [TODAY] }]);
    expect(website.list()).toEqual([TODAY]);
    expect(waits()).toEqual([]);
  });

  it("undone while it was on its way: the day is taken back in the same run", async () => {
    let go = () => undefined as void;
    website.slow = new Promise((resolve) => (go = resolve));
    recordCompleted("rem-1");
    const run = syncPrayerDays();
    await jest.advanceTimersByTimeAsync(0);
    expect(website.asked).toEqual([{ add: [TODAY] }]);
    takeBackCompleted("rem-1", null);
    website.slow = null;
    go();
    await run;
    expect(website.asked).toEqual([{ add: [TODAY] }, { remove: [TODAY] }]);
    expect([website.list(), store().days]).toEqual([[], []]);
  });
});

describe("the Agreement waits", () => {
  it("refused (403), nothing opens, the day waits, and the streak still shows", async () => {
    website.of("u1").add("2026-12-11");
    website.agreed = false;
    await syncPrayerDays();
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET", { add: [TODAY] }]);
    expect(waits()).toEqual([`add ${TODAY}`]);
    expect(shown()).toBe(2);
    // The page that asks comes at a calm moment (app/_layout.tsx), never over this prayer, and
    // until then nothing more is sent.
    expect(opened).toEqual([]);
    expect(useAccount.getState().agreementRequired).toBe(true);
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET", { add: [TODAY] }, "GET"]);
    // Accepted: it goes.
    website.agreed = true;
    useAccount.getState().setAgreementRequired(false);
    await syncPrayerDays();
    expect([website.list(), waits()]).toEqual([[TODAY, "2026-12-11"], []]);
  });

  it("known to wait: no day prayed leaves the phone, and the account's days are still read", async () => {
    website.of("u1").add("2026-12-11");
    website.agreed = false;
    signedInAs(EMMA, true);
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET"]);
    expect(shown()).toBe(2);
    expect(waits()).toEqual([`add ${TODAY}`]);
    // Undone: the account never heard of it, so nothing is sent for it at all.
    takeBackCompleted("rem-1", null);
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET", "GET"]);
  });

  it("an erase and a day taken back are never held, and go without the days that are", async () => {
    website.of("u1").add("2026-12-11").add("2026-12-10");
    await syncPrayerDays();
    website.agreed = false;
    store().erase("u1", TODAY);
    recordCompleted("rem-1");
    await syncPrayerDays();
    expect(website.asked.slice(1)).toEqual([{ clear: true, add: [TODAY] }, { clear: true }]);
    expect([website.list(), waits(), store().clear]).toEqual([[], [`add ${TODAY}`], null]);
    expect(shown()).toBe(1);
  });

  it("held for two months of daily prayer, the streak is whole when it is accepted", async () => {
    for (let i = 1; i <= 30; i++) website.of("u1").add(addDays(TODAY, -i));
    await syncPrayerDays();
    website.agreed = false;
    signedInAs(EMMA, true);
    for (let i = 0; i < 75; i++) {
      jest.setSystemTime(NOON + i * DAY);
      recordCompleted("rem-1");
      website.cleanUp();
      await syncPrayerDays();
      expect(shown()).toBe(31 + i);
    }
    // Its clean-up has taken every day it had.
    expect(website.list()).toEqual([]);
    website.agreed = true;
    signedInAs(EMMA, false);
    await syncPrayerDays();
    expect(website.list()).toHaveLength(105);
    expect([shown(), waits()]).toEqual([105, []]);
  });
});

describe("Erase prayer streak", () => {
  beforeEach(async () => {
    for (let i = 0; i < 5; i++) website.of("u1").add(addDays(TODAY, -i));
    await syncPrayerDays();
    website.calls = [];
  });

  it("online, the account's days go at once", async () => {
    store().erase("u1", TODAY);
    await syncPrayerDays();
    expect(website.asked).toEqual([{ clear: true }]);
    expect([website.list(), store().days, store().clear]).toEqual([[], [], null]);
  });

  it("offline, they go with the next sync, and never come back meanwhile", async () => {
    website.down = "offline";
    store().erase("u1", TODAY);
    await syncPrayerDays();
    expect([store().days, store().clear]).toEqual([[], { on: TODAY }]);
    website.down = null;
    await syncPrayerDays();
    expect([website.list(), store().days, store().clear]).toEqual([[], [], null]);
  });

  it("heard days later, it leaves what was prayed since on another phone", async () => {
    website.down = "offline";
    store().erase("u1", TODAY);
    await syncPrayerDays();
    jest.setSystemTime(NOON + 2 * DAY);
    website.of("u1").add("2026-12-13").add("2026-12-14");
    website.down = null;
    website.calls = [];
    await syncPrayerDays();
    expect(website.asked).toEqual([
      "GET",
      { remove: [TODAY, "2026-12-11", "2026-12-10", "2026-12-09", "2026-12-08"] },
    ]);
    expect(website.list()).toEqual(["2026-12-14", "2026-12-13"]);
    expect([store().days, shown()]).toEqual([["2026-12-14", "2026-12-13"], 2]);
  });

  it("heard days later with nothing prayed since, it clears the account whole", async () => {
    website.down = "offline";
    store().erase("u1", TODAY);
    await syncPrayerDays();
    jest.setSystemTime(NOON + 2 * DAY);
    website.down = null;
    website.calls = [];
    await syncPrayerDays();
    expect(website.asked).toEqual(["GET", { clear: true }]);
    expect(website.list()).toEqual([]);
  });
});

describe("another member, and a member who leaves", () => {
  it("another member's days are never sent to this one's account", async () => {
    website.down = "offline";
    recordCompleted("rem-1");
    await syncPrayerDays();
    website.down = null;
    website.of("u2").add("2026-12-11");
    signedInAs(MARCUS);
    await syncPrayerDays();
    expect(website.calls.filter((c) => c.member === "u2").map((c) => c.method)).toEqual(["GET"]);
    expect(website.list("u2")).toEqual(["2026-12-11"]);
    expect([store().owner, store().days, waits()]).toEqual(["u2", ["2026-12-11"], []]);
  });

  it("an answer that comes after signing out changes nothing", async () => {
    let go = () => undefined as void;
    website.of("u1").add("2026-12-11");
    website.slow = new Promise((resolve) => (go = resolve));
    const run = syncPrayerDays();
    await jest.advanceTimersByTimeAsync(0);
    signedInAs(null);
    forgetPrayerDays();
    go();
    await run;
    expect(store()).toMatchObject({ owner: null, days: [], pending: {} });
  });

  it("signed out and in as another while it was on its way, the new member's own days come", async () => {
    let go = () => undefined as void;
    website.of("u1").add("2026-12-11");
    website.of("u2").add(TODAY);
    website.slow = new Promise((resolve) => (go = resolve));
    const run = syncPrayerDays();
    await jest.advanceTimersByTimeAsync(0);
    signedInAs(MARCUS);
    void syncPrayerDays();
    website.slow = null;
    go();
    await run;
    expect([store().owner, store().days]).toEqual(["u2", [TODAY]]);
  });
});

it("atMost waits no longer than it says, and a failure is not its caller's", async () => {
  let done = false;
  const wait = atMost(2000, new Promise(() => undefined)).then(() => (done = true));
  await jest.advanceTimersByTimeAsync(1999);
  expect(done).toBe(false);
  await jest.advanceTimersByTimeAsync(1);
  await wait;
  await atMost(2000, Promise.reject(new Error("no")));
  expect(jest.getTimerCount()).toBe(0);
});
