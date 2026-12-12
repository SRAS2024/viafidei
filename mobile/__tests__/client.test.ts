import { ApiClient, buildQuery, parseRetryAfter, tokenRefusal, type FetchLike } from "@/api/client";
import { MemoryCache } from "@/api/cache";
import { ApiError, refusedField } from "@/api/errors";

type Call = { url: string; init?: RequestInit };

function response(
  status: number,
  body: unknown = null,
  headers: Record<string, string> = {},
): Response {
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
}

function setup(
  replies: (Response | Error)[],
  extra: Partial<ConstructorParameters<typeof ApiClient>[0]> = {},
) {
  const calls: Call[] = [];
  const sleeps: number[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const next = replies.shift();
    if (!next) throw new Error("no more replies");
    if (next instanceof Error) throw next;
    return next;
  };
  const cache = new MemoryCache();
  const client = new ApiClient({
    baseUrl: () => "https://etviafidei.com/api/v1",
    locale: () => "es",
    fetch,
    cache,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0,
    now: () => 1_000_000,
    ...extra,
  });
  return { client, calls, sleeps, cache };
}

const headerOf = (c: Call, name: string) => (c.init?.headers as Record<string, string>)[name];

it("sends the language, client headers, and a sorted query", async () => {
  const { client, calls } = setup([response(200, { ok: 1 }, { ETag: '"a"' })], {
    headers: () => ({ "X-Client": "viafidei-ios/1" }),
  });
  await client.get("/sections/prayers/items", { query: { pageSize: 50, filter: "marian", q: "" } });
  expect(calls[0].url).toBe(
    "https://etviafidei.com/api/v1/sections/prayers/items?filter=marian&lang=es&pageSize=50",
  );
  expect(headerOf(calls[0], "Accept-Language")).toBe("es");
  expect(headerOf(calls[0], "X-Client")).toBe("viafidei-ios/1");
});

it("revalidates with the ETag and reuses the saved copy on 304", async () => {
  const { client, calls } = setup([response(200, { v: 1 }, { ETag: '"v1"' }), response(304)]);
  await client.get("/catalog");
  const second = await client.get<{ v: number }>("/catalog");
  expect(headerOf(calls[1], "If-None-Match")).toBe('"v1"');
  expect(second).toEqual({ data: { v: 1 }, source: "revalidated", stale: false });
});

it("asked fresh: past the copies the network keeps, the saved one still offered for a 304", async () => {
  const { client, calls } = setup([
    response(200, { v: 1 }, { ETag: '"v1"' }),
    response(304),
    response(200, { v: 2 }, { ETag: '"v2"' }),
  ]);
  await client.get("/agreement");
  expect(headerOf(calls[0], "Cache-Control")).toBeUndefined();
  const same = await client.get<{ v: number }>("/agreement", { fresh: true });
  expect(headerOf(calls[1], "Cache-Control")).toBe("no-cache");
  expect(headerOf(calls[1], "If-None-Match")).toBe('"v1"');
  expect(same.data.v).toBe(1);
  const newer = await client.get<{ v: number }>("/agreement", { fresh: true });
  expect(newer).toEqual({ data: { v: 2 }, source: "network", stale: false });
});

it("serves the saved copy, marked stale, when the network is gone", async () => {
  const { client } = setup([
    response(200, { v: 1 }),
    new TypeError("Network request failed"),
    new TypeError("x"),
    new TypeError("x"),
  ]);
  await client.get("/items/prayer/hail-mary", { keep: true });
  const res = await client.get<{ v: number }>("/items/prayer/hail-mary");
  expect(res.source).toBe("cache");
  expect(res.stale).toBe(true);
  expect(res.data.v).toBe(1);
  expect(res.why).toMatchObject({ code: "offline" });
});

it("says why the saved copy stands in: the website's own refusal is not taken for no network", async () => {
  const { client } = setup([
    response(200, { v: 1 }),
    response(503),
    response(503),
    response(503),
    response(429, null, { "Retry-After": "60" }),
  ]);
  await client.get("/today");
  expect(await client.get("/today")).toMatchObject({
    data: { v: 1 },
    source: "cache",
    why: { code: "unavailable", status: 503 },
  });
  expect(await client.get("/today", { patienceMs: 4000 })).toMatchObject({
    data: { v: 1 },
    source: "cache",
    why: { code: "rate_limited", retryAfter: 60 },
  });
});

