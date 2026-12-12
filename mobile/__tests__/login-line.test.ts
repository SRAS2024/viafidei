/**
 * A whole login on a phone whose Keychain or line fails: the app's own client, session, account
 * layer and stores, each launch with fresh ones; the Keychain and the website are played. The
 * website keeps its rules for logins (docs/api-v1.md §7.1): an access token ends after an hour,
 * and a refresh token that has been replaced is granted again until the pair that replaced it has
 * been used.
 */
const mockKeychain = {
  data: new Map<string, string>(),
  fails: { get: false, set: false },
};
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => {
    if (mockKeychain.fails.get) throw new Error("errSecInteractionNotAllowed");
    return mockKeychain.data.get(k) ?? null;
  },
  setItemAsync: async (k: string, v: string) => {
    if (mockKeychain.fails.set) throw new Error("errSecInteractionNotAllowed");
    mockKeychain.data.set(k, v);
  },
  deleteItemAsync: async (k: string) => void mockKeychain.data.delete(k),
}));

const HOUR = 3_600_000;
const EMMA = {
  id: "u1",
  email: "emma@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};

class Website {
  /** The pair in force, whether anything was asked with it, and until when its access works. */
  private pair = 1;
  private used = true;
  private ends = Date.now() + HOUR;
  renewals = 0;
  /** What was asked and how it was answered. */
  asked: string[] = [];
  /** How long an answer takes; the text of one that `stops` never comes. */
  takes: () => number = () => 20;
  stops = (_path: string) => false;

  tokens = (n = this.pair) => ({
    accessToken: `access-${n}`,
    accessTokenExpiresAt: new Date(this.ends).toISOString(),
    refreshToken: `refresh-${n}`,
    refreshTokenExpiresAt: new Date(this.ends + 60 * 24 * HOUR).toISOString(),
  });
  /** An hour passes for the access token (the phone's clock may not have noticed). */
  endAccess() {
    this.ends = Date.now() - 1;
  }

  private answer(path: string, init: RequestInit): [number, unknown] {
    if (path === "/catalog") return [200, {}];
    if (path === "/agreement") return [404, { error: { code: "not_found" } }];
    if (path === "/auth/refresh") {
      const { refreshToken } = JSON.parse(String(init.body)) as { refreshToken: string };
      const n = Number(refreshToken.replace("refresh-", ""));
      if (n !== this.pair && !(n === this.pair - 1 && !this.used)) return this.no();
      this.renewals++;
      this.pair++;
      this.used = false;
      this.ends = Date.now() + HOUR;
      return [200, { tokens: this.tokens() }];
    }
    const bearer = (init.headers as Record<string, string>).Authorization;
    if (bearer !== `Bearer access-${this.pair}` || Date.now() > this.ends) return this.no();
    this.used = true;
    if (init.method === "DELETE") return [204, undefined];
    return [200, { user: EMMA, days: [], items: [], page: { number: 1, size: 100, total: 0 } }];
  }
  private no(): [number, unknown] {
    return [401, { error: { code: "unauthorized", reason: "invalid_token" } }];
  }

  readonly fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1/, "").replace(/\?.*$/, "");
    const half = () => new Promise((resolve) => setTimeout(resolve, this.takes()));
    await half();
    const [status, body] = this.answer(path, init);
    const stops = this.stops(path);
    // A development build looks first whether the website is there (src/api/baseUrl.ts).
    if (path !== "/catalog") {
      this.asked.push(`${init.method ?? "GET"} ${path} ${stops ? "stops" : status}`);
    }
    await half();
    return {
      status,
      ok: status < 300,
      headers: new Headers({ "Content-Type": "application/json" }),
      text: () =>
        stops ? new Promise(() => undefined) : Promise.resolve(JSON.stringify(body) ?? ""),
    } as unknown as Response;
  };
}

/** The app as it starts: nothing of an earlier run in memory, what the phone kept still there. */
function start() {
  let app!: {
    api: typeof import("@/api");
    account: typeof import("@/account");
    useAccount: (typeof import("@/store/account"))["useAccount"];
    useJournals: (typeof import("@/store/journals"))["useJournals"];
    useSavedReadings: (typeof import("@/store/savedReadings"))["useSavedReadings"];
    useFarewell: (typeof import("@/onboarding/farewell"))["useFarewell"];
  };
  jest.isolateModules(() => {
    app = {
      api: jest.requireActual("@/api"),
      account: jest.requireActual("@/account"),
      useAccount: jest.requireActual("@/store/account").useAccount,
      useJournals: jest.requireActual("@/store/journals").useJournals,
      useSavedReadings: jest.requireActual("@/store/savedReadings").useSavedReadings,
      useFarewell: jest.requireActual("@/onboarding/farewell").useFarewell,
    };
  });
  // Expo puts its own in place as the app starts.
  global.fetch = website.fetch as never;
  app.useAccount.getState().setUser(EMMA);
  app.useJournals.getState().claim(EMMA.id);
  app.useJournals
    .getState()
    .setDraft("new", { title: "Lent", body: "Not saved yet", date: "2026-12-12", failed: true });
  return app;
}

/** How each promise has ended so far. */
function watch(work: Promise<unknown>[]): string[] {
  const ends = work.map(() => "waiting");
  work.forEach((w, i) =>
    w.then(
      () => (ends[i] = "answered"),
      (e: { code?: string }) => (ends[i] = String(e.code)),
    ),
  );
  return ends;
}

