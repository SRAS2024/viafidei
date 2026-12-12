/**
 * The app opened without a network, an hour or more after it was last used: the access token
 * has ended (it lives one hour) and cannot be refreshed. The member stays signed in, with the
 * journals and the saved readings kept on the device; only the server's own refusal signs the
 * device out. Real client, session and account store; the Keychain and the network are fakes.
 */
import { bootAccount, resetBootForTests } from "@/account";
import { useAccount } from "@/store/account";
import { useJournals } from "@/store/journals";

const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKeychain.set(k, v),
  deleteItemAsync: async (k: string) => void mockKeychain.delete(k),
}));

const EMMA = { id: "u1", email: "emma@example.com", firstName: "Emma", lastName: "Dawson" };

/** The device as its last use left it, over an hour ago; then the network that answers now. */
function launch(answer: (url: string) => Promise<Response>): jest.Mock {
  const net = jest.fn(answer);
  global.fetch = net as never;
  mockKeychain.set(
    "vf.tokens",
    JSON.stringify({
      accessToken: "ended",
      accessTokenExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      refreshToken: "kept",
      refreshTokenExpiresAt: new Date(Date.now() + 50 * 86_400_000).toISOString(),
    }),
  );
  useAccount.getState().clear();
  useAccount.getState().setUser({ ...EMMA, emailVerified: true });
  const journals = useJournals.getState();
  journals.claim(EMMA.id);
  journals.setDraft("new", {
    title: "Lent",
    body: "Words not saved yet",
    date: "2026-12-12",
    failed: true,
  });
  resetBootForTests();
  return net;
}

const refused = (status: number, reason: string) =>
  ({
    ok: false,
    status,
    headers: { get: () => null },
    text: async () => JSON.stringify({ error: { reason } }),
  }) as unknown as Response;

const stillHere = () => {
  expect(useAccount.getState().user?.id).toBe(EMMA.id);
  expect(useJournals.getState().drafts.new?.body).toBe("Words not saved yet");
  expect(mockKeychain.has("vf.tokens")).toBe(true);
};

it("offline: the member stays signed in and no word is lost", async () => {
  const net = launch(async () => {
    throw new TypeError("Network request failed");
  });
  await bootAccount();
  expect(net).toHaveBeenCalled();
  stillHere();
});

it("the server is in trouble, or asks to wait: the same", async () => {
  launch(async () => refused(500, "server_error"));
  await bootAccount();
  stillHere();
  launch(async () => refused(429, "rate_limited"));
  await bootAccount();
  stillHere();
});

it("only the server's refusal signs the device out, and then nothing private stays", async () => {
  launch(async () => refused(401, "invalid_token"));
  await bootAccount();
  expect(useAccount.getState().user).toBeNull();
  expect(useJournals.getState().drafts).toEqual({});
  expect(mockKeychain.has("vf.tokens")).toBe(false);
});