describe("a copy that is young enough (maxAgeMs)", () => {
  const HOUR = 3_600_000;

  it("is the answer: nobody is asked; an older one is asked for again", async () => {
    let now = 10 * HOUR;
    const { client, calls } = setup(
      [response(200, { v: 1 }, { ETag: '"1"' }), response(304), response(200, { v: 2 })],
      { now: () => now },
    );
    const read = () => client.get<{ v: number }>("/catalog", { maxAgeMs: HOUR });
    await read();
    now += HOUR - 1;
    expect(await read()).toEqual({ data: { v: 1 }, source: "recent", stale: false });
    expect(calls).toHaveLength(1);
    now += 1;
    expect(await read()).toMatchObject({ data: { v: 1 }, source: "revalidated" });
    expect(calls).toHaveLength(2);
    // The website has just said that it still stands.
    now += HOUR - 1;
    expect(await read()).toMatchObject({ source: "recent" });
    // Asked without an age, the website always has the word.
    expect(await client.get("/catalog")).toMatchObject({ data: { v: 2 }, source: "network" });
    expect(calls).toHaveLength(3);
  });

  it("one kept while the phone's clock was ahead has no age that can be known", async () => {
    let now = 10 * HOUR;
    const { client } = setup([response(200, { v: 1 }), response(200, { v: 2 })], {
      now: () => now,
    });
    await client.get("/catalog");
    now -= 5 * HOUR;
    expect(await client.get("/catalog", { maxAgeMs: 24 * HOUR })).toMatchObject({
      data: { v: 2 },
      source: "network",
    });
  });
});

it("says offline when there is nothing saved and no network", async () => {
  const { client, sleeps } = setup([new TypeError("x"), new TypeError("x"), new TypeError("x")]);
  await expect(client.get("/today")).rejects.toMatchObject({ code: "offline" });
  expect(sleeps).toEqual([500, 1000]);
});

describe("an answer that breaks off (Android hands it over as if it were whole)", () => {
  const cut = (status = 200) =>
    new Response('{"items":["Our Fa', { status, headers: { "Content-Type": "application/json" } });

  it("is asked for again, and when that fails too the saved copy is shown", async () => {
    const { client, calls, cache } = setup([
      cut(),
      response(200, { items: ["Our Father"] }),
      cut(),
      cut(),
      cut(),
      cut(),
      cut(),
      cut(),
    ]);
    const first = await client.get("/sections/prayers/items");
    expect(first).toMatchObject({ source: "network", data: { items: ["Our Father"] } });
    const second = await client.get("/sections/prayers/items");
    expect(second).toMatchObject({ source: "cache", data: { items: ["Our Father"] } });
    expect(cache.size()).toBe(1);
    await expect(client.get("/today")).rejects.toMatchObject({ code: "offline" });
    expect(calls).toHaveLength(8);
  });

  it("to something sent: no answer came, also when it is an empty one where words are due", async () => {
    for (const lost of [cut(), cut(401), new Response("", { status: 201 })]) {
      const { client } = setup([lost]);
      await expect(client.send("POST", "/me/journal", {})).rejects.toMatchObject({
        code: "offline",
        notSent: false,
      });
    }
    const { client } = setup([response(204)]);
    await expect(client.send("DELETE", "/me/journal/x")).resolves.toBeNull();
  });
});

it("given up while it waits to try again, a request is not tried again", async () => {
  const controller = new AbortController();
  const { client, calls } = setup([new TypeError("x"), response(200, { ok: 1 })], {
    sleep: async () => {
      controller.abort(); // the caller gave up meanwhile (Pray along, after 20 s)
    },
  });
  await expect(client.get("/pray-along", { signal: controller.signal })).rejects.toMatchObject({
    code: "offline",
  });
  expect(calls).toHaveLength(1);
});

it("waits for Retry-After on 429 and then succeeds", async () => {
  const { client, sleeps } = setup([
    response(429, { error: { code: "rate_limited", retryAfter: 2 } }, { "Retry-After": "2" }),
    response(200, { ok: true }),
  ]);
  const res = await client.get<{ ok: boolean }>("/search", { query: { q: "rosary" } });
  expect(sleeps).toEqual([2000]);
  expect(res.data.ok).toBe(true);
});

