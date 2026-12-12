/**
 * Ending a login (docs/api-v1.md §7.1), with the real client and session: what the phone keeps
 * and forgets when the server answers, when it does not, and when somebody else has signed in
 * before the answer came.
 */
import { AccountApi, LOGOUT_WAITS_MS } from "@/api/account";
import { ApiClient } from "@/api/client";
import { Session, type Tokens } from "@/api/session";

const store = () => {
  const kept = new Map<string, string>();
  return {
    kept,
    get: async (k: string) => kept.get(k) ?? null,
    set: async (k: string, v: string) => void kept.set(k, v),
    delete: async (k: string) => void kept.delete(k),
  };
};
const tokens = (who: string, endsInMs = 3_600_000): Tokens => ({
  accessToken: `${who}-access`,
  accessTokenExpiresAt: new Date(Date.now() + endsInMs).toISOString(),
  refreshToken: `${who}-refresh`,
  refreshTokenExpiresAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
});
const res = (status: number, body?: unknown) =>
  ({
    ok: status < 300,
    status,
    headers: { get: () => null },
    text: async () => (body ? JSON.stringify(body) : ""),
    json: async () => body,
  }) as unknown as Response;

/** The phone, and every request it made; each waits until the test answers it. */
function phone() {
  const keychain = store();
  const signedOut = jest.fn();
  const asked: {
    path: string;
    bearer: string | undefined;
    answer: (r: Response) => void;
    fail: () => void;
  }[] = [];
  const fetch = (url: string, init: RequestInit = {}) =>
    new Promise<Response>((answer, reject) => {
      asked.push({
        path: url.replace("https://etviafidei.com/api/v1", ""),
        bearer: (init.headers as Record<string, string>).Authorization,
        answer,
        fail: () => reject(new TypeError("Network request failed")),
      });
    });
  const session = new Session(
    keychain,
    async (refreshToken) => {
      const body = JSON.stringify({ refreshToken });
      const r = await fetch("https://etviafidei.com/api/v1/auth/refresh", { body, headers: {} });
      return r.ok ? ((await r.json()) as { tokens: Tokens }).tokens : null;
    },
    Date.now,
    signedOut,
  );
  const client = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "en",
    fetch,
    cache: null,
    getAccessToken: () => session.accessToken(),
    refreshTokens: () => session.refresh(),
    login: () => session.login(),
  });
  return { api: new AccountApi(client, session), session, keychain, signedOut, asked };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
/** Lets every promise that can go on do so. */
const settle = () => jest.advanceTimersByTimeAsync(0);

