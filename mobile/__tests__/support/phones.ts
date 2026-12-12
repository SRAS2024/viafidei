/**
 * Whole phones: the app's own modules (stores, storage, session, client, account, sync,
 * reminders), each phone with its own storage, Keychain and scheduled notifications, which stay
 * when the app is closed or stopped in the middle of something, and its own way to the website
 * (./website.ts). Only what the system gives is a stand-in.
 *
 * A test file that uses them has `jest.useFakeTimers(PHONE_TIME)` in force: the hours pass by
 * `pass(ms)`.
 */
import type { Reply, Website } from "./website";

/** Saturday, December 12, 2026, as the tests of the app's other stores have it. */
export const PHONE_TIME = {
  now: Date.parse("2026-12-12T15:00:00.000Z"),
  doNotFake: ["queueMicrotask", "nextTick", "setImmediate"] as ("queueMicrotask" | "nextTick")[],
};

/** Time passes, with everything that waits for it and everything that follows. */
export const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

/** One request as it left the phone, and what came of it. */
export type Asked = {
  call: string;
  body: unknown;
  /** The bearer token it carried. */
  token: string | null;
  status: number | "offline" | "lost" | "waits";
};

type Rule = { call: RegExp; times: number };

/** The names of the phones, so that each reaches the website by its own way. */
const phones = new Map<string, Phone>();
const host = (url: string) => url.split("/")[2] ?? "";

async function mockFetch(url: string, init: RequestInit = {}): Promise<unknown> {
  const phone = phones.get(host(url));
  if (!phone) throw new Error(`No phone asks for ${url}`);
  return phone.fetch(url, init);
}

export class Phone {
  readonly storage = new Map<string, string>([
    // Not a new install: the first entry is over.
    ["viafidei-settings", JSON.stringify({ state: { onboardingDone: true }, version: 3 })],
  ]);
  readonly keychain = new Map<string, string>();
  /** What the system is to ring, and what stands in its Notification Center. */
  readonly scheduled = new Map<string, unknown>();
  online = true;
  /** The phone takes nothing more: every writing to the storage fails. */
  full = false;
  /** How long one writing to the storage takes, in milliseconds. */
  slow = 0;
  /** Ends when the storage answers what is read of `keys` (silent). */
  silence: { keys: RegExp; ends: Promise<void> } | null = null;
  /** Every request of this phone, oldest first. */
  asked: Asked[] = [];
  /** The writings to its storage and Keychain so far. */
  writes = 0;
  app: App | null = null;

  private readonly name = `phone-${phones.size + 1}.example`;
  /** Its openings of the app: each asks by its own address. */
  private openings: Life[] = [];
  /** Before which of its writings the app is to be stopped. */
  private stop = Infinity;
  private lost: Rule[] = [];
  made: (Rule & { reply: Reply })[] = [];
  private held: (Rule & { gate: Promise<void>; when: "before" | "after" })[] = [];

  constructor(readonly website: Website) {
    phones.set(this.name, this);
  }

  /** Another phone with everything that this one keeps, as it is now; its app is not open. */
  copy(website: Website): Phone {
    const other = new Phone(website);
    for (const of of ["storage", "keychain", "scheduled"] as const) {
      const to = other[of] as Map<string, unknown>;
      to.clear();
      for (const [key, value] of this[of]) to.set(key, value);
    }
    other.online = this.online;
    return other;
  }

  // --- What happens to it ---------------------------------------------------------------------

