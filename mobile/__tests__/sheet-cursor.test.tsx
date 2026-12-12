/**
 * A sheet that closes gives VoiceOver back to what opened it: the rows of Profile settings
 * (Language, Prayer language, Church), whether something was chosen or only Close was pressed.
 * TalkBack goes back by itself, so nothing is asked of it.
 */
import { act, fireEvent, screen } from "expo-router/testing-library";

import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import { landedOn, listen, onDevice, openAt, passing, press, quiet } from "./support/app";

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("server_error", 500);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({ me: async () => null, logout: async () => undefined }),
    getSession: () => ({ signedIn: async () => false, accessToken: async () => null }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

beforeEach(async () => {
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman", myParish: null });
    signedInForTests();
  });
});
afterEach(async () => {
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

const ROWS = [
  ["language-row", "Deutsch"],
  ["prayer-language-row", "Latin"],
  ["church-row", "Byzantine"],
] as const;

describe.each(ROWS)("%s", (row, choice) => {
  it.each(["Close", choice])("%s: the cursor is on the row again", (how) =>
    onDevice({ os: "ios", width: 402, height: 874 }, async () => {
      await openAt("/profile/settings");
      await press(row);
      await passing(600);
      quiet();
      await fireEvent.press(screen.getAllByText(how).at(-1)!);
      await passing(1200);
      expect(landedOn()).toBe(row);
    }),
  );
});