it("does not wait out a long Retry-After: falls back to the saved copy, else reports the wait", async () => {
  const { client } = setup([response(429, null, { "Retry-After": "120" })]);
  const err = (await client.get("/search", { query: { q: "x" } }).catch((e) => e)) as ApiError;
  expect(err.code).toBe("rate_limited");
  expect(err.retryAfter).toBe(120);
});

describe("a 400 says which fields it could not take", () => {
  const body = {
    error: {
      code: "invalid_request",
      message: "Email: Invalid email address",
      issues: [
        { path: "lastName", message: "Too small" },
        { path: "email", message: "Invalid email address" },
      ],
    },
  };
  const FIELDS = { firstName: "first", email: "email", lastName: "last" } as const;

  it.each([
    ["sent", (c: ApiClient) => c.send("POST", "/auth/register", {})],
    ["asked for", (c: ApiClient) => c.get("/me")],
  ])("%s: the first of them in the order of the page", async (_name, call) => {
    const { client } = setup([response(400, body)]);
    const e = (await call(client).catch((x: unknown) => x)) as ApiError;
    expect(e.status).toBe(400);
    expect(e.issues).toEqual(body.error.issues);
    expect(refusedField(e, FIELDS)).toBe("email");
    expect(refusedField(e, { password: "password" })).toBeNull();
  });

  it("an answer without them, or with something else there, names none", async () => {
    for (const issues of [undefined, null, "email", { email: 1 }, [null, "email", { path: 3 }]]) {
      const { client } = setup([response(400, { error: { code: "invalid_request", issues } })]);
      const e = (await client.send("POST", "/x", {}).catch((x: unknown) => x)) as ApiError;
      expect(e.issues).toEqual([]);
      expect(refusedField(e, FIELDS)).toBeNull();
    }
    expect(refusedField(new ApiError("offline", 0), FIELDS)).toBeNull();
    expect(refusedField(new Error("boom"), FIELDS)).toBeNull();
  });
});

it("hears of a refusal sooner when it says how long it will wait", async () => {
  const busy = () => response(429, null, { "Retry-After": "10" });
  const { client, sleeps } = setup([busy(), busy(), response(200, { ok: 1 })]);
  await expect(client.get("/today", { patienceMs: 4000 })).rejects.toMatchObject({
    code: "rate_limited",
    retryAfter: 10,
  });
  expect(sleeps).toEqual([]);
  await client.get("/today");
  expect(sleeps).toEqual([10_000]);
});

it("backs off on 500 and recovers", async () => {
  const { client, sleeps } = setup([response(500), response(502), response(200, { ok: 1 })]);
  await client.get("/catalog");
  expect(sleeps).toEqual([500, 1000]);
});

it("never retries a 404 and never serves a missing item from the cache", async () => {
  const { client, calls } = setup([
    response(200, { v: 1 }),
    response(404, { error: { code: "not_found", message: "x" } }),
  ]);
  await client.get("/items/prayer/x", { keep: true });
  await expect(client.get("/items/prayer/x")).rejects.toMatchObject({
    code: "not_found",
    status: 404,
  });
  expect(calls).toHaveLength(2);
});

it("drops the saved copy of a withdrawn item (410)", async () => {
  const { client, cache } = setup([
    response(200, { v: 1 }),
    response(410, { error: { code: "withdrawn" } }),
  ]);
  await client.get("/items/saint/x", { keep: true });
  expect(cache.size()).toBe(1);
  await expect(client.get("/items/saint/x")).rejects.toMatchObject({ code: "withdrawn" });
  expect(cache.size()).toBe(0);
});

