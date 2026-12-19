/**
 * Verifying the email address in the apps (docs/api-v1.md §7.6): the code screen after
 * sign-up and from Account, Resend, the "Verify email" link opened in the app, and the words,
 * which are the website's (`site:auth.verify.*`).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/errors";
import { clearAccountDataHere, signOut } from "@/account";
import {
  codeRefusalOf,
  codeRefusalText,
  linkRefusalText,
  normalizeEmailCode,
} from "@/account/verify";
import { translate, type Locale, type MessageKey, type Translate } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { routeForIncoming } from "@/routes/links";
import { resetConnection, useConnection } from "@/offline/network";
import { holdVerifyToken, useVerifyLink } from "@/routes/verifyLink";
import { ACCOUNT_STORAGE_KEY, useAccount } from "@/store/account";

import { pressOf } from "./support/app";

const mockApi = {
  verifyEmail: jest.fn(),
  resendVerification: jest.fn(),
  verifyEmailLink: jest.fn(),
  me: jest.fn(async () => null),
  logout: jest.fn(async () => undefined),
};
const mockSession = { signedIn: jest.fn(async () => true) };
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
/** False: another page stands over this one. */
let mockInFront = true;

jest.mock("expo-router", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require("react-native");
  return {
    useSegments: () => [],
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    // The page is the one in front, as long as it is drawn.
    useFocusEffect: (effect: () => void | (() => void)) =>
      jest.requireActual("react").useEffect(effect, [effect]),
    useNavigation: () => ({ isFocused: () => mockInFront }),
    Redirect: ({ href }: { href: string }) => <RNText testID="redirect">{href}</RNText>,
  };
});
jest.mock("@/api", () => ({
  getAccountApi: () => mockApi,
  getSession: () => mockSession,
  setOnSignedOut: () => undefined,
  getApiClient: () => ({ get: async () => ({ data: null, source: "network", stale: false }) }),
}));

// eslint-disable-next-line import/first
import VerifyEmailScreen from "../app/account/verify-email";
// eslint-disable-next-line import/first
import VerifyLinkScreen from "../app/verify-email";
// eslint-disable-next-line import/first
import EmailSettingsScreen from "../app/(tabs)/(profile)/profile/settings/email";

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: false,
};
/** No email is live: all have expired, or none was ever sent (the website's words say both). */
const EXPIRED = translate("en", "site:auth.verify.code.leadExpired");
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd";

const t = (locale: Locale) => {
  const f = ((key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) =>
    translate(locale, key, vars)) as Translate;
  f.locale = locale;
  return f;
};

/** Opens the page and lets it be named (450 ms after it opens). */
async function open(ui: React.ReactElement, ms = 1000) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      {ui}
    </SafeAreaProvider>,
  );
  await wait(ms);
}
/** Opens the page; it has been named, and the member begins. */
async function show(ui: React.ReactElement) {
  await open(ui);
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
}

const said = () =>
  (AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock).mock.calls.map(
    (c) => c[0] as string,
  );
/** What the screen reader was put on, in order. */
const focused = () =>
  (AccessibilityInfo.sendAccessibilityEvent as jest.Mock).mock.calls
    .filter((c) => c[1] === "focus")
    .map((c) => (c[0] as { props: { testID?: string } }).props.testID);
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const field = () => screen.getByTestId("verify-code");
const typeCode = (code: string) => fireEvent.changeText(field(), code);
const pressVerify = () =>
  act(async () => fireEvent.press(screen.getByRole("button", { name: "Verify" })));
/** The page's parts, in the order the screen reader meets them. */
const order = () => {
  const ids: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n === "string") return;
    const { props, children } = n as { props: { testID?: string }; children?: unknown[] };
    if (/^verify-/.test(props.testID ?? "")) ids.push(props.testID!);
    children?.forEach(walk);
  };
  walk(screen.getByTestId("screen-verify-email"));
  return ids;
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockParams = {};
  mockInFront = true;
  mockRouter.canGoBack.mockReturnValue(true);
  useAccount.setState({ user: { ...EMMA }, agreementRequired: false, emailUnsentFor: null });
  useVerifyLink.setState({ pending: null });
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  resetConnection();
});

