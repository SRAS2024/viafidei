/**
 * Log in: what is refused before anything is sent stands beside its field and takes the cursor;
 * what the server answers is said once, directly above the button; one press is one login. Held
 * logins (the security contract): 429 `network_held` with Retry-After says how long, that the
 * account is not locked, and what lets the member in now; Forgot password is drawn as the way
 * forward. `account_locked` keeps the website's words.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Keyboard, StyleSheet, TextInput } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { carryEmail, useCarriedEmail } from "@/account/typedEmail";
import { ApiError } from "@/api/errors";
import { translate, type MessageKey } from "@/i18n";
import { resetConnection, useConnection } from "@/offline/network";

import { pressOf } from "./support/app";

type Agreement = { version: string } | null;
const mockSignIn = jest.fn(
  async (_email: string, _password: string): Promise<{ agreement: Agreement }> => ({
    agreement: null,
  }),
);
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
};
/** False: another page stands over this one. */
let mockInFront = true;
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  // The page is the one in front, as long as it is drawn.
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual("react").useEffect(effect, [effect]),
  useNavigation: () => ({ isFocused: () => mockInFront, getParent: () => undefined }),
}));
jest.mock("@/account", () => ({
  signIn: (email: string, password: string) => mockSignIn(email, password),
}));

// eslint-disable-next-line import/first
import SignInScreen from "../app/account/sign-in";

const en = (key: string) => translate("en", key as MessageKey);
const BAD_ADDRESS = en("site:auth.forgot.invalidAddress");

async function open() {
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
  // The page has been named, and the member begins.
  await pass(1000);
  moved.mockClear();
}
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const fill = async () => {
  await type("sign-in-email", "emma@example.org");
  await type("sign-in-password", "not-it");
};
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
/** A press, and the moment in which what it brings is drawn and said. */
const press = async (id: string) => {
  await act(async () => fireEvent.press(screen.getByTestId(id)));
  await pass(20);
};
const named = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

async function signInWith(error: ApiError) {
  mockSignIn.mockRejectedValueOnce(error);
  await open();
  await fill();
  await press("sign-in-submit");
}

/** The page's parts, in the order the screen reader meets them. */
function order(): string[] {
  const ids: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n === "string") return;
    const { props, children } = n as { props: { testID?: string }; children?: unknown[] };
    if (/^sign-in-/.test(props.testID ?? "")) ids.push(props.testID!);
    children?.forEach(walk);
  };
  walk(screen.getByTestId("screen-sign-in"));
  return ids;
}

let said: jest.SpyInstance;
let moved: jest.SpyInstance;
const heard = () => said.mock.calls.map((c) => c[0] as string);
/** What the screen reader was put on, in order. */
const focused = () =>
  moved.mock.calls
    .filter((c) => c[1] === "focus")
    .map((c) => (c[0] as { props: { testID?: string } }).props.testID);

beforeEach(() => {
  jest.useFakeTimers();
  mockInFront = true;
  mockSignIn.mockReset().mockResolvedValue({ agreement: null });
  for (const f of Object.values(mockRouter)) f.mockReset();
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
});

