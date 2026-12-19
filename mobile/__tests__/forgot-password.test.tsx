/**
 * Forgot password: an address the server would not take is refused beside the field; one press is
 * one email; what could not be done is said once, directly above the button; and when the email is
 * on its way, what replaced the form takes the cursor and says the rest.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { carryEmail } from "@/account/typedEmail";
import { ApiError } from "@/api/errors";
import { translate, type MessageKey } from "@/i18n";
import { resetConnection, useConnection } from "@/offline/network";
import { useAccount } from "@/store/account";

import { pressOf } from "./support/app";

const mockForgot = jest.fn(async (_email: string): Promise<unknown> => ({ ok: true }));
/** False: another page stands over this one. */
let mockInFront = true;
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  // The page is the one in front, as long as it is drawn.
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual("react").useEffect(effect, [effect]),
  useNavigation: () => ({ isFocused: () => mockInFront }),
}));
jest.mock("@/api", () => ({
  getAccountApi: () => ({ forgotPassword: (email: string) => mockForgot(email) }),
}));

// eslint-disable-next-line import/first
import ForgotPasswordScreen from "../app/account/forgot-password";

const en = (key: string, vars?: Record<string, string>) => translate("en", key as MessageKey, vars);
const BAD_ADDRESS = en("site:auth.forgot.invalidAddress");
const SENT = `${en("site:auth.forgot.success", { email: "emma@example.org" })} ${en("account.forgot.websiteNote")}`;

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ForgotPasswordScreen />
    </SafeAreaProvider>,
  );
  // The page has been named, and the member begins.
  await pass(1000);
  moved.mockClear();
}
const type = (text: string) => fireEvent.changeText(screen.getByTestId("forgot-email"), text);
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
/** The press, and the moment in which what it brings is drawn and said. */
const send = async () => {
  await act(async () => fireEvent.press(screen.getByTestId("forgot-submit")));
  await pass(20);
};
const named = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

let said: jest.SpyInstance;
let moved: jest.SpyInstance;
const heard = () => said.mock.calls.map((c) => c[0] as string);
const focused = () =>
  moved.mock.calls
    .filter((c) => c[1] === "focus")
    .map((c) => (c[0] as { props: { testID?: string } }).props.testID);

beforeEach(() => {
  jest.useFakeTimers();
  mockInFront = true;
  mockForgot.mockReset().mockResolvedValue({ ok: true });
  said = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  moved = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => undefined);
  said.mockClear();
  moved.mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  resetConnection();
});

it.each(["", "emma", "emma@example.org.", "emma@example,org", "o\u2019brien@example.org"])(
  "an address the server would not take (%j) is refused beside the field, and nothing is sent",
  async (address) => {
    await open();
    await type(address);
    await send();
    await pass(100);
    expect(mockForgot).not.toHaveBeenCalled();
    expect(named("forgot-email")).toBe(`Email, ${BAD_ADDRESS}`);
    expect(focused()).toEqual(["forgot-email"]);
    expect(heard()).toEqual([]);
    expect(screen.queryByTestId("forgot-error")).toBeNull();
    await type("emma@example.org");
    expect(named("forgot-email")).toBe("Email");
  },
);

it("the server's own refusal of the address (400) is the field's too", async () => {
  mockForgot.mockRejectedValueOnce(
    new ApiError("invalid_request", 400, { issues: [{ path: "email" }] }),
  );
  await open();
  await type("emma@example.org");
  await send();
  await pass(100);
  expect(named("forgot-email")).toBe(`Email, ${BAD_ADDRESS}`);
  expect(focused()).toEqual(["forgot-email"]);
  expect(heard()).toEqual([]);
});

it("pressed twice before the page is drawn busy: one email, and it is said once", async () => {
  await open();
  await type(" emma@example.org ");
  const run = pressOf(screen.getByTestId("forgot-submit"));
  await act(async () => {
    run();
    run();
  });
  expect(mockForgot.mock.calls).toEqual([["emma@example.org"]]);
});

it("sent: what replaced the form has the cursor and says it all; nothing is announced over it", async () => {
  await open();
  await type("emma@example.org");
  await send();
  expect(screen.queryByTestId("forgot-email")).toBeNull();
  expect(screen.queryByTestId("forgot-submit")).toBeNull();
  await pass(400);
  expect(focused()).toEqual(["forgot-sent"]);
  expect(named("forgot-sent")).toBe(SENT);
  expect(screen.getByTestId("forgot-sent").props.accessible).toBe(true);
  expect(heard()).toEqual([]);
  // Both sentences stand there to be read.
  for (const key of ["site:auth.forgot.success", "account.forgot.websiteNote"]) {
    expect(
      screen.getByText(en(key, { email: "emma@example.org" }), { includeHiddenElements: true }),
    ).toBeTruthy();
  }
});