describe("the code as typed", () => {
  it("is read as the server reads it: spaced as the email shows it, dashed, full-width", () => {
    expect(normalizeEmailCode("123 456")).toBe("123456");
    expect(normalizeEmailCode(" 123-456 ")).toBe("123456");
    expect(normalizeEmailCode("１２３４５６")).toBe("123456");
    expect(normalizeEmailCode("12345")).toBeNull();
    expect(normalizeEmailCode("1234567")).toBeNull();
    expect(normalizeEmailCode("12a456")).toBeNull();
  });

  it("a wrong code says the tries left only when two or fewer remain, in the reader's plural", () => {
    expect(codeRefusalText(t("en"), "invalid_code", 3)).toBe(
      "That code is not right. Check the email and try again.",
    );
    expect(codeRefusalText(t("en"), "invalid_code", 2)).toBe(
      "That code is not right. You have 2 tries left.",
    );
    expect(codeRefusalText(t("en"), "invalid_code", 1)).toBe(
      "That code is not right. You have 1 try left.",
    );
    expect(codeRefusalText(t("pl"), "invalid_code", 2)).toBe(
      "Ten kod jest nieprawidłowy. Masz jeszcze 2 próby.",
    );
    expect(codeRefusalText(t("ko"), "invalid_code", 1)).not.toMatch(/wrongLeft|\{count\}/);
    expect(codeRefusalText(t("es"), "too_many_tries")).toMatch(/^Este código ya no se puede/);
  });

  it("each refusal of the server has its own words", () => {
    const e = (status: number, reason?: string) =>
      new ApiError(status === 429 ? "rate_limited" : "invalid_request", status, { reason });
    expect(codeRefusalOf(e(400, "invalid_code"))).toBe("invalid_code");
    expect(codeRefusalOf(e(400, "expired"))).toBe("expired");
    expect(codeRefusalOf(e(400, "too_many_tries"))).toBe("too_many_tries");
    expect(codeRefusalOf(e(429))).toBe("rate_limited");
    expect(codeRefusalOf(new ApiError("unauthorized", 401))).toBe("signed_out");
    expect(codeRefusalOf(new ApiError("offline", 0))).toBe("offline");
    expect(codeRefusalOf(new Error("boom"))).toBe("error");
  });
});

