import { randomInstallId, Session, type SecretStore, type Tokens } from "@/api/session";

function memoryStore(): SecretStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: async (k) => data.get(k) ?? null,
    set: async (k, v) => void data.set(k, v),
    delete: async (k) => void data.delete(k),
  };
}

const pair = (n: number, expiresInMs: number, now = 0): Tokens => ({
  accessToken: `vfa_${n}`,
  accessTokenExpiresAt: new Date(now + expiresInMs).toISOString(),
  refreshToken: `vfr_${n}`,
  refreshTokenExpiresAt: new Date(now + 60 * 86400_000).toISOString(),
});

it("returns the access token while it is fresh", async () => {
  const s = new Session(memoryStore(), jest.fn(), () => 0);
  await s.save(pair(1, 3600_000));
  await expect(s.accessToken()).resolves.toBe("vfa_1");
});

it("refreshes once for many waiting callers (single flight)", async () => {
  const refresh = jest.fn(async () => pair(2, 3600_000));
  const s = new Session(memoryStore(), refresh, () => 0);
  await s.save(pair(1, 30_000)); // ends within a minute
  const tokens = await Promise.all([s.accessToken(), s.accessToken(), s.accessToken()]);
  expect(tokens).toEqual(["vfa_2", "vfa_2", "vfa_2"]);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledWith("vfr_1");
});

it("a refused refresh signs the phone out and wipes the tokens", async () => {
  const store = memoryStore();
  const signedOut = jest.fn();
  const s = new Session(
    store,
    async () => null,
    () => 0,
    signedOut,
  );
  await s.save(pair(1, 0));
  await expect(s.accessToken()).resolves.toBeNull();
  expect(store.data.has("vf.tokens")).toBe(false);
  expect(signedOut).toHaveBeenCalled();
});

it("an offline refresh keeps the tokens for the next try", async () => {
  const store = memoryStore();
  const s = new Session(
    store,
    async () => {
      throw new Error("offline");
    },
    () => 0,
  );
  await s.save(pair(1, 0));
  await expect(s.refresh()).resolves.toBe(false);
  expect(store.data.has("vf.tokens")).toBe(true);
});

it("the install id is made once, from random bytes, in the allowed alphabet", async () => {
  const s = new Session(memoryStore(), jest.fn());
  const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256);
  const id = await s.installId(bytes);
  expect(id).toMatch(/^[A-Za-z0-9_-]{32}$/);
  await expect(s.installId(() => new Uint8Array(32))).resolves.toBe(id);
  expect(randomInstallId(() => new Uint8Array(32).fill(255))).toBe("-".repeat(32));
});