  /** The website does what is asked, and its answer never arrives. */
  lose(call: RegExp, times = 1): void {
    this.lost.push({ call, times });
  }
  /** `reply` is the answer, and the website hears nothing. */
  answer(call: RegExp, reply: Reply, times = 1): void {
    this.made.push({ call, times, reply });
  }
  /** Such requests wait, on their way there or back, until what this gives is called. */
  hold(call: RegExp, when: "before" | "after" = "after"): () => void {
    let go: () => void = () => undefined;
    const rule = { call, times: Infinity, when, gate: new Promise<void>((r) => (go = r)) };
    this.held.push(rule);
    return () => {
      this.held = this.held.filter((h) => h !== rule);
      go();
    };
  }
  /** The storage answers no reading (of such keys) until what this gives is called. */
  silent(keys = /./): () => void {
    let go: () => void = () => undefined;
    this.silence = { keys, ends: new Promise((resolve) => (go = resolve)) };
    return go;
  }
  /** The app is stopped before its `n`th writing from now (Infinity: it is not). */
  stopAt(n: number): void {
    this.stop = this.writes + n;
  }
  /** The internet comes or goes, and the system tells the app. */
  async internet(there: boolean): Promise<void> {
    this.online = there;
    this.app?.heard.internet({ isConnected: there, isInternetReachable: there });
    await pass(0);
  }

  /** The calls it made, in order, without the reads of public pages. */
  calls(what = /./): string[] {
    return this.asked.map((a) => a.call).filter((c) => what.test(c));
  }
  /** What its storage holds, as text. */
  kept(): string {
    return JSON.stringify([...this.storage]);
  }

  // --- What the app meets -----------------------------------------------------------------------

  /** A writing of `life`'s app to this phone. One that was stopped writes nothing any more. */
  write(life: Life, change: () => void, refused = false): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!life.on) return;
      if (refused) return reject(new Error("The phone is full"));
      this.writes += 1;
      if (this.writes === this.stop) return void life.end();
      change();
      resolve();
    });
  }

  /** The app may give up waiting: what it asked is on its way all the same. */
  fetch = (url: string, init: RequestInit): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const enough = () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
      init.signal?.addEventListener("abort", enough);
      this.reach(url, init).then(resolve, reject);
    });

  private async reach(url: string, init: RequestInit): Promise<unknown> {
    const life = this.openings[Number(url.split("/")[3])];
    // What an app that was stopped still does reaches nobody.
    if (!life?.on) return new Promise(() => undefined);
    const path = url.slice(url.indexOf("/api/v1") + "/api/v1".length);
    const headers = (init.headers ?? {}) as Record<string, string>;
    const one: Asked = {
      call: `${init.method ?? "GET"} ${path}`,
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      token: headers.Authorization?.replace("Bearer ", "") ?? null,
      status: "waits",
    };
    this.asked.push(one);
    const next = <R extends Rule>(rules: R[]): R | undefined => {
      const rule = rules.find((r) => r.times > 0 && r.call.test(one.call));
      if (rule) rule.times -= 1;
      return rule;
    };
    const passes = async (when: "before" | "after") => {
      for (const h of this.held) if (h.when === when && h.call.test(one.call)) await h.gate;
      if (!life.on) await new Promise(() => undefined);
    };
    const nothing = (status: "offline" | "lost") => {
      one.status = status;
      return new TypeError("Network request failed");
    };
    if (!this.online) throw nothing("offline");
    await passes("before");
    if (!this.online) throw nothing("offline");
    const reply =
      next(this.made)?.reply ??
      (await this.website.answer(init.method ?? "GET", path, one.body, one.token));
    // A copy: the app never holds the website's own rows.
    const text = reply.body === undefined ? "" : JSON.stringify(reply.body);
    const lost = next(this.lost);
    await passes("after");
    if (lost || !this.online) throw nothing("lost");
    one.status = reply.status;
    const told = new Map(Object.entries(reply.headers ?? {}));
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      redirected: false,
      url,
      headers: { get: (name: string) => told.get(name.toLowerCase()) ?? null },
      text: async () => text,
      json: async () => JSON.parse(text),
    };
  }

  // --- The app on it ------------------------------------------------------------------------------

  /** The app is opened: a new process, with nothing in memory, as app/_layout.tsx begins it. */
  async open(): Promise<App> {
    this.close();
    const life: Life = { on: true, end: () => void (life.on = false) };
    const opening = this.openings.push(life) - 1;
    this.app = load(this, life, `https://${this.name}/${opening}/api/v1`);
    // Each new process brings its own.
    globalThis.fetch = mockFetch as typeof fetch;
    this.app.start();
    await pass(1000);
    return this.app;
  }

  /** The app is closed, or stopped by the system: nothing it still does reaches anything. */
  close(): void {
    this.app?.life.end();
    this.app = null;
  }
}