describe("the code screen", () => {
  it("says where the email went, and its field is named for the code and offers the system's AutoFill", async () => {
    await show(<VerifyEmailScreen />);
    expect(screen.getByRole("header", { name: "Verify email" })).toBeTruthy();
    expect(screen.getByTestId("verify-lead")).toHaveTextContent(
      translate("en", "site:auth.verify.code.sent", { email: "emma.dawson@example.com" }),
    );
    expect(screen.getByLabelText("6-digit code")).toBe(field());
    expect(field().props.keyboardType).toBe("number-pad");
    expect(field().props.textContentType).toBe("oneTimeCode");
    expect(field().props.autoComplete).toBe("one-time-code");
    expect(screen.getByRole("button", { name: "Verify" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Resend verification email" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not now" })).toBeTruthy();
    // The doors have said the welcome: the page says no second one after its name.
    expect(said()).toEqual([]);
  });

  it.each(["", "12 34", "1234567"])(
    "a code that is not six digits (%j) is refused here: nothing is sent, and the field has the cursor and says why",
    async (code) => {
      await show(<VerifyEmailScreen />);
      await typeCode(code);
      await pressVerify();
      await wait(80);
      expect(mockApi.verifyEmail).not.toHaveBeenCalled();
      const words = "Enter the 6 digits of the code in the email.";
      expect(field().props.accessibilityLabel).toBe(`6-digit code, ${words}`);
      expect(
        screen.getByTestId("verify-code-error", { includeHiddenElements: true }),
      ).toHaveTextContent(words);
      expect(focused()).toEqual(["verify-code"]);
      // The field alone says it.
      expect(said()).toEqual([]);
      expect(screen.queryByTestId("verify-error")).toBeNull();
      // Typing again answers it.
      await typeCode("123 456");
      expect(field().props.accessibilityLabel).toBe("6-digit code");
    },
  );

  it("a code pasted with the space of the email around it is taken whole: the field cuts nothing", async () => {
    mockApi.verifyEmail.mockResolvedValueOnce({ user: { ...EMMA, emailVerified: true } });
    await show(<VerifyEmailScreen />);
    expect(field().props.maxLength).toBeUndefined();
    const pasted = `${" ".repeat(24)}123 456\n`;
    await typeCode(pasted);
    expect(field().props.value).toBe(pasted);
    await pressVerify();
    await wait(400);
    expect(mockApi.verifyEmail).toHaveBeenCalledWith("123456");
    expect(focused()).toEqual(["verify-done"]);
  });

  it("a wrong code with two tries left: the field has the cursor and says so; the code stays", async () => {
    mockApi.verifyEmail.mockRejectedValueOnce(
      new ApiError("invalid_request", 400, { reason: "invalid_code", triesLeft: 2 }),
    );
    await show(<VerifyEmailScreen />);
    await typeCode("123 456");
    await pressVerify();
    await wait(80);
    expect(mockApi.verifyEmail).toHaveBeenCalledWith("123456");
    expect(field().props.accessibilityLabel).toBe(
      "6-digit code, That code is not right. You have 2 tries left.",
    );
    expect(field().props.value).toBe("123 456");
    expect(focused()).toEqual(["verify-code"]);
    expect(said()).toEqual([]);
  });

  it.each<[string, ApiError, string]>([
    [
      "run out",
      new ApiError("invalid_request", 400, { reason: "expired" }),
      "site:auth.verify.code.expired",
    ],
    [
      "tried too often",
      new ApiError("invalid_request", 400, { reason: "too_many_tries" }),
      "site:auth.verify.code.tooManyTries",
    ],
    ["asked too often", new ApiError("rate_limited", 429), "site:auth.verify.code.rateLimited"],
    ["offline", new ApiError("offline", 0), "account.offline"],
    // Round 4: no answer while the phone is online: Via Fidei is not answering.
    ["not answered, online", new ApiError("offline", 0), "noAnswer.tryAgain"],
    ["a server error", new ApiError("server_error", 500), "site:auth.verify.code.error"],
  ])(
    "%s: typing again does not help, so it is said once, directly above Verify",
    async (name, error, key) => {
      // The phone is offline (src/offline/network.ts): round 4, only then the offline words.
      if (name === "offline") useConnection.setState({ offline: true });
      mockApi.verifyEmail.mockRejectedValueOnce(error);
      await show(<VerifyEmailScreen />);
      await typeCode("123456");
      await pressVerify();
      await wait(80);
      const words = translate("en", key as MessageKey);
      expect(screen.getByTestId("verify-error")).toHaveTextContent(words);
      expect(said()).toEqual([words]);
      // Nothing is wrong with the field, and the cursor stays on the button.
      expect(field().props.accessibilityLabel).toBe("6-digit code");
      expect(focused()).toEqual([]);
      const parts = order();
      expect(parts[parts.indexOf("verify-error") + 1]).toBe("verify-submit");
      // Another try takes it away.
      mockApi.verifyEmail.mockResolvedValueOnce({ user: { ...EMMA, emailVerified: true } });
      await pressVerify();
      expect(screen.queryByTestId("verify-error")).toBeNull();
    },
  );

  it("not answered, online, then the phone goes offline: the words change where they stand, and nothing more is said (round 4, round 2)", async () => {
    mockApi.verifyEmail.mockRejectedValueOnce(new ApiError("offline", 0));
    await show(<VerifyEmailScreen />);
    await typeCode("123456");
    await pressVerify();
    await wait(80);
    const online = translate("en", "noAnswer.tryAgain");
    const offline = translate("en", "account.offline");
    expect(screen.getByTestId("verify-error")).toHaveTextContent(online);
    expect(said()).toEqual([online]);
    await act(async () => useConnection.setState({ offline: true }));
    await wait(2000);
    expect(screen.getByTestId("verify-error")).toHaveTextContent(offline);
    expect(said()).toEqual([online]);
    await act(async () => useConnection.setState({ offline: false }));
    await wait(2000);
    expect(screen.getByTestId("verify-error")).toHaveTextContent(online);
    expect(said()).toEqual([online]);
  });

  it("answered under another page: the refusal is said there, and the cursor stays where the person is", async () => {
    let refuse: (e: ApiError) => void = () => undefined;
    mockApi.verifyEmail.mockImplementationOnce(
      () => new Promise((_resolve, reject) => (refuse = reject)),
    );
    await show(<VerifyEmailScreen />);
    await typeCode("123456");
    await pressVerify();
    mockInFront = false;
    await act(async () =>
      refuse(new ApiError("invalid_request", 400, { reason: "invalid_code", triesLeft: 4 })),
    );
    // Not while the page in front is being named.
    await wait(500);
    expect(said()).toEqual([]);
    await wait(500);
    expect(said()).toEqual([translate("en", "site:auth.verify.code.wrong")]);
    expect(focused()).toEqual([]);
    expect(field().props.accessibilityLabel).toContain(
      translate("en", "site:auth.verify.code.wrong"),
    );
  });

  it("verified by the email's link, left while it was being checked: the form goes, and what replaced it has the cursor", async () => {
    await show(<VerifyEmailScreen />);
    await act(async () => useAccount.setState({ user: { ...EMMA, emailVerified: true } }));
    expect(screen.queryByTestId("verify-code")).toBeNull();
    await wait(400);
    expect(focused()).toEqual(["verify-done"]);
    // It says itself; nothing is announced besides.
    expect(said()).toEqual([]);
  });

  it("verified by the email's link while its page stands over this one: that page has the cursor", async () => {
    await show(<VerifyEmailScreen />);
    mockInFront = false;
    await act(async () => useAccount.setState({ user: { ...EMMA, emailVerified: true } }));
    await wait(1000);
    expect(screen.getByTestId("verify-done")).toBeTruthy();
    expect(focused()).toEqual([]);
    expect(said()).toEqual([]);
  });

  it("opened by a member whose address is verified: named as any page, with nothing pulled ahead", async () => {
    useAccount.setState({ user: { ...EMMA, emailVerified: true } });
    await open(<VerifyEmailScreen />);
    expect(screen.getByTestId("verify-done").props.accessibilityLabel).toBe(
      translate("en", "site:auth.verify.alreadyVerified"),
    );
    expect(focused()).not.toContain("verify-done");
  });

  it("verified under another page: said there, and the cursor stays where the person is", async () => {
    let accept: (answer: unknown) => void = () => undefined;
    mockApi.verifyEmail.mockImplementationOnce(() => new Promise((resolve) => (accept = resolve)));
    await show(<VerifyEmailScreen />);
    await typeCode("123456");
    await pressVerify();
    mockInFront = false;
    await act(async () => accept({ user: { ...EMMA, emailVerified: true } }));
    await wait(500);
    expect(said()).toEqual([]);
    await wait(500);
    expect(said()).toEqual([translate("en", "site:auth.verify.success")]);
    expect(focused()).toEqual([]);
    expect(screen.getByTestId("verify-done")).toBeTruthy();
  });

  it.each<[string, ApiError | null, MessageKey]>([
    ["right", null, "site:auth.verify.success"],
    [
      "wrong",
      new ApiError("invalid_request", 400, { reason: "invalid_code", triesLeft: 4 }),
      "site:auth.verify.code.wrong",
    ],
    // Round 4: the phone is online: Via Fidei is not answering.
    ["not answered", new ApiError("offline", 0), "noAnswer.tryAgain"],
  ])(
    "Not now while the code was on its way, and it is %s: said, once the page in front has been named",
    async (_name, error, key) => {
      let answer: () => void = () => undefined;
      mockApi.verifyEmail.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            answer = () =>
              error ? reject(error) : resolve({ user: { ...EMMA, emailVerified: true } });
          }),
      );
      await show(<VerifyEmailScreen />);
      await typeCode("123456");
      await pressVerify();
      await screen.unmount();
      await act(async () => answer());
      await wait(500);
      expect(said()).toEqual([]);
      await wait(500);
      expect(said()).toEqual([translate("en", key)]);
      expect(focused()).toEqual([]);
    },
  );

  it("pressed twice, one code is sent: a wrong one would take two of its tries", async () => {
    mockApi.verifyEmail.mockRejectedValue(
      new ApiError("invalid_request", 400, { reason: "invalid_code", triesLeft: 4 }),
    );
    await show(<VerifyEmailScreen />);
    await typeCode("123456");
    const run = pressOf(screen.getByTestId("verify-submit"));
    await act(async () => {
      run();
      run();
    });
    expect(mockApi.verifyEmail).toHaveBeenCalledTimes(1);
    mockApi.verifyEmail.mockReset();
  });

  it("the right code: verified, said where the form was, with Continue", async () => {
    mockApi.verifyEmail.mockResolvedValueOnce({ user: { ...EMMA, emailVerified: true } });
    await show(<VerifyEmailScreen />);
    await fireEvent.changeText(screen.getByLabelText("6-digit code"), "123456");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Verify" })));
    expect(useAccount.getState().user?.emailVerified).toBe(true);
    const done = screen.getByTestId("verify-done");
    expect(done.props.accessibilityLabel).toBe("Your email is verified. Thank you!");
    expect(screen.queryByLabelText("6-digit code")).toBeNull();
    await wait(400);
    expect(focused()).toEqual(["verify-done"]);
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it("no live code left: the lead says the email expired, and Resend sends a new one", async () => {
    mockApi.verifyEmail.mockRejectedValueOnce(
      new ApiError("invalid_request", 400, { reason: "expired" }),
    );
    mockApi.resendVerification.mockResolvedValueOnce({ email: "emma.dawson@example.com" });
    await show(<VerifyEmailScreen />);
    await fireEvent.changeText(screen.getByLabelText("6-digit code"), "123456");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Verify" })));
    expect(screen.getByTestId("verify-lead-notice")).toHaveTextContent(EXPIRED);
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Resend verification email" })),
    );
    expect(mockApi.resendVerification).toHaveBeenCalledTimes(1);
    await wait(20);
    expect(said()).toContain("We have sent a new verification email to emma.dawson@example.com.");
    expect(screen.getByTestId("verify-lead")).toHaveTextContent(
      /^We have sent a verification email to emma\.dawson@example\.com\./,
    );
    expect(screen.queryByTestId("verify-lead-notice")).toBeNull();
  });

  it("Resend refused: too soon, or the email could not be sent, in the website's words", async () => {
    mockApi.resendVerification
      .mockRejectedValueOnce(new ApiError("rate_limited", 429))
      .mockRejectedValueOnce(new ApiError("unavailable", 503, { reason: "email_not_sent" }));
    await show(<VerifyEmailScreen />);
    const resend = () =>
      act(async () =>
        fireEvent.press(screen.getByRole("button", { name: "Resend verification email" })),
      );
    await resend();
    expect(screen.getByTestId("verify-resend-error")).toHaveTextContent(
      "Please wait before requesting another verification email.",
    );
    await resend();
    expect(screen.getByTestId("verify-resend-error")).toHaveTextContent(
      translate("en", "site:auth.verify.resendDeliveryFailed"),
    );
  });

  it.each<[string, ApiError | null, MessageKey]>([
    ["sent", null, "site:auth.verify.code.resent"],
    ["refused", new ApiError("rate_limited", 429), "site:auth.verify.resendRateLimited"],
  ])(
    "Not now while Resend was on its way, and it is %s: said once all the same",
    async (_name, error, key) => {
      let answer: () => void = () => undefined;
      mockApi.resendVerification.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            answer = () => (error ? reject(error) : resolve({ email: EMMA.email }));
          }),
      );
      await show(<VerifyEmailScreen />);
      await act(async () =>
        fireEvent.press(screen.getByRole("button", { name: "Resend verification email" })),
      );
      await screen.unmount();
      await act(async () => answer());
      await wait(1000);
      expect(said()).toEqual([translate("en", key, { email: EMMA.email })]);
    },
  );

  it("verified meanwhile (Resend answers 409): the phone learns it and says so", async () => {
    mockApi.resendVerification.mockRejectedValueOnce(
      new ApiError("conflict", 409, { reason: "already_verified" }),
    );
    await show(<VerifyEmailScreen />);
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Resend verification email" })),
    );
    expect(useAccount.getState().user?.emailVerified).toBe(true);
    expect(screen.getByTestId("verify-done").props.accessibilityLabel).toBe(
      "Your email is already verified.",
    );
  });

  it("the email could not be sent at sign-up: the lead says so and Resend is the way on", async () => {
    mockParams = { sent: "0" };
    await show(<VerifyEmailScreen />);
    expect(screen.getByTestId("verify-lead-notice")).toHaveTextContent(
      translate("en", "site:auth.verify.code.notSent"),
    );
  });

  describe("opened again later, by a member whose sign-up sent no email", () => {
    const leadIs = async (text: string | RegExp) => {
      await show(<VerifyEmailScreen />);
      const sent = screen.queryByTestId("verify-lead");
      expect(sent ?? screen.getByTestId("verify-lead-notice")).toHaveTextContent(text);
      await cleanup();
    };
    const WE_SENT = /^We have sent a verification email to emma\.dawson@example\.com\./;

    beforeEach(() => useAccount.setState({ emailUnsentFor: EMMA.id }));

    it("it never says that one was sent, until a Resend has gone out", async () => {
      await leadIs(EXPIRED);
      const resend = async () => {
        await show(<VerifyEmailScreen />);
        await act(async () =>
          fireEvent.press(screen.getByRole("button", { name: "Resend verification email" })),
        );
      };
      // Refused, or without an answer: still none.
      mockApi.resendVerification
        .mockRejectedValueOnce(new ApiError("unavailable", 503, { reason: "email_not_sent" }))
        .mockRejectedValueOnce(new ApiError("offline", 0));
      for (const again of [1, 2]) {
        await resend();
        expect(screen.getByTestId("verify-lead-notice")).toHaveTextContent(EXPIRED);
        await cleanup();
        expect(mockApi.resendVerification).toHaveBeenCalledTimes(again);
      }
      mockApi.resendVerification.mockResolvedValueOnce({ email: EMMA.email });
      await resend();
      expect(screen.getByTestId("verify-lead")).toHaveTextContent(WE_SENT);
      await cleanup();
      await leadIs(WE_SENT);
    });

    it("the phone remembers it when the app starts again, and over logging out and in", async () => {
      const kept = await AsyncStorage.getItem(ACCOUNT_STORAGE_KEY);
      useAccount.setState({ user: null, emailUnsentFor: null });
      await AsyncStorage.setItem(ACCOUNT_STORAGE_KEY, kept ?? "");
      await useAccount.persist.rehydrate();
      await leadIs(EXPIRED);

      await act(async () => signOut());
      expect(useAccount.getState().user).toBeNull();
      useAccount.setState({ user: { ...EMMA } });
      await leadIs(EXPIRED);
    });

    it("it is nothing to another member, and goes with the account when that is deleted", async () => {
      useAccount.setState({ user: { ...EMMA, id: "u2" } });
      mockApi.resendVerification.mockResolvedValueOnce({ email: EMMA.email });
      await leadIs(WE_SENT);
      await show(<VerifyEmailScreen />);
      await act(async () =>
        fireEvent.press(screen.getByRole("button", { name: "Resend verification email" })),
      );
      await cleanup();
      expect(useAccount.getState().emailUnsentFor).toBe(EMMA.id);

      useAccount.setState({ user: { ...EMMA } });
      await act(async () => clearAccountDataHere());
      expect(useAccount.getState().emailUnsentFor).toBeNull();
    });
  });

  it("Not now goes on into the app (verifying is never required)", async () => {
    await show(<VerifyEmailScreen />);
    await fireEvent.press(screen.getByRole("button", { name: "Not now" }));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(mockApi.verifyEmail).not.toHaveBeenCalled();
  });

  it("signed out: a word on logging in first", async () => {
    useAccount.setState({ user: null });
    await show(<VerifyEmailScreen />);
    expect(
      screen.getByText("Log in to enter the 6-digit code from your verification email."),
    ).toBeTruthy();
    expect(screen.queryByLabelText("6-digit code")).toBeNull();
  });
});

