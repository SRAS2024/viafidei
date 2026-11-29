import { devFallbackBase, isAllowedBase, PRODUCTION_API, resolveApiBase } from "@/api/baseUrl";

describe("where the API is", () => {
  it("release builds use production only, whatever the overrides say", async () => {
    const fetch = jest.fn();
    await expect(
      resolveApiBase({
        isDev: false,
        os: "ios",
        override: "http://localhost:3000/api/v1",
        envBase: "https://evil.example/api",
        fetch,
      }),
    ).resolves.toBe(PRODUCTION_API);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("plain http is allowed only for this Mac, only in development", () => {
    expect(isAllowedBase("http://localhost:3000/api/v1", true)).toBe(true);
    expect(isAllowedBase("http://10.0.2.2:3000/api/v1", true)).toBe(true);
    expect(isAllowedBase("http://192.168.1.5:3000/api/v1", true)).toBe(false);
    expect(isAllowedBase("http://localhost:3000/api/v1", false)).toBe(false);
    expect(isAllowedBase("https://staging.example/api/v1", false)).toBe(false);
    expect(isAllowedBase(PRODUCTION_API, false)).toBe(true);
    expect(isAllowedBase("javascript:alert(1)", true)).toBe(false);
  });

  it("development: the override first", async () => {
    await expect(
      resolveApiBase({ isDev: true, os: "ios", override: "http://localhost:4000/api/v1/" }),
    ).resolves.toBe("http://localhost:4000/api/v1");
  });

  it("development: production once /catalog answers 200, else this Mac", async () => {
    const ok = jest.fn(async () => new Response("{}", { status: 200 }));
    await expect(resolveApiBase({ isDev: true, os: "ios", fetch: ok })).resolves.toBe(
      PRODUCTION_API,
    );
    const missing = jest.fn(async () => new Response("", { status: 404 }));
    await expect(resolveApiBase({ isDev: true, os: "android", fetch: missing })).resolves.toBe(
      devFallbackBase("android"),
    );
    const down = jest.fn(async () => {
      throw new TypeError("offline");
    });
    await expect(resolveApiBase({ isDev: true, os: "ios", fetch: down })).resolves.toBe(
      "http://localhost:3000/api/v1",
    );
  });
});