/** The stand-in of every test (jest.setup.js), which answers for the rest of it. */
const expoNotifications = jest.requireMock<Record<string, unknown>>("expo-notifications");

/**
 * What is the system's and not the app's is loaded once, and is the same for every opening: it
 * takes long, and leaves things in the test's globals that jest keeps until the file ends.
 */
const once = (name: string): object => {
  const had = new Map<PropertyKey, unknown>();
  // React Native looks each of its parts up anew whenever it is asked for one.
  return new Proxy(jest.requireActual<object>(name), {
    get: (module, part) => {
      if (!had.has(part)) had.set(part, Reflect.get(module, part));
      return had.get(part);
    },
  });
};
const SYSTEM = new Map(
  ["react", "react-native", "expo", "expo-modules-core", "expo-router"].map((n) => [n, once(n)]),
);
const ReactNative = SYSTEM.get("react-native") as typeof import("react-native");

type Life = { on: boolean; end: () => void };
type Told = Record<string, unknown>;
export type App = ReturnType<typeof load>;

/* eslint-disable @typescript-eslint/no-require-imports */
function load(phone: Phone, life: Life, base: string) {
  const listeners = { internet: [] as ((s: Told) => void)[], state: [] as ((s: string) => void)[] };
  const listen = <F>(to: F[], run: F) => {
    to.push(run);
    return { remove: () => void to.splice(to.indexOf(run), 1) };
  };
  jest.resetModules();
  // The stand-in remembers its calls, and with them every app that was ever opened here.
  for (const f of Object.values(expoNotifications)) if (jest.isMockFunction(f)) f.mockClear();
  for (const [name, module] of SYSTEM) jest.doMock(name, () => module);
  jest.doMock("@react-native-async-storage/async-storage", () => {
    const { storage } = phone;
    const write = async (change: () => void) => {
      if (phone.slow) await new Promise((resolve) => setTimeout(resolve, phone.slow));
      return phone.write(life, change, phone.full);
    };
    const read = async <T>(keys: string[], what: () => T): Promise<T> => {
      const { silence } = phone;
      if (silence && keys.some((k) => silence.keys.test(k))) await silence.ends;
      return what();
    };
    const s = {
      getItem: (k: string) => read([k], () => storage.get(k) ?? null),
      setItem: (k: string, v: string) => write(() => storage.set(k, v)),
      removeItem: (k: string) => write(() => storage.delete(k)),
      getAllKeys: () => read(["every key"], () => [...storage.keys()]),
      multiGet: (ks: string[]) => read(ks, () => ks.map((k) => [k, storage.get(k) ?? null])),
      multiSet: (rows: [string, string][]) =>
        write(() => rows.forEach(([k, v]) => storage.set(k, v))),
      multiRemove: (ks: string[]) => write(() => ks.forEach((k) => storage.delete(k))),
    };
    return { __esModule: true, default: s };
  });
  jest.doMock("expo-secure-store", () => ({
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (k: string) => phone.keychain.get(k) ?? null,
    setItemAsync: (k: string, v: string) => phone.write(life, () => phone.keychain.set(k, v)),
    deleteItemAsync: (k: string) => phone.write(life, () => phone.keychain.delete(k)),
  }));
  // Pages read before are not what these phones are about: each run begins with none.
  jest.doMock("expo-sqlite", () => {
    throw new Error("No database");
  });
  jest.doMock("expo-network", () => ({
    addNetworkStateListener: (run: (s: Told) => void) => listen(listeners.internet, run),
    getNetworkStateAsync: async () => ({
      isConnected: phone.online,
      isInternetReachable: phone.online,
    }),
  }));
  jest.doMock("@/api/baseUrl", () => ({
    ...jest.requireActual<object>("@/api/baseUrl"),
    resolveApiBase: async () => base,
  }));
  jest.doMock("expo-notifications", () => ({
    ...expoNotifications,
    scheduleNotificationAsync: async (r: { identifier: string }) => {
      if (life.on) phone.scheduled.set(r.identifier, r);
      return r.identifier;
    },
    getAllScheduledNotificationsAsync: async () => [...phone.scheduled.values()],
    cancelScheduledNotificationAsync: async (id: string) => {
      if (life.on) phone.scheduled.delete(id);
    },
    cancelAllScheduledNotificationsAsync: async () => {
      if (life.on) phone.scheduled.clear();
    },
  }));
  // Not a spy of jest's, which would remember each of them until the end.
  ReactNative.AppState.addEventListener = (type, run) =>
    listen(type === "change" ? listeners.state : [], run as (s: string) => void) as never;

  const stores = require("@/store/phone") as typeof import("@/store/phone");
  const account = require("@/account") as typeof import("@/account");
  const reminding = require("@/reminders/scheduler") as typeof import("@/reminders/scheduler");
  const all = {
    useAccount: (require("@/store/account") as typeof import("@/store/account")).useAccount,
    useCompletions: (require("@/inbox/completions") as typeof import("@/inbox/completions"))
      .useCompletions,
    useFarewell: (require("@/onboarding/farewell") as typeof import("@/onboarding/farewell"))
      .useFarewell,
    useFavorites: (require("@/store/favorites") as typeof import("@/store/favorites")).useFavorites,
    useGoals: (require("@/store/goals") as typeof import("@/store/goals")).useGoals,
    useInbox: (require("@/inbox/store") as typeof import("@/inbox/store")).useInbox,
    useJournals: (require("@/store/journals") as typeof import("@/store/journals")).useJournals,
    useLists: (require("@/store/lists") as typeof import("@/store/lists")).useLists,
    useMilestones: (require("@/store/milestones") as typeof import("@/store/milestones"))
      .useMilestones,
    usePrayerDays: (require("@/store/prayerDays") as typeof import("@/store/prayerDays"))
      .usePrayerDays,
    useReminders: (require("@/store/reminders") as typeof import("@/store/reminders")).useReminders,
    useSavedReadings: (require("@/store/savedReadings") as typeof import("@/store/savedReadings"))
      .useSavedReadings,
    useSettings: (require("@/store/settings") as typeof import("@/store/settings")).useSettings,
    useSupport: (require("@/store/support") as typeof import("@/store/support")).useSupport,
    useTerms: (require("@/store/terms") as typeof import("@/store/terms")).useTerms,
  };
  return {
    ...all,
    life,
    account,
    notKept: stores.notKept,
    sync: require("@/sync/account") as typeof import("@/sync/account"),
    lastWords: require("@/account/lastWords") as typeof import("@/account/lastWords"),
    heard: {
      internet: (s: Told) => listeners.internet.forEach((run) => run(s)),
      /** The app goes to the background, or comes back. */
      state: (s: "active" | "background") => [...listeners.state].forEach((run) => run(s)),
    },
    /** As app/_layout.tsx does once every store has been read. */
    start: () =>
      void stores.whenStoresRead(() => {
        void account.bootAccount();
        reminding.startReminders();
      }),
    /** Everything in the app's memory that says something about a member. */
    memory: () => JSON.stringify(Object.values(all).map((store) => store.getState())),
    who: () => all.useAccount.getState().user?.id ?? null,
  };
}
/* eslint-enable @typescript-eslint/no-require-imports */