describe("the email's Verify email link, opened in the app", () => {
  it("only the token is kept, and it never becomes part of the route", () => {
    expect(
      routeForIncoming(`https://etviafidei.com/verify-email?utm_source=x&token=${TOKEN}#top`),
    ).toBe(`/verify-email?token=${TOKEN}`);
    expect(routeForIncoming("https://etviafidei.com/verify-email")).toBe("/verify-email");
    expect(routeForIncoming("https://etviafidei.com/verify-email?token=short")).toBe(
      "/verify-email",
    );
    expect(routeForIncoming("https://evil.example/verify-email?token=" + TOKEN)).toBe("/");
    const route = holdVerifyToken(
      routeForIncoming(`https://etviafidei.com/verify-email?token=${TOKEN}`),
    );
    expect(route).toBe("/verify-email");
    expect(useVerifyLink.getState().pending?.token).toBe(TOKEN);
    // Every other route passes untouched.
    expect(holdVerifyToken("/prayers/hail-mary")).toBe("/prayers/hail-mary");
  });

  it("verifies with the token (the bearer too when signed in) and says so", async () => {
    mockApi.verifyEmailLink.mockResolvedValueOnce({ user: { ...EMMA, emailVerified: true } });
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await show(<VerifyLinkScreen />);
    expect(mockApi.verifyEmailLink).toHaveBeenCalledWith(TOKEN, true);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      "Your email is verified. Thank you!",
    );
    expect(useAccount.getState().user?.emailVerified).toBe(true);
    // The token left memory once sent.
    expect(useVerifyLink.getState().pending).toBeNull();
  });

  it("a slow answer: that it is being checked is said once, after the page's name; then the answer", async () => {
    let accept: (answer: unknown) => void = () => undefined;
    mockApi.verifyEmailLink.mockImplementationOnce(
      () => new Promise((resolve) => (accept = resolve)),
    );
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await open(<VerifyLinkScreen />, 600);
    // Not into the page's name, which would cut it off.
    expect(said()).toEqual([]);
    await wait(5000);
    expect(said()).toEqual([translate("en", "site:auth.verify.checking")]);
    await act(async () => accept({ user: { ...EMMA, emailVerified: true } }));
    await wait(1000);
    expect(focused().at(-1)).toBe("verify-link-result");
    expect(said()).toHaveLength(1);
  });

  it("a quick answer is all there is to hear", async () => {
    mockApi.verifyEmailLink.mockResolvedValueOnce({ user: { ...EMMA, emailVerified: true } });
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await open(<VerifyLinkScreen />, 3000);
    expect(focused().at(-1)).toBe("verify-link-result");
    expect(said()).toEqual([]);
  });

  it("signed out, the link still verifies (it is the proof), without a bearer", async () => {
    useAccount.setState({ user: null });
    mockApi.verifyEmailLink.mockResolvedValueOnce({ user: null });
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await show(<VerifyLinkScreen />);
    expect(mockApi.verifyEmailLink).toHaveBeenCalledWith(TOKEN, false);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      "Your email is verified. Thank you!",
    );
  });

  it("a link run out names the Resend button under it when signed in; an unknown one says it is invalid", async () => {
    mockApi.verifyEmailLink.mockRejectedValueOnce(
      new ApiError("invalid_request", 400, { reason: "expired" }),
    );
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await show(<VerifyLinkScreen />);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      "This verification link has expired. Select “Resend verification email” to get a new one.",
    );
    expect(screen.getByRole("button", { name: "Resend verification email" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

    mockApi.verifyEmailLink.mockRejectedValueOnce(
      new ApiError("invalid_request", 400, { reason: "invalid_link" }),
    );
    await act(async () => holdVerifyToken(`/verify-email?token=${TOKEN}`));
    await act(async () => undefined);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      "This verification link is invalid.",
    );
  });

  it("signed out there is no such button: the sentence sends to the profile, as on the website", async () => {
    useAccount.setState({ user: null });
    mockApi.verifyEmailLink.mockRejectedValueOnce(
      new ApiError("invalid_request", 400, { reason: "expired" }),
    );
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await show(<VerifyLinkScreen />);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      translate("en", "site:auth.verify.expiredToken"),
    );
    expect(screen.queryByRole("button", { name: "Resend verification email" })).toBeNull();
  });

  it.each(SUPPORTED_LOCALES)(
    "%s: the sentence of a link run out names the button as it is drawn",
    (locale) => {
      const text = linkRefusalText(t(locale), "expired", true);
      expect(text).toContain(translate(locale, "site:auth.verify.resend"));
      expect(text).not.toMatch(/[{}]/);
      // The button gives a new link, so nobody is sent to another page for it.
      expect(text).not.toBe(translate(locale, "site:auth.verify.expiredToken"));
    },
  );

  it("offline: says so, and Try again sends the same link again", async () => {
    // The phone is offline (src/offline/network.ts): round 4, only then the offline words.
    useConnection.setState({ offline: true });
    mockApi.verifyEmailLink
      .mockRejectedValueOnce(new ApiError("offline", 0))
      .mockResolvedValueOnce({ user: null });
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await show(<VerifyLinkScreen />);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      "You're offline. Connect to the internet and try again.",
    );
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Try again" })));
    expect(mockApi.verifyEmailLink).toHaveBeenLastCalledWith(TOKEN, true);
    expect(screen.getByTestId("verify-link-result").props.accessibilityLabel).toBe(
      "Your email is verified. Thank you!",
    );
  });

  it("a link without a token while an old answer is shown leads on, never to the old answer", async () => {
    mockApi.verifyEmailLink.mockRejectedValueOnce(
      new ApiError("invalid_request", 400, { reason: "invalid_link" }),
    );
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await show(<VerifyLinkScreen />);
    expect(screen.getByTestId("verify-link-result")).toBeTruthy();
    await act(async () => {
      expect(holdVerifyToken(routeForIncoming("https://etviafidei.com/verify-email"))).toBe(
        "/verify-email",
      );
    });
    expect(screen.getByTestId("redirect")).toHaveTextContent("/account/verify-email");
    expect(mockApi.verifyEmailLink).toHaveBeenCalledTimes(1);
  });

  it("without a token: the code screen when signed in, else Today", async () => {
    await show(<VerifyLinkScreen />);
    expect(screen.getByTestId("redirect")).toHaveTextContent("/account/verify-email");
    await act(async () => useAccount.setState({ user: null }));
    await show(<VerifyLinkScreen />);
    expect(screen.getAllByTestId("redirect").at(-1)).toHaveTextContent("/");
  });
});