it("sent while another page stands over it: said there, and the cursor stays where the person is", async () => {
  let answer: (ok: unknown) => void = () => undefined;
  mockForgot.mockImplementationOnce(() => new Promise((r) => (answer = r)));
  await open();
  await type("emma@example.org");
  await send();
  mockInFront = false;
  await act(async () => answer({ ok: true }));
  // Not while the page in front is being named.
  await pass(500);
  expect(heard()).toEqual([]);
  await pass(500);
  expect(heard()).toEqual([SENT]);
  expect(focused()).toEqual([]);
  // It is there to be read when the person comes back.
  expect(screen.getByTestId("forgot-sent")).toBeTruthy();
});

it.each([
  ["the address is refused", new ApiError("invalid_request", 400, { issues: [{ path: "email" }] })],
  ["no answer came", new ApiError("offline", 0)],
])(
  "%s while another page is open, or once this one has gone: said there, and the cursor stays",
  async (_name, error) => {
    // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
    const text = error.code === "offline" ? en("noAnswer.tryAgain") : BAD_ADDRESS;
    for (const where of ["covered", "gone"]) {
      mockInFront = true;
      said.mockClear();
      let refuse: (e: ApiError) => void = () => undefined;
      mockForgot.mockImplementationOnce(() => new Promise((_r, reject) => (refuse = reject)));
      await open();
      await type("emma@example.org");
      await send();
      if (where === "covered") mockInFront = false;
      else await screen.unmount();
      await act(async () => refuse(error));
      // Not while the page in front is being named. (A notice drawn under it says itself.)
      await pass(500);
      if (where === "gone" || text === BAD_ADDRESS) expect(heard()).toEqual([]);
      await pass(500);
      expect(heard()).toEqual([text]);
      expect(focused()).toEqual([]);
      if (where === "covered") await screen.unmount();
    }
  },
);

it.each([
  ["offline", new ApiError("offline", 0), "account.offline"],
  // Round 4: no answer while the phone is online: Via Fidei is not answering.
  ["no answer, online", new ApiError("offline", 0), "noAnswer.tryAgain"],
  ["too many", new ApiError("rate_limited", 429), "site:auth.forgot.rateLimitedFallback"],
  ["a server error", new ApiError("server_error", 500), "site:auth.forgot.error"],
])(
  "%s: said once, directly above the button; the address stays and can be sent again",
  async (name, error, key) => {
    resetConnection();
    // The phone is offline (src/offline/network.ts): round 4, only then the offline words.
    if (name === "offline") useConnection.setState({ offline: true });
    mockForgot.mockRejectedValueOnce(error);
    await open();
    await type("emma@example.org");
    await send();
    expect(heard()).toEqual([en(key)]);
    expect(screen.getByTestId("forgot-error")).toHaveTextContent(en(key));
    const ids: string[] = [];
    const walk = (n: unknown) => {
      if (!n || typeof n === "string") return;
      const { props, children } = n as { props: { testID?: string }; children?: unknown[] };
      if (/^forgot-/.test(props.testID ?? "")) ids.push(props.testID!);
      children?.forEach(walk);
    };
    walk(screen.getByTestId("screen-forgot"));
    expect(ids.slice(-2)).toEqual(["forgot-error", "forgot-submit"]);
    expect(screen.getByTestId("forgot-email").props.value).toBe("emma@example.org");
    await send();
    expect(mockForgot).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("forgot-sent")).toBeTruthy();
  },
);

it("the address typed at Log in stands in the field already, and is never cut", async () => {
  carryEmail("emma@example.org");
  await open();
  const field = screen.getByTestId("forgot-email");
  expect(field.props.value).toBe("emma@example.org");
  expect(field.props).toMatchObject({ autoCorrect: false, spellCheck: false });
  expect(field.props.maxLength).toBeUndefined();
  await send();
  expect(mockForgot.mock.calls).toEqual([["emma@example.org"]]);
});

it("offline, signed in or out: the line under the bar says what holds here, never that saved copies are shown (polish lane data, round 4)", async () => {
  await act(async () => useConnection.setState({ offline: true }));
  for (const user of [null, { id: "u1" }]) {
    await act(async () => useAccount.setState({ user: user as never }));
    await open();
    expect(screen.getByTestId("offline-line").props.accessibilityLabel).toBe(en("account.offline"));
    await screen.unmount();
  }
  await act(async () => {
    useConnection.setState({ offline: false });
    useAccount.setState({ user: null });
  });
});