describe("a held login says why, kindly", () => {
  it("the network is held: how long, the account is fine, reset or mobile data helps", async () => {
    await signInWith(
      new ApiError("rate_limited", 429, { reason: "network_held", retryAfter: 12 * 60 }),
    );
    const words =
      "Too many wrong passwords have come from this network, so logging in from it is paused for 12 minutes. Your account is not locked. To log in now, reset your password, or try again on another network, such as mobile data.";
    expect(screen.getByTestId("sign-in-error")).toHaveTextContent(words);
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(words, {
      queue: true,
    });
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

describe("what is refused before anything is sent", () => {
  it.each([
    ["nothing", ""],
    ["a full stop at the end", "emma@example.org."],
    ["two full stops together", "emma@example..org"],
    ["an accent the keyboard put in", "josé@example.org"],
    ["no domain", "emma"],
  ])(
    "an address the server would not take (%s): the field says so and has the cursor",
    async (_name, address) => {
      await open();
      await fill();
      await type("sign-in-email", address);
      await press("sign-in-submit");
      await pass(100);
      expect(mockSignIn).not.toHaveBeenCalled();
      expect(named("sign-in-email")).toBe(`Email, ${BAD_ADDRESS}`);
      expect(focused()).toEqual(["sign-in-email"]);
      // The field alone says it: nothing is announced besides, and no other line is drawn.
      expect(heard()).toEqual([]);
      expect(screen.queryByTestId("sign-in-error")).toBeNull();
      // What was typed stays, and typing again takes the error away.
      expect(screen.getByTestId("sign-in-password").props.value).toBe("not-it");
      await type("sign-in-email", "emma@example.org");
      expect(named("sign-in-email")).toBe("Email");
      await press("sign-in-submit");
      expect(mockSignIn).toHaveBeenCalledTimes(1);
    },
  );

  it("no password: the password field says so and has the cursor", async () => {
    await open();
    await type("sign-in-email", "emma@example.org");
    await press("sign-in-submit");
    await pass(100);
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(named("sign-in-password")).toBe(`Password, ${en("account.passwordMissing")}`);
    expect(focused()).toEqual(["sign-in-password"]);
    expect(heard()).toEqual([]);
  });

  it("a long password is sent whole; one longer than any account's is said, never cut", async () => {
    await open();
    await type("sign-in-email", "emma@example.org");
    expect(screen.getByTestId("sign-in-password").props.maxLength).toBeUndefined();
    const long = `Aa1!${"x".repeat(252)}`;
    await type("sign-in-password", long);
    await press("sign-in-submit");
    expect(mockSignIn).toHaveBeenLastCalledWith("emma@example.org", long);
  });

  it("257 characters: the field says how many there are and how many there may be", async () => {
    await open();
    await type("sign-in-email", "emma@example.org");
    await type("sign-in-password", `Aa1!${"x".repeat(253)}`);
    await press("sign-in-submit");
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(named("sign-in-password")).toBe(
      "Password, This is 257 characters long and the limit is 256. Shorten it, then try again.",
    );
  });
});

describe("what the server answers", () => {
  it("is said once and stands directly above the button, with the cursor left where it is", async () => {
    await signInWith(new ApiError("unauthorized", 401, { reason: "invalid_credentials" }));
    await pass(100);
    expect(heard()).toEqual(["Email or password is incorrect."]);
    expect(focused()).toEqual([]);
    const parts = order();
    expect(parts[parts.indexOf("sign-in-error") + 1]).toBe("sign-in-submit");
    // Tried again: the old answer goes as the new try begins.
    await press("sign-in-submit");
    expect(screen.queryByTestId("sign-in-error")).toBeNull();
  });

  it("its own refusal of the address (400) is the email field's, with the cursor", async () => {
    await signInWith(
      new ApiError("invalid_request", 400, {
        issues: [{ path: "email", message: "Invalid email address" }],
      }),
    );
    await pass(100);
    expect(named("sign-in-email")).toBe(`Email, ${BAD_ADDRESS}`);
    expect(focused()).toEqual(["sign-in-email"]);
    expect(heard()).toEqual([]);
    expect(screen.queryByTestId("sign-in-error")).toBeNull();
  });

  it("under another page it is written on this one and said, and the cursor stays there", async () => {
    let refuse: (e: ApiError) => void = () => undefined;
    mockSignIn.mockImplementationOnce(() => new Promise((_r, reject) => (refuse = reject)));
    await open();
    await fill();
    await press("sign-in-submit");
    mockInFront = false;
    await act(async () =>
      refuse(new ApiError("invalid_request", 400, { issues: [{ path: "email" }] })),
    );
    // Not while the page in front is being named.
    await pass(500);
    expect(heard()).toEqual([]);
    await pass(500);
    expect(heard()).toEqual([BAD_ADDRESS]);
    expect(focused()).toEqual([]);
    expect(named("sign-in-email")).toBe(`Email, ${BAD_ADDRESS}`);
  });

  it("once the page has gone it can only be said", async () => {
    let refuse: (e: ApiError) => void = () => undefined;
    mockSignIn.mockImplementationOnce(() => new Promise((_r, reject) => (refuse = reject)));
    await open();
    await fill();
    await press("sign-in-submit");
    await screen.unmount();
    await act(async () =>
      refuse(new ApiError("unauthorized", 401, { reason: "invalid_credentials" })),
    );
    // Not while the page in front is being named.
    await pass(500);
    expect(heard()).toEqual([]);
    await pass(500);
    expect(heard()).toEqual(["Email or password is incorrect."]);
    expect(focused()).toEqual([]);
  });

  it("offline is said, and the next press sends it again", async () => {
    // The phone is offline (src/offline/network.ts): round 4, only then the offline words.
    useConnection.setState({ offline: true });
    await signInWith(new ApiError("offline", 0));
    expect(heard()).toEqual([en("account.offline")]);
    await press("sign-in-submit");
    expect(mockSignIn).toHaveBeenCalledTimes(2);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/landing");
    resetConnection();
  });

  it("no answer while the phone is online: Via Fidei is not answering, never the offline words (round 4)", async () => {
    await signInWith(new ApiError("offline", 0));
    expect(heard()).toEqual([en("noAnswer.tryAgain")]);
    await press("sign-in-submit");
    expect(mockSignIn).toHaveBeenCalledTimes(2);
  });
});

describe("one press is one login", () => {
  it("pressed twice before the page is drawn busy, also when it is refused", async () => {
    let refuse: (e: ApiError) => void = () => undefined;
    mockSignIn.mockImplementationOnce(() => new Promise((_r, reject) => (refuse = reject)));
    await open();
    await fill();
    const run = pressOf(screen.getByTestId("sign-in-submit"));
    await act(async () => {
      run();
      run();
    });
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    await act(async () =>
      refuse(new ApiError("unauthorized", 401, { reason: "invalid_credentials" })),
    );
    await pass(20);
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(heard()).toEqual(["Email or password is incorrect."]);
  });

  it("and none once the member is in, while the page goes", async () => {
    await open();
    await fill();
    const run = pressOf(screen.getByTestId("sign-in-submit"));
    await press("sign-in-submit");
    await act(async () => run());
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
  });
});

describe("where it leads", () => {
  it("to the landing, whatever was opened over the page meanwhile", async () => {
    let answer: (r: { agreement: Agreement }) => void = () => undefined;
    mockSignIn.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    await open();
    await fill();
    await press("sign-in-submit");
    // Forgot password is opened while the answer is on its way.
    await press("sign-in-forgot");
    mockInFront = false;
    await act(async () => answer({ agreement: { version: "2026-12-12" } }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/landing");
    // The Agreement is asked once the tabs show: it never takes the place of the page on top.
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it("to the Agreement first, when the account must accept it", async () => {
    mockSignIn.mockResolvedValueOnce({ agreement: { version: "2026-12-12" } });
    await open();
    await fill();
    await press("sign-in-submit");
    expect(mockRouter.replace).toHaveBeenCalledWith("/account/agreement");
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});

describe("the keyboard", () => {
  it("Next on Email goes to Password with the keyboard up; Go on Password logs in", async () => {
    const focus = jest.spyOn(TextInput.prototype as { focus: () => void }, "focus");
    await open();
    await fill();
    const email = screen.getByTestId("sign-in-email");
    expect(email.props.returnKeyType).toBe("next");
    expect(email.props.submitBehavior).toBe("submit");
    focus.mockClear();
    await fireEvent(email, "submitEditing");
    expect(
      focus.mock.contexts.map((c) => (c as { props: { testID: string } }).props.testID),
    ).toEqual(["sign-in-password"]);
    const down = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    await fireEvent(screen.getByTestId("sign-in-password"), "submitEditing");
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    // What the server answers is drawn where the keyboard was.
    expect(down).toHaveBeenCalled();
  });

  it("takes the address and the password letter for letter, also a password that is shown", async () => {
    await open();
    await press("sign-in-show");
    for (const id of ["sign-in-email", "sign-in-password"]) {
      expect(screen.getByTestId(id).props).toMatchObject({
        autoCapitalize: "none",
        autoCorrect: false,
        spellCheck: false,
        smartInsertDelete: false,
      });
    }
    expect(screen.getByTestId("sign-in-password").props.secureTextEntry).toBe(false);
  });

  it("sends a shown password as it was typed, whatever the iPhone made of a quote or two hyphens", async () => {
    await open();
    await press("sign-in-show");
    const typed = { "sign-in-email": "o'brien@example.org", "sign-in-password": "it's--1" };
    const iPhone = { "sign-in-email": "o\u2019", "sign-in-password": "it\u2019" };
    for (const id of ["sign-in-email", "sign-in-password"] as const) {
      const text = typed[id];
      const quote = text.indexOf("'");
      await type(id, text.slice(0, quote));
      await type(id, iPhone[id]);
      expect(screen.getByTestId(id).props.value).toBe(text.slice(0, quote + 1));
      await type(id, text.slice(0, -1));
      await type(id, text);
    }
    await press("sign-in-submit");
    expect(mockSignIn.mock.calls).toEqual([["o'brien@example.org", "it's--1"]]);
  });
});

describe("the address is typed once", () => {
  it.each([
    ["Forgot password", "sign-in-forgot", "push", "/account/forgot-password"],
    ["Create account", "sign-in-to-register", "replace", "/account/sign-up"],
  ] as const)(
    "it goes along to %s, in memory, never in the route",
    async (_name, id, how, page) => {
      await open();
      await type("sign-in-email", " emma@example.org ");
      await press(id);
      expect(mockRouter[how].mock.calls).toEqual([[page]]);
      const { result } = await renderHook(() => useCarriedEmail());
      expect(result.current).toBe("emma@example.org");
    },
  );

  it("one that came along stands in the field; left unused it is forgotten", async () => {
    carryEmail("emma@example.org");
    await open();
    expect(screen.getByTestId("sign-in-email").props.value).toBe("emma@example.org");
    await screen.unmount();
    // The next page that opens starts empty: it was for the one above.
    await open();
    expect(screen.getByTestId("sign-in-email").props.value).toBe("");
    await screen.unmount();
    carryEmail("emma@example.org");
    jest.advanceTimersByTime(60_000);
    await open();
    expect(screen.getByTestId("sign-in-email").props.value).toBe("");
  });
});