/**
 * Polish lane data, round 4: offline, the line under the bar says what holds on the page. Outside
 * the tabs (after Create account, over the tabs, the email's link) the page shows no saved copy:
 * "Connect to the internet and try again", signed in too. In Settings, inside the tabs, it is the
 * app's own line, as the app says it there (OfflineVoice).
 */
describe("offline, the line under the bar (round 4)", () => {
  const lines = () =>
    screen
      .queryAllByTestId("offline-line", { includeHiddenElements: true })
      .map((l) => l.props.accessibilityLabel as string);
  beforeEach(async () => {
    await act(async () => useConnection.setState({ offline: true }));
  });
  afterEach(async () => {
    await act(async () => useConnection.setState({ offline: false }));
  });

  it("the code page outside the tabs, signed in: what holds there", async () => {
    await open(<VerifyEmailScreen />);
    expect(lines()).toEqual([translate("en", "account.offline")]);
  });

  it("the code page in Settings, inside the tabs: the app's own line", async () => {
    await open(<EmailSettingsScreen />);
    expect(lines()).toEqual([translate("en", "offline.line")]);
  });

  it("the email's link, checked and answered: what holds there", async () => {
    mockApi.verifyEmailLink.mockResolvedValueOnce({ user: { ...EMMA, emailVerified: true } });
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await open(<VerifyLinkScreen />);
    expect(screen.getByTestId("verify-link-result")).toBeTruthy();
    expect(lines()).toEqual([translate("en", "account.offline")]);
  });

  // Round 5: while the link is still being checked too, signed in or out (no test held it).
  it.each([
    { who: "signed in", user: { ...EMMA } },
    { who: "signed out", user: null },
  ])("the email's link while it is checked, $who: what holds there (round 5)", async ({ user }) => {
    mockApi.verifyEmailLink.mockImplementationOnce(() => new Promise(() => undefined));
    await act(async () => useAccount.setState({ user }));
    holdVerifyToken(`/verify-email?token=${TOKEN}`);
    await open(<VerifyLinkScreen />);
    expect(screen.getByTestId("verify-link-checking")).toBeTruthy();
    expect(screen.queryByTestId("verify-link-result")).toBeNull();
    expect(lines()).toEqual([translate("en", "account.offline")]);
  });
});