let website: Website;
beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse("2026-12-12T12:00:00Z") });
  website = new Website();
  mockKeychain.data = new Map([["vf.tokens", JSON.stringify(website.tokens())]]);
  mockKeychain.fails = { get: false, set: false };
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe("the Keychain cannot be read at launch", () => {
  it("nobody is logged out and no word is lost, and the launch goes on once it can be read", async () => {
    mockKeychain.fails.get = true;
    const app = start();
    const boot = watch([app.account.bootAccount()]);
    await pass(8000);
    expect(boot).toEqual(["answered"]);
    const here = () => {
      expect(app.useAccount.getState().user?.id).toBe("u1");
      expect(app.useJournals.getState().drafts.new?.body).toBe("Not saved yet");
      expect(app.useFarewell.getState().line).toBeNull();
      expect(mockKeychain.data.has("vf.tokens")).toBe(true);
    };
    here();
    expect(website.asked).toEqual([]);
    mockKeychain.fails.get = false;
    await pass(60_000);
    here();
    expect(website.asked).toContain("GET /me 200");
    expect(website.asked.filter((a) => a.endsWith("401"))).toEqual([]);
  });

  it("the same when that goes on for hours; Log out works, and Log in after it", async () => {
    mockKeychain.fails.get = true;
    const app = start();
    void app.account.bootAccount();
    await pass(3 * HOUR);
    expect(app.useAccount.getState().user?.id).toBe("u1");
    expect(app.useJournals.getState().drafts.new?.body).toBe("Not saved yet");
    const out = watch([app.account.signOut("account.loggedOut" as never)]);
    await pass(20_000);
    expect(out).toEqual(["answered"]);
    expect(app.useAccount.getState().user).toBeNull();
    expect(mockKeychain.data.has("vf.tokens")).toBe(false);
  });

  it("and nobody's login is in it after all: the phone says so then", async () => {
    mockKeychain.data.clear();
    mockKeychain.fails.get = true;
    const app = start();
    void app.account.bootAccount();
    await pass(8000);
    expect(app.useAccount.getState().user?.id).toBe("u1");
    mockKeychain.fails.get = false;
    await pass(60_000);
    expect(app.useAccount.getState().user).toBeNull();
    expect(app.useFarewell.getState().line).toBe("account.loginEnded");
    expect(website.asked).toEqual([]);
  });
});

it("a renewal whose answer stops half way ends by itself, and everything goes on after it", async () => {
  website.endAccess();
  mockKeychain.data.set("vf.tokens", JSON.stringify(website.tokens()));
  const { api } = start();
  const of = api.getAccountApi();
  website.stops = (path) => path === "/auth/refresh";
  const first = watch([of.me(), of.updateName("Emma", "Dawson"), of.logoutAll()]);
  await pass(61_000);
  expect(first).toEqual(["offline", "offline", "offline"]);
  website.stops = () => false;
  const later = watch([
    of.me(),
    of.putFavorite("prayer", "our-father"),
    of.updateName("Emma", "Dawson"),
  ]);
  await pass(5000);
  expect(later).toEqual(["answered", "answered", "answered"]);
  expect(website.asked.filter((a) => a.startsWith("POST /auth/refresh"))).toEqual([
    "POST /auth/refresh stops",
    "POST /auth/refresh 200",
  ]);
  expect(await api.getSession().signedIn()).toBe(true);
});

it("any answer that stops half way: the caller hears that none came", async () => {
  const { api } = start();
  website.stops = () => true;
  const asked = watch([
    api.getAccountApi().me(),
    api.getAccountApi().putFavorite("prayer", "our-father"),
    api.getApiClient().get("/today", { query: { date: "2026-12-12" } }),
  ]);
  await pass(4 * 60_000);
  expect(asked).toEqual(["offline", "offline", "offline"]);
});

it("a phone with a slow clock asks for five things at once: one renewal, and all are answered", async () => {
  // Each way takes 20 to 200 ms, another time for each, the same in every run.
  let seed = 7;
  website.takes = () => 20 + ((seed = (seed * 48_271) % 2_147_483_647) % 180);
  const { api } = start();
  const of = api.getAccountApi();
  for (let round = 1; round <= 30; round++) {
    website.endAccess();
    const asked = watch([
      of.me(),
      of.updateName("Emma", "Dawson"),
      of.putFavorite("prayer", "our-father"),
      of.prayerDays(),
      of.me(),
    ]);
    await pass(3000);
    expect(asked).toEqual(Array(5).fill("answered"));
    expect(website.renewals).toBe(round);
  }
});

it("the app closed before a renewed pair was stored: the next launch is logged in all the same", async () => {
  website.endAccess();
  mockKeychain.data.set("vf.tokens", JSON.stringify(website.tokens()));
  mockKeychain.fails.set = true;
  const before = start();
  const asked = watch([before.api.getAccountApi().me()]);
  await pass(10_000);
  expect(asked).toEqual(["unavailable"]);
  expect(website.asked).toEqual(["POST /auth/refresh 200"]);
  // Closed; opened again the next morning.
  jest.clearAllTimers();
  mockKeychain.fails.set = false;
  jest.setSystemTime(Date.now() + 20 * HOUR);
  const app = start();
  void app.account.bootAccount();
  await pass(5000);
  expect(app.useAccount.getState().user?.id).toBe("u1");
  expect(website.asked.slice(0, 3)).toEqual([
    "POST /auth/refresh 200",
    "POST /auth/refresh 200",
    "GET /me 200",
  ]);
});
