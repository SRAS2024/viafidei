/**
 * Held sign-ins (the security contract): 429 `network_held` with Retry-After says how long,
 * that the account is not locked, and what lets the member in now; Forgot password is drawn
 * as the way forward. `account_locked` keeps the website's words.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/errors";

const mockSignIn = jest.fn(async (_email: string, _password: string) => ({ agreement: null }));
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (run: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(run, [run]),
}));
jest.mock("@/account", () => ({
  signIn: (email: string, password: string) => mockSignIn(email, password),
}));

// eslint-disable-next-line import/first
import SignInScreen from "../app/account/sign-in";

async function signInWith(error: ApiError) {
  mockSignIn.mockImplementationOnce(async () => {
    throw error;
  });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SignInScreen />
    </SafeAreaProvider>,
  );
  await fireEvent.changeText(screen.getByTestId("sign-in-email"), "emma@example.org");
  await fireEvent.changeText(screen.getByTestId("sign-in-password"), "not-it");
  await act(async () => fireEvent.press(screen.getByTestId("sign-in-submit")));
}

describe("a held sign-in says why, kindly", () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
  });

  it("the network is held: how long, the account is fine, reset or mobile data helps", async () => {
    await signInWith(
      new ApiError("rate_limited", 429, { reason: "network_held", retryAfter: 12 * 60 }),
    );
    const said =
      "Too many wrong passwords have come from this network, so logging in from it is paused for 12 minutes. Your account is not locked. To log in now, reset your password, or try again on another network, such as mobile data.";
    expect(screen.getByTestId("sign-in-error")).toHaveTextContent(said);
    // Once the page has been named.
    await waitFor(
      () =>
        expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(said, {
          queue: true,
        }),
      { timeout: 5000 },
    );
    // "Forgot password" is drawn as the next thing to press (secondary, with an edge).
    expect(StyleSheet.flatten(screen.getByTestId("sign-in-forgot").props.style)).toMatchObject({
      borderWidth: 1,
    });
  });

  it("an account held after many wrong passwords keeps the website's words", async () => {
    await signInWith(new ApiError("rate_limited", 429, { reason: "account_locked" }));
    expect(screen.getByTestId("sign-in-error")).toHaveTextContent(
      "After many wrong passwords, this account is held for up to 15 minutes. Try again later, or reset your password to log in now.",
    );
  });

  it("an ordinary wrong password is not called a hold", async () => {
    await signInWith(new ApiError("unauthorized", 401, { reason: "invalid_credentials" }));
    expect(screen.getByTestId("sign-in-error")).toHaveTextContent(
      "Email or password is incorrect.",
    );
    expect(StyleSheet.flatten(screen.getByTestId("sign-in-forgot").props.style)).toMatchObject({
      borderWidth: 0,
    });
  });
});
