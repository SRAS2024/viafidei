/**
 * The login on this phone (src/api/session.ts) when the Keychain or the Keystore fails: one that
 * cannot be read is not an empty one, a change that fails is tried again, and a renewed pair is
 * never used before it is stored.
 */
import { Session, STORING_MS, UNSTORED_MS, type SecretStore, type Tokens } from "@/api/session";

const HOUR = 3_600_000;
const pair = (n: number, endsInMs = HOUR): Tokens => ({
  accessToken: `access-${n}`,
  accessTokenExpiresAt: new Date(Date.now() + endsInMs).toISOString(),
  refreshToken: `refresh-${n}`,
  refreshTokenExpiresAt: new Date(Date.now() + 60 * 24 * HOUR).toISOString(),
});

type Fails = Partial<Record<"get" | "set" | "delete", number | "always" | "silent">>;

/** A Keychain that fails so many times, always, or never answers. */
function keychain(held?: Tokens, fails: Fails = {}) {
  const data = new Map<string, string>(held ? [["vf.tokens", JSON.stringify(held)]] : []);
  const done: string[] = [];
  const turn = async (what: "get" | "set" | "delete") => {
    const f = fails[what];
    if (f === "silent") await new Promise(() => undefined);
    if (f === "always") throw new Error("errSecInteractionNotAllowed");
    if (typeof f === "number" && f > 0) {
      fails[what] = f - 1;
      throw new Error("errSecInteractionNotAllowed");
    }
    done.push(what);
  };
  const store: SecretStore = {
    get: async (k) => {
      await turn("get");
      return data.get(k) ?? null;
    },
    set: async (k, v) => {
      await turn("set");
      data.set(k, v);
    },
    delete: async (k) => {
      await turn("delete");
      data.delete(k);
    },
  };
  const holds = () => {
    const raw = data.get("vf.tokens");
    return raw ? (JSON.parse(raw) as Tokens).accessToken : null;
  };
  return { store, fails, done, holds };
}

/** What a promise has come to so far. */
function watch<T>(work: Promise<T>) {
  const seen: { now: unknown } = { now: "waiting" };
  work.then(
    (value) => (seen.now = value),
    (e: { code?: string; notSent?: boolean }) => (seen.now = `${e.code}, sent: ${!e.notSent}`),
  );
  return seen;
}
const NOT_NOW = "unavailable, sent: false";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

describe("a reading that fails", () => {
  it("is tried again: a moment later the member is here", async () => {
    const { store } = keychain(pair(1), { get: 3 });
    const here = watch(new Session(store, jest.fn()).signedIn());
    await pass(2000);
    expect(here.now).toBe(true);
  });

  it("is never taken for nobody, however long it goes on, nor is a Keychain without an answer", async () => {
    for (const get of ["always", "silent"] as const) {
      const signedOut = jest.fn();
      const { store, fails, holds } = keychain(pair(1), { get });
      const session = new Session(store, jest.fn(), Date.now, signedOut);
      const here = watch(session.signedIn());
      const token = watch(session.accessToken());
      const renewed = watch(session.refresh());
      await pass(30_000);
      expect([here.now, token.now, renewed.now]).toEqual([NOT_NOW, NOT_NOW, NOT_NOW]);
      expect(signedOut).not.toHaveBeenCalled();
      expect(holds()).toBe("access-1");
      // Readable again: the next call finds the login as it was.
      fails.get = 0;
      await expect(session.accessToken()).resolves.toBe("access-1");
    }
  });

  it("and nobody is found there later: the phone is told, which went on as if they were here", async () => {
    const signedOut = jest.fn();
    const { store, fails } = keychain(undefined, { get: "always" });
    const session = new Session(store, jest.fn(), Date.now, signedOut);
    watch(session.signedIn());
    await pass(2000);
    fails.get = 0;
    await expect(session.signedIn()).resolves.toBe(false);
    expect(signedOut).toHaveBeenCalledTimes(1);
    // A phone that could read it at once knows by the answer.
    const plain = jest.fn();
    const calm = new Session(keychain().store, jest.fn(), Date.now, plain);
    await expect(calm.signedIn()).resolves.toBe(false);
    expect(plain).not.toHaveBeenCalled();
  });

  it("a login that begins meanwhile is the one that counts", async () => {
    const { store } = keychain(pair(1), { get: 3 });
    const session = new Session(store, jest.fn());
    const here = watch(session.accessToken());
    await session.save(pair(7));
    await pass(2000);
    expect(here.now).toBe("access-7");
  });
});