describe("Log out", () => {
  it("answered, it is over at once", async () => {
    const p = phone();
    await p.session.save(tokens("emma"));
    const done = jest.fn();
    void p.api.logout().then(done);
    await settle();
    expect(p.asked.map((a) => [a.path, a.bearer])).toEqual([
      ["/auth/logout", "Bearer emma-access"],
    ]);
    expect(done).not.toHaveBeenCalled();
    p.asked[0]!.answer(res(204));
    await settle();
    expect(done).toHaveBeenCalledTimes(1);
    expect(p.signedOut).toHaveBeenCalledTimes(1);
    expect(p.keychain.kept.size).toBe(0);
    // Nothing is left running.
    expect(jest.getTimerCount()).toBe(0);
  });

  it("offline, or refused: the phone forgets the login all the same, at once", async () => {
    for (const how of ["fail", "refuse"] as const) {
      const p = phone();
      await p.session.save(tokens("emma"));
      const done = jest.fn();
      void p.api.logout().then(done);
      await settle();
      if (how === "fail") p.asked[0]!.fail();
      else p.asked[0]!.answer(res(503));
      await settle();
      expect(done).toHaveBeenCalledTimes(1);
      expect(p.keychain.kept.size).toBe(0);
    }
  });

  it("a network that does not answer holds nobody who is leaving; its answer later changes nothing", async () => {
    const p = phone();
    await p.session.save(tokens("emma"));
    const done = jest.fn();
    void p.api.logout().then(done);
    await jest.advanceTimersByTimeAsync(LOGOUT_WAITS_MS - 1);
    expect(done).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledTimes(1);
    expect(p.keychain.kept.size).toBe(0);
    expect(p.signedOut).toHaveBeenCalledTimes(1);
    // Marcus logs in here; the old request is answered then: this login was over already.
    await p.session.save(tokens("marcus"));
    p.asked[0]!.answer(res(401, { error: { reason: "invalid_token" } }));
    await settle();
    // Whatever the client asked for after that, it asked in Marcus's name for Marcus alone.
    expect(p.asked.filter((a) => a.path === "/auth/logout")).toHaveLength(1);
    expect(p.signedOut).toHaveBeenCalledTimes(1);
    expect(await p.session.signedIn()).toBe(true);
  });

  it("the login had to be renewed first and nothing answers: forgotten, and the new tokens are never kept", async () => {
    const p = phone();
    await p.session.save(tokens("emma", -1));
    const done = jest.fn();
    void p.api.logout().then(done);
    await jest.advanceTimersByTimeAsync(LOGOUT_WAITS_MS);
    expect(done).toHaveBeenCalledTimes(1);
    expect(p.asked.map((a) => a.path)).toEqual(["/auth/refresh"]);
    p.asked[0]!.answer(res(200, { tokens: tokens("emma-again") }));
    await settle();
    expect(p.keychain.kept.size).toBe(0);
    expect(await p.session.signedIn()).toBe(false);
    // Nothing more is asked in the name of a login that is over.
    expect(p.asked).toHaveLength(1);
  });

  it("nobody is signed in: nothing is asked", async () => {
    const p = phone();
    await p.api.logout();
    expect(p.asked).toEqual([]);
    expect(p.signedOut).toHaveBeenCalledTimes(1);
  });
});

describe.each([
  ["Log out of every device", (api: AccountApi) => api.logoutAll(), "/auth/logout-all"],
  ["Delete account", (api: AccountApi) => api.deleteAccount("Aa1!aaaaaaaa"), "/me"],
])("%s", (_name, ask, path) => {
  it("the phone forgets the login only when the server has said yes, however long it takes", async () => {
    const p = phone();
    await p.session.save(tokens("emma"));
    const done = jest.fn();
    void ask(p.api).then(done);
    await jest.advanceTimersByTimeAsync(14_000);
    expect(p.asked.map((a) => [a.path, a.bearer])).toEqual([[path, "Bearer emma-access"]]);
    expect(done).not.toHaveBeenCalled();
    expect(await p.session.signedIn()).toBe(true);
    p.asked[0]!.answer(res(204));
    await settle();
    expect(done).toHaveBeenCalledTimes(1);
    expect(p.keychain.kept.size).toBe(0);
    expect(p.signedOut).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no answer", { code: "offline" }],
    ["503", { status: 503 }],
    ["429", { status: 429 }],
  ])("%s: thrown, asked once, and the login stays", async (how, error) => {
    const p = phone();
    await p.session.save(tokens("emma"));
    const failed = jest.fn();
    ask(p.api).catch(failed);
    await settle();
    if (how === "no answer") p.asked[0]!.fail();
    else p.asked[0]!.answer(res(Number(how)));
    await settle();
    expect(failed).toHaveBeenCalledWith(expect.objectContaining(error));
    expect(p.asked).toHaveLength(1);
    expect(await p.session.signedIn()).toBe(true);
    expect(p.signedOut).not.toHaveBeenCalled();
  });

  it("somebody else has signed in before the yes came: their login stays", async () => {
    const p = phone();
    await p.session.save(tokens("emma"));
    void ask(p.api);
    await settle();
    await p.session.signOut();
    await p.session.save(tokens("marcus"));
    p.asked[0]!.answer(res(204));
    await settle();
    expect(await p.session.accessToken()).toBe("marcus-access");
    expect(p.signedOut).toHaveBeenCalledTimes(1);
  });
});