describe("signed-in calls", () => {
  it("send the bearer token and are never cached", async () => {
    const { client, calls, cache } = setup([response(200, { user: { id: "u" } })], {
      getAccessToken: async () => "vfa_token",
    });
    await client.get("/me", { auth: true });
    expect(headerOf(calls[0], "Authorization")).toBe("Bearer vfa_token");
    expect(cache.size()).toBe(0);
  });

  it("refresh once on 401, then retry", async () => {
    let token = "old";
    const refresh = jest.fn(async () => {
      token = "new";
      return true;
    });
    const { client, calls } = setup(
      [
        response(401, { error: { code: "unauthorized", reason: "invalid_token" } }),
        response(200, { ok: 1 }),
      ],
      {
        getAccessToken: async () => token,
        refreshTokens: refresh,
      },
    );
    await client.get("/me", { auth: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(headerOf(calls[1], "Authorization")).toBe("Bearer new");
  });

  it.each([
    ["POST", "/me/password", { currentPassword: "typo", newPassword: "N3w-passphrase" }],
    ["DELETE", "/me", { currentPassword: "typo" }],
  ] as const)(
    "a wrong password (401 wrong_password) on %s %s is sent once: no refresh, no second try",
    async (method, path, body) => {
      const refresh = jest.fn(async () => true);
      const { client, calls } = setup(
        [
          response(401, { error: { code: "unauthorized", reason: "wrong_password" } }),
          response(204),
        ],
        { getAccessToken: async () => "t", refreshTokens: refresh },
      );
      await expect(client.send(method, path, body, { auth: true })).rejects.toMatchObject({
        code: "unauthorized",
        reason: "wrong_password",
      });
      expect(calls).toHaveLength(1);
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("send(): an expired token (401 invalid_token, or no reason) is refreshed and sent once more", async () => {
    let token = "old";
    const refresh = jest.fn(async () => {
      token = "new";
      return true;
    });
    const { client, calls } = setup(
      [
        response(401, { error: { code: "unauthorized", reason: "invalid_token" } }),
        response(204),
        response(401),
        response(204),
      ],
      { getAccessToken: async () => token, refreshTokens: refresh },
    );
    await client.send(
      "POST",
      "/me/password",
      { currentPassword: "x", newPassword: "y" },
      {
        auth: true,
      },
    );
    expect(headerOf(calls[1], "Authorization")).toBe("Bearer new");
    await client.send("DELETE", "/me/photo", undefined, { auth: true });
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(calls).toHaveLength(4);
    expect(tokenRefusal("wrong_password")).toBe(false);
    expect(tokenRefusal("missing_token")).toBe(true);
    expect(tokenRefusal(undefined)).toBe(true);
  });

  it("refused together: one refresh, and each is sent again with the new token", async () => {
    let token = "old";
    const refresh = jest.fn(async (refused: string) => {
      if (token === refused) token = "new";
      return true;
    });
    const server = (init?: RequestInit) =>
      (init?.headers as Record<string, string>).Authorization === `Bearer ${token}`
        ? response(200, { ok: 1 })
        : response(401, { error: { reason: "invalid_token" } });
    // The second refusal comes after the first request has had the token refreshed.
    const answers: (() => void)[] = [];
    const client = new ApiClient({
      baseUrl: () => "https://etviafidei.com/api/v1",
      locale: () => "en",
      cache: null,
      fetch: (_url, init) => {
        const refused = answers.length < 2;
        const answer = refused ? response(401) : server(init);
        return new Promise((resolve) => {
          answers.push(() => resolve(answer));
          if (!refused) resolve(answer);
        });
      },
      getAccessToken: async () => token,
      refreshTokens: refresh,
    });
    const first = client.send("POST", "/me/goals", {}, { auth: true });
    const second = client.get("/me", { auth: true });
    while (answers.length < 2) await Promise.resolve();
    answers[0]();
    await expect(first).resolves.toEqual({ ok: 1 });
    answers[1]();
    await expect(second).resolves.toMatchObject({ data: { ok: 1 } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith("old");
    expect(answers).toHaveLength(4);
  });

  it("the newer token is refused as well: it is refreshed once, and then the refusal stands", async () => {
    const tokens = ["first", "second", "third", "fourth"];
    const refresh = jest.fn(async () => Boolean(tokens.shift()));
    const { client, calls } = setup([response(401), response(401), response(401)], {
      // Another request had the first one refreshed while this one was on its way.
      getAccessToken: async () => {
        if (calls.length === 1 && tokens.length === 4) tokens.shift();
        return tokens[0];
      },
      refreshTokens: refresh,
    });
    await expect(client.get("/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(calls.map((c) => headerOf(c, "Authorization"))).toEqual([
      "Bearer first",
      "Bearer second",
      "Bearer third",
    ]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("give up after one refresh", async () => {
    const { client } = setup([response(401), response(401)], {
      getAccessToken: async () => "t",
      refreshTokens: async () => true,
    });
    await expect(client.get("/me", { auth: true })).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("fail fast without a token", async () => {
    const { client, calls } = setup([]);
    await expect(client.get("/me", { auth: true })).rejects.toMatchObject({
      reason: "missing_token",
    });
    expect(calls).toHaveLength(0);
  });

  it("a login that cannot be renewed offline: the request never went out, and the error says so", async () => {
    const offline = async () => {
      throw new ApiError("offline", 0);
    };
    const before = setup([], { getAccessToken: offline });
    await expect(
      before.client.send("POST", "/auth/logout-all", undefined, { auth: true }),
    ).rejects.toMatchObject({ code: "offline", notSent: true });
    expect(before.calls).toHaveLength(0);
    // The server refused the old token, and the renewal then got no answer: not done either.
    const after = setup([response(401)], {
      getAccessToken: async () => "t",
      refreshTokens: offline,
    });
    await expect(
      after.client.send("POST", "/auth/logout-all", undefined, { auth: true }),
    ).rejects.toMatchObject({ code: "offline", notSent: true });
    // The request itself went out and got no answer: it may have been done all the same.
    const sent = setup([new TypeError("Network request failed")], {
      getAccessToken: async () => "t",
    });
    await expect(
      sent.client.send("POST", "/auth/logout-all", undefined, { auth: true }),
    ).rejects.toMatchObject({ code: "offline", notSent: false });
    expect(sent.calls).toHaveLength(1);
  });

  it("a request that began in one login is never sent again in the next member's name", async () => {
    let login = 0;
    let token = "emma";
    const nextMember = async () => {
      login = 1;
      token = "marcus";
      return true;
    };
    for (const ask of [
      (c: ApiClient) => c.send("POST", "/auth/logout-all", undefined, { auth: true }),
      (c: ApiClient) => c.get("/me", { auth: true }),
    ]) {
      login = 0;
      token = "emma";
      const { client, calls } = setup([response(401), response(204)], {
        getAccessToken: async () => token,
        refreshTokens: nextMember,
        login: () => login,
      });
      await expect(ask(client)).rejects.toMatchObject({ status: 401 });
      expect(calls).toHaveLength(1);
      expect(headerOf(calls[0], "Authorization")).toBe("Bearer emma");
    }
  });
});

it("send() posts JSON and maps errors to codes and reasons", async () => {
  const { client, calls } = setup([
    response(422, { error: { code: "unprocessable", reason: "weak_password" } }),
  ]);
  await expect(client.send("POST", "/auth/register", { email: "a@b.c" })).rejects.toMatchObject({
    code: "unprocessable",
    reason: "weak_password",
  });
  expect(calls[0].init?.method).toBe("POST");
  expect(headerOf(calls[0], "Content-Type")).toBe("application/json");
});

describe("submit(): a form anybody may send", () => {
  const form = { name: "Emma Dawson", message: "Hello" };

  it("answers as the website did, whatever that was, with the login when there is one", async () => {
    const { client, calls } = setup([response(201, { ok: true }), response(429, { ok: false })], {
      getAccessToken: async () => "t",
    });
    await expect(client.submit("/support", form)).resolves.toEqual({
      status: 201,
      json: { ok: true },
    });
    await expect(client.submit("/support", form)).resolves.toEqual({
      status: 429,
      json: { ok: false },
    });
    expect(calls[0].url).toBe("https://etviafidei.com/api/v1/support");
    expect(headerOf(calls[0], "Authorization")).toBe("Bearer t");
    expect(calls[0].init?.body).toBe(JSON.stringify(form));
  });

  it("goes without one when nobody is logged in, or when the login cannot be had in time", async () => {
    jest.useFakeTimers();
    for (const getAccessToken of [
      async () => null,
      async () => Promise.reject(new ApiError("offline", 0)),
      () => new Promise<null>(() => undefined),
    ]) {
      const { client, calls } = setup([response(202, { ok: true })], { getAccessToken });
      const sent = client.submit("/support", form);
      await jest.advanceTimersByTimeAsync(5000);
      await expect(sent).resolves.toMatchObject({ status: 202 });
      expect(headerOf(calls[0], "Authorization")).toBeUndefined();
    }
    jest.useRealTimers();
  });

  it("no answer: offline, and nothing is sent a second time", async () => {
    const { client, calls } = setup([new TypeError("Network request failed")]);
    await expect(client.submit("/support", form)).rejects.toMatchObject({ code: "offline" });
    expect(calls).toHaveLength(1);
  });
});

it("helpers", () => {
  expect(buildQuery({ b: 2, a: "x y", c: null })).toBe("?a=x%20y&b=2");
  expect(parseRetryAfter("3", 0)).toBe(3000);
  expect(parseRetryAfter(null, 0)).toBeNull();
});