describe("a renewed pair", () => {
  /** A phone whose access token ends in half a minute. */
  function ending(fails: Fails) {
    const it = keychain(pair(1, 30_000), fails);
    const asked: string[] = [];
    let next = 2;
    const session = new Session(it.store, async (refreshToken) => {
      asked.push(refreshToken);
      return pair(next++);
    });
    return { ...it, asked, session };
  }

  it("is stored before it is used, also when the Keychain takes it only at the third try", async () => {
    const { session, holds, asked } = ending({ set: 2 });
    const token = watch(session.refresh().then(() => session.accessToken()));
    await pass(50);
    expect([token.now, holds()]).toEqual(["waiting", "access-1"]);
    await pass(1000);
    expect([token.now, holds()]).toEqual(["access-2", "access-2"]);
    expect(asked).toEqual(["refresh-1"]);
  });

  it("not stored yet: nothing is asked with it, and no other is asked for", async () => {
    const { session, fails, holds, asked } = ending({ set: "always" });
    const first = watch(session.refresh());
    await pass(STORING_MS);
    expect(first.now).toBe(NOT_NOW);
    // The old token is used to its end; after that a call says that it did not go out.
    await expect(
      Promise.race([session.accessToken(), pass(STORING_MS).then(() => "late")]),
    ).resolves.toBe("access-1");
    await pass(30_000);
    const later = watch(session.accessToken());
    await pass(STORING_MS);
    expect(later.now).toBe(NOT_NOW);
    fails.set = 0;
    const again = watch(session.accessToken());
    await pass(STORING_MS);
    expect([again.now, holds()]).toEqual(["access-2", "access-2"]);
    expect(asked).toEqual(["refresh-1"]);
  });

  it("a Keychain that takes nothing for a whole minute: the member goes on with it all the same", async () => {
    const { session, fails, holds, asked } = ending({ set: "always" });
    watch(session.refresh());
    await pass(UNSTORED_MS);
    const token = watch(session.accessToken());
    await pass(STORING_MS);
    expect([token.now, holds()]).toEqual(["access-2", "access-1"]);
    // And it is stored as soon as the Keychain takes it.
    fails.set = 0;
    await pass(30_000);
    expect(holds()).toBe("access-2");
    expect(asked).toEqual(["refresh-1"]);
  });

  it("asked for by one call while another had just had it renewed: none more is asked for", async () => {
    const { session, asked } = ending({});
    await expect(session.refresh("access-1")).resolves.toBe(true);
    await expect(session.refresh("access-1")).resolves.toBe(true);
    expect(asked).toEqual(["refresh-1"]);
    await expect(session.refresh("access-2")).resolves.toBe(true);
    expect(asked).toEqual(["refresh-1", "refresh-2"]);
  });

  it("a phone whose clock is hours fast does not renew it before every call", async () => {
    const asked: string[] = [];
    let server = 1;
    const ahead = 5 * HOUR;
    // The times in a pair are the server's; this phone's clock shows five hours more.
    const session = new Session(
      keychain(pair(1)).store,
      async (refreshToken) => {
        asked.push(refreshToken);
        return pair(++server);
      },
      () => Date.now() + ahead,
    );
    for (let i = 0; i < 10; i++) {
      await expect(session.accessToken()).resolves.toBe("access-2");
      await pass(60_000);
    }
    expect(asked).toEqual(["refresh-1"]);
    await pass(25 * 60_000);
    await expect(session.accessToken()).resolves.toBe("access-3");
  });
});

describe("a login that ends", () => {
  it("leaves the Keychain empty, also when the first tries fail, and nobody waits long for it", async () => {
    const signedOut = jest.fn();
    const { store, holds, fails } = keychain(pair(1), { delete: "always" });
    const session = new Session(store, jest.fn(), Date.now, signedOut);
    await session.signedIn();
    const ended = watch(session.signOut());
    await pass(STORING_MS);
    expect(ended.now).toBeUndefined();
    expect(signedOut).toHaveBeenCalledTimes(1);
    await expect(session.signedIn()).resolves.toBe(false);
    expect(holds()).toBe("access-1");
    fails.delete = 0;
    await pass(10_000);
    expect(holds()).toBeNull();
  });

  it("the next login's pair takes the place of what was still being tried", async () => {
    const { store, holds, fails, done } = keychain(pair(1), { delete: "always" });
    const session = new Session(store, jest.fn());
    await session.signedIn();
    void session.signOut();
    await pass(STORING_MS + 5000);
    fails.delete = 0;
    await session.save(pair(7));
    expect(holds()).toBe("access-7");
    await pass(120_000);
    expect(holds()).toBe("access-7");
    expect(done.filter((what) => what !== "get")).toEqual(["set"]);
  });
});

describe("a login that begins while the Keychain takes nothing", () => {
  it("goes on when nobody's is in there, and is stored as soon as it can be", async () => {
    const { store, holds, fails } = keychain(undefined, { set: "always" });
    const session = new Session(store, jest.fn());
    await session.signedIn();
    const begun = watch(session.save(pair(1)));
    await pass(STORING_MS);
    expect(begun.now).toBeUndefined();
    await expect(session.accessToken()).resolves.toBe("access-1");
    fails.set = 0;
    await pass(30_000);
    expect(holds()).toBe("access-1");
  });

  it("is refused when the last member's may still be in there", async () => {
    const { store, holds, fails } = keychain(pair(1), { set: "always", delete: "always" });
    const session = new Session(store, jest.fn());
    await session.signedIn();
    void session.signOut();
    await pass(STORING_MS);
    const begun = watch(session.save(pair(7)));
    await pass(STORING_MS);
    expect(begun.now).toBe(NOT_NOW);
    await expect(session.signedIn()).resolves.toBe(false);
    fails.delete = 0;
    await pass(30_000);
    expect(holds()).toBeNull();
  });
});

it("the install's id: one that cannot be read is not written over, and one not stored stops nobody", async () => {
  const { store, fails } = keychain(undefined, { get: "always", set: "always" });
  const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => i);
  const session = new Session(store, jest.fn());
  const id = watch(session.installId(bytes));
  await pass(2000);
  expect(id.now).toMatch(/^[A-Za-z0-9_-]{32}$/);
  const set = jest.spyOn(store, "set");
  fails.get = 0;
  const now = watch(session.installId(() => new Uint8Array(32)));
  await pass(STORING_MS);
  expect(now.now).toBe(id.now);
  expect(set).toHaveBeenCalledTimes(1);
});
