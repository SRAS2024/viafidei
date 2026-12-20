/**
 * Create account (1.4, design D7): one page, one agreement control, every way it can be refused,
 * and nothing typed ever lost. The form runs on the app's own account code (src/account) against
 * a small server that answers as docs/api-v1.md §7.2 and its register route do, in their order.
 *
 * The birth field is in birth-date-field.test.tsx, its wheel in month-year-wheel.test.tsx, the
 * agreement control in terms-check.test.tsx, the page it opens in legal-text.test.tsx.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AccessibilityInfo, Keyboard } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { carryEmail, useCarriedEmail } from "@/account/typedEmail";
import type { AgreementCheck, AgreementConsent, AgreementDoc, User } from "@/api/account";
import { ApiError } from "@/api/errors";
import type { BirthDate } from "@/components";
import { translate, type MessageKey } from "@/i18n";
import { resetConnection, useConnection } from "@/offline/network";
import { holdLink, takeCodePage, takeHeldLink } from "@/onboarding/heldLink";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import SignUpScreen, { ageFrom, LEGACY_AGE_REFUSED_KEY } from "../app/account/sign-up";

import { boxesIn, stands } from "./support/reader";

type Registration = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  language: string;
  registrationToken: string;
  agreement: AgreementConsent | null;
  birth: BirthDate & { parentConsent: boolean };
};

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
/** False: another page stands over the form. */
let mockInFront = true;
/** In: back to the landing (whatever was opened over the page), which opens its doors. */
const wentIn = (times = 1) => {
  expect(mockRouter.dismissTo.mock.calls).toEqual(Array(times).fill(["/landing"]));
};
jest.mock("expo-router", () => ({
  useNavigation: () => ({ isFocused: () => mockInFront, getParent: () => undefined }),
  useSegments: () => [],
  useRouter: () => mockRouter,
  // The page is the one in front, as long as it is drawn.
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual("react").useEffect(effect, [effect]),
}));

const DOC = {
  version: "2026-12-12",
  sha256: "a".repeat(64),
  locale: "en",
  title: "Via Fidei Agreement",
} as unknown as AgreementDoc;
const NEWER = { ...DOC, version: "2027-02-01", sha256: "b".repeat(64) } as AgreementDoc;

const offline = () => new ApiError("offline", 0);

/** The server, as the register route answers: the order of its checks is the route's own. */
const mockServer = {
  doc: DOC as AgreementDoc | null,
  /** The text loaded in this run: asked for again only when it is asked for fresh. */
  remembered: null as AgreementDoc | null,
  /** What the next calls meet, one each: an error, or an answer that never arrives. */
  agreementErrors: [] as ApiError[],
  tokenErrors: [] as ApiError[],
  registerErrors: [] as (ApiError | "lost")[],
  accounts: new Map<string, string>(),
  tokens: new Map<string, "good" | "spent">(),
  emailSent: true,
  registrations: [] as Registration[],
  logins: [] as string[],
  /** Held until a test lets it go: a slow connection. */
  gate: null as Promise<void> | null,
};
const mockUser = (email: string): User => ({
  id: `user-${email}`,
  email,
  emailVerified: false,
  firstName: "Emma",
  lastName: "Dawson",
  language: "en",
  createdAt: "2026-12-12T12:00:00.000Z",
});
const mockRefuse = (code: "invalid_request" | "forbidden" | "conflict", reason: string) =>
  new ApiError(code, { invalid_request: 400, forbidden: 403, conflict: 409 }[code], { reason });
const mockApi = {
  agreementCheck: jest.fn(async (_locale: string, fresh = false): Promise<AgreementCheck> => {
    if (mockServer.remembered && !fresh) return { doc: mockServer.remembered, state: "live" };
    const error = mockServer.agreementErrors.shift();
    if (error) return { doc: null, state: "unknown", error };
    if (!mockServer.doc) return { doc: null, state: "absent" };
    mockServer.remembered = mockServer.doc;
    return { doc: mockServer.doc, state: "live" };
  }),
  registrationToken: jest.fn(async () => {
    const error = mockServer.tokenErrors.shift();
    if (error) throw error;
    const token = `t${mockServer.tokens.size + 1}`;
    mockServer.tokens.set(token, "good");
    const now = Date.now();
    return {
      token,
      notBefore: new Date(now + 3000).toISOString(),
      expiresAt: new Date(now + 30 * 60_000).toISOString(),
    };
  }),
  register: jest.fn(async (input: Registration) => {
    mockServer.registrations.push(input);
    if (mockServer.gate) await mockServer.gate;
    const met = mockServer.registerErrors.shift();
    if (met && met !== "lost") throw met;
    const { birth, agreement } = input;
    const now = new Date();
    const age = now.getFullYear() - birth.year - (birth.month >= now.getMonth() + 1 ? 1 : 0);
    if (age < 13) throw mockRefuse("invalid_request", "age_too_young");
    if (age < 18 && !birth.parentConsent) {
      throw mockRefuse("invalid_request", "parent_consent_required");
    }
    if (agreement?.sha256 !== mockServer.doc?.sha256) {
      throw mockRefuse("conflict", "agreement_outdated");
    }
    const token = mockServer.tokens.get(input.registrationToken);
    if (!token) throw mockRefuse("forbidden", "registration_token_invalid");
    if (token === "spent") throw mockRefuse("forbidden", "registration_token_used");
    mockServer.tokens.set(input.registrationToken, "spent");
    if (mockServer.accounts.has(input.email)) throw mockRefuse("conflict", "email_taken");
    mockServer.accounts.set(input.email, input.password);
    if (met === "lost") throw offline();
    return { user: mockUser(input.email), verificationEmailSent: mockServer.emailSent };
  }),
  agreement: async () => mockServer.remembered ?? mockServer.doc,
  login: jest.fn(async (email: string, password: string) => {
    mockServer.logins.push(email);
    if (mockServer.accounts.get(email) !== password) {
      throw new ApiError("unauthorized", 401, { reason: "invalid_credentials" });
    }
    return {
      user: mockUser(email),
      agreement: {
        required: false,
        version: DOC.version,
        sha256: DOC.sha256,
        accepted: { version: DOC.version, at: "2026-12-12T12:00:00.000Z" },
      },
    };
  }),
};
jest.mock("@/api", () => ({
  getAccountApi: () => mockApi,
  getSession: () => ({ signedIn: async () => false }),
  setOnSignedOut: () => undefined,
}));
// What follows the member in (settings, favorites) has its own tests.
jest.mock("@/sync/account", () => ({
  adoptPhoneSettings: jest.fn(),
  resetSync: jest.fn(),
  sendWhatWaits: () => null,
  setAccountApi: jest.fn(),
  startAccountSync: jest.fn(),
  syncNow: jest.fn(),
}));

const en = (key: string, vars?: Record<string, string | number>) =>
  translate("en", key as MessageKey, vars);

/** Lets `ms` pass, with everything that waits on it, drawn as it goes (every 250 ms). */
async function pass(ms: number) {
  for (let left = ms; left >= 0; left -= 250) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 250))));
  }
}

const PASSWORD = "Aa1!aaaaaaaa";
const ANSWERS = {
  "sign-up-first": "Emma",
  "sign-up-last": " Dawson ",
  "sign-up-email": "emma@example.org",
  "sign-up-password": PASSWORD,
  "sign-up-password2": PASSWORD,
} as const;
type FieldId = keyof typeof ANSWERS;

const type = (id: FieldId, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const typed = (id: FieldId) => screen.getByTestId(id).props.value as string;
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
/** Opens the wheel, turns it, and presses Done: the cursor is on its way back to the field. */
const chooseBirth = async (month: number, year: number) => {
  await press("sign-up-birth");
  await act(async () =>
    fireEvent(screen.getByTestId("sign-up-birth-wheel"), "pick", { nativeEvent: { month, year } }),
  );
  await act(async () => fireEvent.press(screen.getByRole("button", { name: "Done" })));
};

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SignUpScreen />
    </SafeAreaProvider>,
  );
  // The page has been named, and the member begins.
  await pass(1000);
  moved.mockClear();
}
/** Everything right, and the box checked: only Create account is left to press. */
async function fill({ month = 5, year = 1990, agree = true } = {}) {
  for (const [id, text] of Object.entries(ANSWERS)) await type(id as FieldId, text);
  await chooseBirth(month, year);
  await pass(700);
  expect(focused()).toEqual(["sign-up-birth"]);
  moved.mockClear();
  if (agree) await press("check-agreement");
}
/** Create account, the 3 seconds the server's token asks for, and the cursor's move after. */
async function create() {
  await press("sign-up-submit");
  await pass(4000);
}
/** Everything that was typed is still on the page, the choices too. */
function nothingLost() {
  for (const [id, text] of Object.entries(ANSWERS)) expect(typed(id as FieldId)).toBe(text);
  expect(screen.getByTestId("sign-up-birth").props.accessibilityLabel).not.toContain("Not chosen");
}
const submit = () => screen.getByTestId("sign-up-submit");
const box = () => screen.getByTestId("check-agreement");
const isChecked = (id: string) => stands(screen.getByTestId(id)).checked;
const idOf = (node: unknown) => (node as { props: { testID?: string } } | null)?.props.testID;

let said: jest.SpyInstance;
let moved: jest.SpyInstance;
const heard = () => said.mock.calls.map((c) => c[0] as string);
/** What the screen reader was put on, in order. */
const focused = () =>
  moved.mock.calls.filter((c) => c[1] === "focus").map((c) => idOf(c[0]) ?? "heading");

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 12, 12, 0) });
  Object.assign(mockServer, {
    doc: DOC,
    remembered: null,
    agreementErrors: [],
    tokenErrors: [],
    registerErrors: [],
    accounts: new Map(),
    tokens: new Map(),
    emailSent: true,
    registrations: [],
    logins: [],
    gate: null,
  });
  for (const f of Object.values(mockApi)) if ("mockClear" in f) f.mockClear();
  for (const f of Object.values(mockRouter)) f.mockClear();
  mockInFront = true;
  takeHeldLink();
  takeCodePage();
  useAccount.setState({ user: null, agreementRequired: false, previous: null });
  said = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  moved = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => undefined);
  said.mockClear();
  moved.mockClear();
  await act(async () => useSettings.setState({ locale: null, appearance: "light" }));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  resetConnection();
});

describe("one page", () => {
  it("asks for the details, the month and year of birth and the one agreement, in that order", async () => {
    await open();
    const order: string[] = [];
    const walk = (n: unknown) => {
      if (!n || typeof n === "string") return;
      const { props, children } = n as { props: { testID?: string }; children?: unknown[] };
      if (/^(sign-up|check|terms-link)/.test(props.testID ?? "")) order.push(props.testID!);
      children?.forEach(walk);
    };
    walk(screen.getByTestId("screen-sign-up"));
    expect(order).toEqual([
      "sign-up-first",
      "sign-up-last",
      "sign-up-email",
      "sign-up-password",
      "sign-up-show",
      "sign-up-password2",
      "sign-up-birth",
      "check-agreement",
      "terms-link",
      "sign-up-submit",
      "sign-up-to-login",
    ]);
    expect(screen.getAllByRole("header").map((h) => h.props.accessibilityLabel ?? "")).toHaveLength(
      1,
    );
    expect(screen.getByRole("header", { name: "Create an account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Already have an account? Log in." })).toBeTruthy();
  });

  it("the agreement is one empty box with its sentence, and its words open the terms over the form", async () => {
    await open();
    await type("sign-up-first", "Emma");
    expect(boxesIn(screen)).toHaveLength(1);
    expect(screen.getByLabelText("I Agree with Terms & Conditions")).toBe(box());
    expect(isChecked("check-agreement")).toBe(false);
    await fireEvent.press(screen.getByRole("link", { name: "Terms & Conditions" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/account/terms");
    // The form is still under it, as it was.
    expect(typed("sign-up-first")).toBe("Emma");
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("nothing of the old second step or of the dimmed extra text is left", async () => {
    await open();
    await fill();
    for (const gone of [
      /Continue/,
      /Agree and continue/,
      /key points/i,
      /Read the/,
      /privacy policy/i,
      /English/,
      /Via Fidei Agreement/,
      /consent/i,
      /faith/i,
      /gift|donat/i,
    ]) {
      expect(screen.queryByText(gone)).toBeNull();
      expect(screen.queryByLabelText(gone)).toBeNull();
    }
    expect(screen.queryByTestId("agreement-block")).toBeNull();
    expect(screen.queryByTestId("check-faith")).toBeNull();
    expect(screen.queryByTestId("sign-up-privacy")).toBeNull();
  });

  it("Show password shows both passwords, and hides them again", async () => {
    await open();
    const hidden = () =>
      (["sign-up-password", "sign-up-password2"] as const).map(
        (id) => screen.getByTestId(id).props.secureTextEntry as boolean,
      );
    expect(hidden()).toEqual([true, true]);
    await fireEvent.press(screen.getByRole("button", { name: "Show password" }));
    expect(hidden()).toEqual([false, false]);
    await fireEvent.press(screen.getByRole("button", { name: "Hide password" }));
    expect(hidden()).toEqual([true, true]);
  });

  it("a name's words start with a capital letter, as in Profile settings; nothing else here does", async () => {
    await open();
    const ids: FieldId[] = [
      "sign-up-first",
      "sign-up-last",
      "sign-up-email",
      "sign-up-password",
      "sign-up-password2",
    ];
    expect(ids.map((id) => screen.getByTestId(id).props.autoCapitalize)).toEqual([
      "words",
      "words",
      "none",
      "none",
      "none",
    ]);
  });

  it("Next on the keyboard goes from field to field", async () => {
    await open();
    const ids = [
      "sign-up-first",
      "sign-up-last",
      "sign-up-email",
      "sign-up-password",
      "sign-up-password2",
    ];
    expect(ids.map((id) => screen.getByTestId(id).props.returnKeyType)).toEqual([
      "next",
      "next",
      "next",
      "next",
      "done",
    ]);
    // With the keyboard up all the way: it would close after each field.
    expect(ids.map((id) => screen.getByTestId(id).props.submitBehavior)).toEqual([
      "submit",
      "submit",
      "submit",
      "submit",
      undefined,
    ]);
  });
});

describe("the address is typed once", () => {
  it("typed at Log in, it stands here already; and Log in, opened from here, gets this one", async () => {
    carryEmail("emma@example.org");
    await open();
    expect(typed("sign-up-email")).toBe("emma@example.org");
    await type("sign-up-email", "emma.dawson@example.org");
    await press("sign-up-to-login");
    expect(mockRouter.replace.mock.calls).toEqual([["/account/sign-in"]]);
    const { result } = await renderHook(() => useCarriedEmail());
    expect(result.current).toBe("emma.dawson@example.org");
  });
});

describe("the account is made", () => {
  it("with what was typed, the month and year, and both consents; then back to the landing, the code page after", async () => {
    await open();
    await fill();
    await create();
    expect(mockServer.registrations).toEqual([
      {
        email: "emma@example.org",
        password: PASSWORD,
        firstName: "Emma",
        lastName: "Dawson",
        language: "en",
        registrationToken: "t1",
        agreement: {
          version: DOC.version,
          sha256: DOC.sha256,
          shownLocale: "en",
          consents: { agreement: true, faith: true },
        },
        birth: { month: 5, year: 1990, parentConsent: false },
      },
    ]);
    expect(useAccount.getState().user?.email).toBe("emma@example.org");
    wentIn();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    // The verification email's code opens over the tabs once they show.
    expect(takeCodePage()).toBe("/account/verify-email");
    expect(useAccount.getState().emailUnsentFor).toBeNull();
    expect(screen.queryByTestId("sign-up-error")).toBeNull();
  });

  it("an email that could not be sent is said on the code page (sent=0)", async () => {
    mockServer.emailSent = false;
    await open();
    await fill();
    await create();
    expect(takeCodePage()).toBe("/account/verify-email?sent=0");
    // The phone remembers it for the code page opened later (verify-email.test.tsx).
    const { user, emailUnsentFor } = useAccount.getState();
    expect(emailUnsentFor).toBe(user?.id);
  });

  it("a link the person came with keeps waiting: the code page has its own place", async () => {
    const prayer = "/(tabs)/(explore)/prayers/our-father";
    holdLink(prayer);
    await open();
    await fill();
    await create();
    expect(takeCodePage()).toBe("/account/verify-email");
    expect(takeHeldLink()).toBe(prayer);
  });

  it("the code page is the new member's: it goes with that login", async () => {
    await open();
    await fill();
    await create();
    await act(async () => useAccount.setState({ user: null }));
    expect(takeCodePage()).toBeNull();
  });

  it("the server's token is waited for, never sent too soon; the keyboard goes as it is sent", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    await open();
    await fill();
    dismiss.mockClear();
    await press("sign-up-submit");
    expect(dismiss).toHaveBeenCalled();
    // 2.9 s after the page opened and asked for it.
    await pass(1200);
    expect(mockServer.registrations).toHaveLength(0);
    expect(stands(submit())).toMatchObject({ busy: true, disabled: true });
    await pass(600);
    expect(mockServer.registrations).toHaveLength(1);
  });

  it("pressed twice, one account is asked for, and the agreement waits with it", async () => {
    let go: () => void = () => undefined;
    mockServer.gate = new Promise<void>((r) => (go = r));
    await open();
    await fill();
    // Both presses before the button is drawn busy.
    await act(async () => {
      const onPress = submit().props.onClick as (e: object) => void;
      onPress({});
      onPress({});
    });
    await pass(3500);
    expect(mockServer.registrations).toHaveLength(1);
    // What is being sent is not changed, and no page opens over one that is about to close.
    await press("check-agreement");
    await press("terms-link");
    expect(isChecked("check-agreement")).toBe(true);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await act(async () => go());
    await pass(0);
    wentIn();
    // Nor does a press on the page while it goes: the account is made.
    expect(stands(submit())).toMatchObject({ busy: true, disabled: true });
    await create();
    expect(mockServer.registrations).toHaveLength(1);
    wentIn();
  });
});

describe("an answer that is missing or wrong takes the cursor and says why with its own name", () => {
  it.each<[string, FieldId, string, string]>([
    ["first name", "sign-up-first", "  ", "account.error.placeholderName"],
    ["last name", "sign-up-last", "", "account.error.placeholderName"],
    ["email", "sign-up-email", "emma@example", "site:auth.forgot.invalidAddress"],
    ["password", "sign-up-password", "short", "site:auth.weakPassword"],
    ["repeated password", "sign-up-password2", "Aa1!aaaaaaab", "site:auth.mismatch"],
  ])("%s", async (_name, id, wrong, key) => {
    await open();
    await fill();
    await type(id, wrong);
    const name = (screen.getByTestId(id).props.accessibilityLabel as string).split(",")[0];
    moved.mockClear();
    await press("sign-up-submit");
    expect(screen.getByTestId(id).props.accessibilityLabel).toBe(`${name}, ${en(key)}`);
    await pass(500);
    expect(focused()).toEqual([id]);
    // Said by the field alone: not announced besides, and drawn under it.
    expect(heard()).toEqual([]);
    expect(screen.getByTestId(`${id}-error`, { includeHiddenElements: true })).toHaveTextContent(
      en(key),
    );
    expect(mockServer.registrations).toHaveLength(0);
    // Typing again takes the error away.
    await type(id, ANSWERS[id]);
    expect(screen.getByTestId(id).props.accessibilityLabel).toBe(name);
    await create();
    expect(mockServer.registrations).toHaveLength(1);
  });

  it.each([
    "emma@example.org.",
    "emma@example.org,",
    "emma@example..org",
    "emma.@example.org",
    "josé@example.org",
    "o\u2019brien@example.org",
  ])("an address the server would not take (%s) is never sent", async (address) => {
    await open();
    await fill();
    await type("sign-up-email", address);
    moved.mockClear();
    await create();
    expect(mockServer.registrations).toHaveLength(0);
    expect(screen.getByTestId("sign-up-email").props.accessibilityLabel).toBe(
      `Email, ${en("site:auth.forgot.invalidAddress")}`,
    );
    expect(focused()).toEqual(["sign-up-email"]);
    expect(heard()).toEqual([]);
    expect(screen.queryByTestId("sign-up-error")).toBeNull();
  });

  it.each<[FieldId, string, number]>([
    ["sign-up-first", "E".repeat(81), 80],
    ["sign-up-last", "D".repeat(81), 80],
    ["sign-up-password", `Aa1!${"a".repeat(253)}`, 256],
  ])(
    "%s longer than the server takes: never cut, and the field says by how much",
    async (id, text, max) => {
      await open();
      await fill();
      await type(id, text);
      expect(screen.getByTestId(id).props.maxLength).toBeUndefined();
      moved.mockClear();
      await press("sign-up-submit");
      await pass(100);
      expect(screen.getByTestId(id).props.accessibilityLabel).toContain(
        en("error.tooLong", { count: max + 1, max }),
      );
      expect(focused()).toEqual([id]);
      expect(typed(id)).toBe(text);
      // At the limit itself it goes through, whole.
      await type(id, text.slice(0, max));
      if (id === "sign-up-password") await type("sign-up-password2", text.slice(0, max));
      await create();
      expect(mockServer.registrations).toHaveLength(1);
      expect(Object.values(mockServer.registrations[0]!)).toContain(text.slice(0, max));
    },
  );

  it("the first one only, in the order of the page", async () => {
    await open();
    await press("sign-up-submit");
    await pass(500);
    expect(screen.getByTestId("sign-up-first").props.accessibilityLabel).toContain(
      en("account.error.placeholderName"),
    );
    expect(screen.getByTestId("sign-up-last").props.accessibilityLabel).toBe("Last name");
    expect(box().props.accessibilityValue?.text).toBe("checkbox, not checked");
  });

  it("month and year of birth not chosen", async () => {
    await open();
    for (const [id, text] of Object.entries(ANSWERS)) await type(id as FieldId, text);
    moved.mockClear();
    await press("sign-up-submit");
    await pass(500);
    expect(screen.getByTestId("sign-up-birth").props.accessibilityLabel).toBe(
      "Month and year of birth, Not chosen, Please choose the month and the year you were born.",
    );
    expect(focused()).toEqual(["sign-up-birth"]);
    expect(heard()).toEqual([]);
    await chooseBirth(5, 1990);
    expect(screen.getByTestId("sign-up-birth").props.accessibilityLabel).toBe(
      "Month and year of birth, May 1990",
    );
  });

  it("the agreement's box left empty", async () => {
    await open();
    await fill({ agree: false });
    moved.mockClear();
    await press("sign-up-submit");
    expect(box().props.accessibilityValue).toMatchObject({
      text: "checkbox, not checked, Check this box to continue.",
    });
    expect(
      screen.getByTestId("check-agreement-error", { includeHiddenElements: true }),
    ).toHaveTextContent("Check this box to continue.");
    await pass(500);
    expect(focused()).toEqual(["check-agreement"]);
    expect(heard()).toEqual([]);
    expect(mockServer.registrations).toHaveLength(0);
    nothingLost();
    await press("check-agreement");
    expect(
      screen.queryByTestId("check-agreement-error", { includeHiddenElements: true }),
    ).toBeNull();
    await create();
    expect(mockServer.registrations).toHaveLength(1);
  });
});

describe("the Terms & Conditions behind the box", () => {
  it("cannot be loaded: no account, said once, and the same press goes on once they can", async () => {
    mockServer.agreementErrors = [offline(), offline()];
    await open();
    await fill();
    await create();
    expect(mockServer.registrations).toHaveLength(0);
    // Round 4, round 2: the phone is online, so they could not be had from Via Fidei; never
    // "Check your connection" (that only while the phone is offline: the next test).
    const words = en("noAnswer.agreementUnreachable");
    expect(words).toBe(
      "The Terms & Conditions could not be loaded from Via Fidei right now, so no account was made yet. Please try again in a little while.",
    );
    expect(screen.getByTestId("sign-up-error")).toHaveTextContent(words);
    expect(heard()).toEqual([words]);
    nothingLost();
    expect(isChecked("check-agreement")).toBe(true);
    await create();
    expect(mockServer.registrations).toHaveLength(1);
    expect(screen.queryByTestId("sign-up-error")).toBeNull();
  });

  it("cannot be loaded while the phone is offline: only then the connection's words (round 4, round 2)", async () => {
    mockServer.agreementErrors = [offline(), offline()];
    await open();
    await fill();
    await act(async () => useConnection.setState({ offline: true }));
    await create();
    expect(mockServer.registrations).toHaveLength(0);
    const words = en("account.agreementUnreachable");
    expect(words).toBe(
      "The Terms & Conditions could not be loaded, so no account was made yet. Check your connection and try again.",
    );
    expect(screen.getByTestId("sign-up-error")).toHaveTextContent(words);
    expect(heard()).toEqual([words]);
    nothingLost();
    await act(async () => useConnection.setState({ offline: false }));
  });

  it("a server that has none (404) makes no account without them either", async () => {
    mockServer.doc = null;
    await open();
    await fill();
    await create();
    expect(mockServer.registrations).toHaveLength(0);
    expect(heard()).toEqual([en("noAnswer.agreementUnreachable")]);
  });

  it("changed while the page was open: the box is emptied and says so, and the new text is what is agreed to", async () => {
    await open();
    await fill();
    mockServer.doc = NEWER;
    moved.mockClear();
    await create();
    const words =
      "The Terms & Conditions were updated while this page was open. Please agree to them again.";
    expect(isChecked("check-agreement")).toBe(false);
    expect(box().props.accessibilityValue).toMatchObject({
      text: `checkbox, not checked, ${words}`,
    });
    expect(focused()).toEqual(["check-agreement"]);
    expect(heard()).toEqual([]);
    nothingLost();
    // Not agreed to again: nothing is sent.
    await press("sign-up-submit");
    await pass(3500);
    expect(mockServer.registrations).toHaveLength(1);
    await press("check-agreement");
    await create();
    expect(mockServer.registrations).toHaveLength(2);
    expect(mockServer.registrations[1]!.agreement).toMatchObject({
      version: NEWER.version,
      sha256: NEWER.sha256,
    });
    // The server had not spent the token: the same one went with the new answer.
    expect(mockServer.registrations[1]!.registrationToken).toBe("t1");
    wentIn();
  });

  it("changed before the page opened, in an app open since long before: the current one is what the box names", async () => {
    mockServer.remembered = DOC;
    mockServer.doc = NEWER;
    await open();
    await fill();
    await create();
    expect(mockServer.registrations.map((r) => r.agreement?.sha256)).toEqual([NEWER.sha256]);
    wentIn();
  });

  it("changed, and the new text cannot be loaded: nothing is agreed to for the member", async () => {
    await open();
    await fill();
    mockServer.doc = NEWER;
    mockServer.agreementErrors = [offline()];
    await create();
    expect(mockServer.registrations).toHaveLength(1);
    expect(screen.getByTestId("sign-up-error")).toHaveTextContent(
      en("noAnswer.agreementUnreachable"),
    );
    // Connected again: the new text comes first, and the box is the member's to check again.
    await create();
    expect(mockServer.registrations).toHaveLength(1);
    expect(isChecked("check-agreement")).toBe(false);
    expect(box().props.accessibilityValue).toMatchObject({
      text: `checkbox, not checked, ${en("account.agreementChanged")}`,
    });
    expect(screen.queryByTestId("sign-up-error")).toBeNull();
    nothingLost();
    await press("check-agreement");
    await create();
    expect(mockServer.registrations).toHaveLength(2);
    expect(mockServer.registrations[1]!.agreement?.sha256).toBe(NEWER.sha256);
  });
});

describe("what the server refuses", () => {
  it("an email already used: the email field says so, and the rest stays", async () => {
    mockServer.accounts.set("emma@example.org", "someone else's");
    await open();
    await fill();
    moved.mockClear();
    await create();
    expect(screen.getByTestId("sign-up-email").props.accessibilityLabel).toBe(
      `Email, ${en("site:auth.error.exists")}`,
    );
    await pass(100);
    expect(focused()).toEqual(["sign-up-email"]);
    expect(heard()).toEqual([]);
    nothingLost();
    expect(isChecked("check-agreement")).toBe(true);
    // Nobody's password is tried on an address that was simply taken.
    expect(mockServer.logins).toEqual([]);
    await type("sign-up-email", "emma.dawson@example.org");
    await create();
    expect(mockServer.registrations.map((r) => r.registrationToken)).toEqual(["t1", "t2"]);
    wentIn();
  });

  it.each<[string, string, FieldId, string]>([
    [
      "a name that is not one",
      "placeholder_name",
      "sign-up-first",
      "account.error.placeholderName",
    ],
    ["a weak password", "weak_password", "sign-up-password", "site:auth.weakPassword"],
  ])("%s goes back to its field", async (_name, reason, id, key) => {
    mockServer.registerErrors = [new ApiError("unprocessable", 422, { reason })];
    await open();
    await fill();
    moved.mockClear();
    await create();
    expect(screen.getByTestId(id).props.accessibilityLabel).toContain(`, ${en(key)}`);
    await pass(100);
    expect(focused()).toEqual([id]);
    nothingLost();
  });

  it.each<[string, string, FieldId, string]>([
    ["the address", "email", "sign-up-email", "site:auth.forgot.invalidAddress"],
    ["a name it cannot keep", "lastName", "sign-up-last", "account.error.placeholderName"],
  ])(
    "%s, refused as it reads the form (400), goes back to its field",
    async (_name, path, id, key) => {
      mockServer.registerErrors = [
        new ApiError("invalid_request", 400, { issues: [{ path, message: "Invalid" }] }),
      ];
      await open();
      await fill();
      moved.mockClear();
      await create();
      expect(screen.getByTestId(id).props.accessibilityLabel).toContain(`, ${en(key)}`);
      expect(focused()).toEqual([id]);
      expect(heard()).toEqual([]);
      expect(screen.queryByTestId("sign-up-error")).toBeNull();
      nothingLost();
      // It had not spent the token: the corrected answer goes at once, with the same one.
      await type(id, id === "sign-up-email" ? "emma.dawson@example.org" : "Dawson");
      await create();
      expect(mockServer.registrations.map((r) => r.registrationToken)).toEqual(["t1", "t1"]);
      wentIn();
    },
  );

  it.each<[string, ApiError, string]>([
    [
      "the day's last account",
      new ApiError("rate_limited", 429, { reason: "daily_limit" }),
      "site:auth.error.dailyLimit",
    ],
    ["too many requests", new ApiError("rate_limited", 429), "site:auth.error.rateLimited"],
    ["a server error", new ApiError("server_error", 500), "site:auth.error.generic"],
  ])("%s is said above the button, once, and nothing is lost", async (_name, error, key) => {
    mockServer.registerErrors = [error];
    await open();
    await fill();
    await create();
    expect(screen.getByTestId("sign-up-error")).toHaveTextContent(en(key));
    expect(heard()).toEqual([en(key)]);
    nothingLost();
    expect(isChecked("check-agreement")).toBe(true);
    expect(stands(submit())).toEqual({ disabled: false });
    await create();
    wentIn();
  });
});

describe("the sign-up's token", () => {
  it.each(["too_fast", "registration_token_invalid", "registration_token_used"])(
    "%s: another token goes with the same answers, once, without a word",
    async (reason) => {
      mockServer.registerErrors = [new ApiError("forbidden", 403, { reason })];
      await open();
      await fill();
      await create();
      await pass(4000);
      expect(mockServer.registrations.map((r) => r.registrationToken)).toEqual(["t1", "t2"]);
      wentIn();
      expect(heard()).toEqual([]);
    },
  );

  it("refused a second time, it is said, and the member can try again", async () => {
    const refusal = () => new ApiError("forbidden", 403, { reason: "registration_token_invalid" });
    mockServer.registerErrors = [refusal(), refusal()];
    await open();
    await fill();
    await create();
    await pass(4000);
    expect(mockServer.registrations).toHaveLength(2);
    expect(heard()).toEqual([en("site:auth.error.generic")]);
    nothingLost();
    await create();
    wentIn();
  });

  it("not given when the page opened (offline), it is asked for again when it is needed", async () => {
    mockServer.tokenErrors = [offline()];
    await open();
    await fill();
    await create();
    expect(mockServer.registrations).toHaveLength(1);
    expect(heard()).toEqual([]);
  });

  it("never given: why, in the right words, and nothing sent", async () => {
    mockServer.tokenErrors = [offline(), new ApiError("rate_limited", 429)];
    await open();
    await fill();
    await create();
    expect(mockServer.registrations).toHaveLength(0);
    expect(heard()).toEqual([en("site:auth.error.rateLimited")]);
    mockServer.tokenErrors = [offline()];
    await create();
    // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
    expect(heard()).toEqual([en("site:auth.error.rateLimited"), en("noAnswer.tryAgain")]);
    nothingLost();
    await create();
    wentIn();
  });
});

describe("the connection", () => {
  it("offline: said once, nothing lost, and the next press sends it all again with a new token", async () => {
    // The phone is offline (src/offline/network.ts): round 4, only then the offline words.
    await act(async () => useConnection.setState({ offline: true }));
    mockServer.registerErrors = [offline()];
    await open();
    await fill();
    await create();
    expect(screen.getByTestId("sign-up-error")).toHaveTextContent(en("account.offline"));
    expect(heard()).toEqual([en("account.offline")]);
    nothingLost();
    await act(async () => useConnection.setState({ offline: false }));
    await create();
    expect(mockServer.registrations.map((r) => r.registrationToken)).toEqual(["t1", "t2"]);
    wentIn();
  });

  it("lost after the account was made: the next press goes in, never a second account nor a dead end", async () => {
    mockServer.registerErrors = ["lost"];
    await open();
    await fill();
    await create();
    // Round 4: the phone is online: Via Fidei is not answering.
    expect(heard()).toEqual([en("noAnswer.tryAgain")]);
    expect(useAccount.getState().user).toBeNull();
    await create();
    expect(mockServer.accounts.size).toBe(1);
    expect(mockServer.logins).toEqual(["emma@example.org"]);
    expect(useAccount.getState().user?.email).toBe("emma@example.org");
    wentIn();
    expect(takeCodePage()).toBe("/account/verify-email");
    expect(heard()).toHaveLength(1);
  });

  it("lost, but the address is someone else's account: the email field says it is taken", async () => {
    mockServer.registerErrors = [offline()];
    mockServer.accounts.set("emma@example.org", "someone else's");
    await open();
    await fill();
    await create();
    await create();
    expect(screen.getByTestId("sign-up-email").props.accessibilityLabel).toBe(
      `Email, ${en("site:auth.error.exists")}`,
    );
    expect(useAccount.getState().user).toBeNull();
    wentIn(0);
    nothingLost();
  });
});

describe("an answer that comes while another page is open, or once the form has gone", () => {
  /** Create account is pressed, and its answer waits until it is let go. */
  async function pressed(): Promise<() => Promise<void>> {
    let go: () => void = () => undefined;
    mockServer.gate = new Promise((r) => (go = r));
    await open();
    await fill();
    await create();
    expect(mockServer.registrations).toHaveLength(1);
    moved.mockClear();
    return async () => {
      await act(async () => go());
      // Nothing is said while the page in front is being named.
      await pass(500);
      expect(heard()).toEqual([]);
      await pass(500);
    };
  }

  it("a field is refused: written beside it and said, and the cursor stays where the person is", async () => {
    mockServer.accounts.set("emma@example.org", "someone else's");
    const answer = await pressed();
    mockInFront = false;
    await answer();
    const text = en("site:auth.error.exists");
    expect(heard()).toEqual([text]);
    expect(focused()).toEqual([]);
    expect(screen.getByTestId("sign-up-email").props.accessibilityLabel).toBe(`Email, ${text}`);
  });

  it("under 13 by the server's count: said, and the cursor stays where the person is", async () => {
    mockServer.registerErrors = [mockRefuse("invalid_request", "age_too_young")];
    const answer = await pressed();
    mockInFront = false;
    await answer();
    const text = en("account.age.tooYoung", { min: 13 });
    expect(heard()).toEqual([text]);
    expect(focused()).toEqual([]);
    expect(screen.getByTestId("sign-up-under13").props.accessibilityLabel).toBe(text);
  });

  it("the form has gone: why there is no account is said all the same", async () => {
    mockServer.registerErrors = [new ApiError("server_error", 500)];
    const answer = await pressed();
    await screen.unmount();
    await answer();
    expect(heard()).toEqual([en("site:auth.error.generic")]);
  });

  it("in, with the Agreement still to accept: the tabs ask for it, not the page on top", async () => {
    // The first try had made the account; its answer was lost.
    mockServer.registerErrors = ["lost"];
    await open();
    await fill();
    await create();
    const agreement = { required: true, version: DOC.version, sha256: DOC.sha256, accepted: null };
    mockApi.login.mockImplementationOnce(async (email) => {
      mockInFront = false;
      return { user: mockUser(email), agreement } as never;
    });
    await create();
    expect(useAccount.getState()).toMatchObject({
      user: { email: "emma@example.org" },
      agreementRequired: true,
    });
    wentIn();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe("the age question (nothing about it is stored)", () => {
  const TOO_YOUNG = "Via Fidei accounts are for people 13 and older.";
  const PARENT =
    "Because you are under 18, a parent or guardian must agree too. Check the box below.";
  const MISSING = "Check the box to confirm that your parent or guardian agrees.";

  it("counts as the shared contract counts: a birthday in this month has not come yet", () => {
    const now = new Date(2026, 11, 12);
    expect(ageFrom(11, 2013, now)).toBe(13);
    expect(ageFrom(12, 2013, now)).toBe(12);
    expect(ageFrom(12, 2008, now)).toBe(17);
    expect(ageFrom(1, 1899, now)).toBeNull();
    expect(ageFrom(1, 2027, now)).toBeNull();
    expect(ageFrom(13, 1990, now)).toBeNull();
    expect(ageFrom(null, 1990, now)).toBeNull();
  });

  it("under 13: no account, one true sentence that the screen reader is put on, and nothing saved", async () => {
    const save = jest.spyOn(AsyncStorage, "setItem");
    const forget = jest.spyOn(AsyncStorage, "removeItem");
    await open();
    // What an earlier build kept goes when the page opens.
    expect(forget).toHaveBeenCalledWith(LEGACY_AGE_REFUSED_KEY);
    // The agreement is not asked of someone who cannot have an account.
    await fill({ month: 1, year: 2016, agree: false });
    save.mockClear();
    moved.mockClear();
    await create();
    expect(mockServer.registrations).toHaveLength(0);
    expect(screen.getByTestId("sign-up-under13").props.accessibilityLabel).toBe(TOO_YOUNG);
    expect(screen.getByText(TOO_YOUNG, { includeHiddenElements: true })).toBeTruthy();
    // The app cannot be used without an account, so it never says that it can.
    expect(screen.queryByText(/without an account/, { includeHiddenElements: true })).toBeNull();
    expect(focused()).toEqual(["sign-up-under13"]);
    expect(screen.queryByTestId("sign-up-first")).toBeNull();
    expect(screen.queryByTestId("check-agreement")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  /**
   * Polish lane data, round 5: offline, the line under the bar says what holds on this page,
   * which shows no saved copy, the form and what replaces it under 13 alike: "Connect to the
   * internet and try again", never "Showing saved copies". It is drawn, not said.
   */
  it("offline: the line under the bar says what holds there, on the form and under 13", async () => {
    const textIn = (n: unknown): string =>
      typeof n === "string"
        ? n
        : ((n as { children?: unknown[] }).children ?? []).map(textIn).join("");
    /** What the line says, to the screen reader and to the eye. */
    const lines = () =>
      screen
        .queryAllByTestId("offline-line", { includeHiddenElements: true })
        .flatMap((l) => [l.props.accessibilityLabel as string, textIn(l)]);
    const CONNECT = en("account.offline");
    await act(async () => useConnection.setState({ offline: true }));
    try {
      await open();
      expect(lines()).toEqual([CONNECT, CONNECT]);
      await fill({ month: 1, year: 2016, agree: false });
      await create();
      expect(screen.getByTestId("sign-up-under13").props.accessibilityLabel).toBe(TOO_YOUNG);
      expect(focused()).toEqual(["sign-up-under13"]);
      expect(lines()).toEqual([CONNECT, CONNECT]);
      expect(heard()).toEqual([]);
    } finally {
      await act(async () => useConnection.setState({ offline: false }));
    }
  });

  it("the server's under-13 answer ends the sign-up the same way", async () => {
    mockServer.registerErrors = [mockRefuse("invalid_request", "age_too_young")];
    await open();
    await fill();
    await create();
    expect(screen.getByTestId("sign-up-under13").props.accessibilityLabel).toBe(TOO_YOUNG);
  });

  it("a wheel moved to a month alone (this year) is not an answer yet, and not a refusal", async () => {
    await open();
    await fill({ month: 5, year: 2026 });
    await create();
    expect(screen.queryByTestId("sign-up-under13")).toBeNull();
    expect(screen.getByTestId("sign-up-birth").props.accessibilityLabel).toBe(
      "Month and year of birth, May 2026, Please choose the month and the year you were born.",
    );
    nothingLost();
    await chooseBirth(5, 1990);
    await create();
    expect(mockServer.registrations).toHaveLength(1);
  });

  it("13 to 17: the parent's note and box appear under the field, said once the cursor is back on it", async () => {
    await open();
    expect(screen.queryByTestId("check-guardian")).toBeNull();
    await fill({ month: 1, year: 2011 });
    expect(screen.getByTestId("guardian-note")).toHaveTextContent(PARENT);
    expect(heard()).toEqual([]);
    await pass(1200);
    expect(heard()).toEqual([PARENT]);
    expect(isChecked("check-guardian")).toBe(false);
    // Left empty, the box says why, and nothing is sent.
    moved.mockClear();
    await create();
    expect(screen.getByTestId("check-guardian").props.accessibilityValue).toMatchObject({
      text: `checkbox, not checked, ${MISSING}`,
    });
    expect(screen.getByTestId("check-guardian-error")).toHaveTextContent(MISSING);
    expect(focused()).toEqual(["check-guardian"]);
    expect(heard()).toEqual([PARENT]);
    expect(mockServer.registrations).toHaveLength(0);
    await press("check-guardian");
    expect(screen.queryByTestId("check-guardian-error")).toBeNull();
    await create();
    expect(mockServer.registrations[0]!.birth).toEqual({
      month: 1,
      year: 2011,
      parentConsent: true,
    });
  });

  it("an adult sees no such box and sends no consent; an answer changed to an adult's takes it away", async () => {
    await open();
    await fill({ month: 1, year: 2011 });
    await press("check-guardian");
    await chooseBirth(5, 1990);
    expect(screen.queryByTestId("check-guardian")).toBeNull();
    expect(screen.queryByTestId("guardian-note")).toBeNull();
    await pass(2000);
    // Nothing more to do: the note that was about to be said is not.
    expect(heard()).toEqual([]);
    // Back to a minor's: the parent's agreement is asked for anew.
    await chooseBirth(1, 2011);
    expect(isChecked("check-guardian")).toBe(false);
    await chooseBirth(5, 1990);
    await create();
    expect(mockServer.registrations[0]!.birth).toEqual({
      month: 5,
      year: 1990,
      parentConsent: false,
    });
  });

  it("from one age under 18 to another the parent's box stays as it was", async () => {
    await open();
    await fill({ month: 1, year: 2011 });
    await press("check-guardian");
    await chooseBirth(2, 2011);
    expect(isChecked("check-guardian")).toBe(true);
  });

  it("the server counts 13 to 17 where this phone did not (a month's edge): its box is asked for", async () => {
    mockServer.registerErrors = [mockRefuse("invalid_request", "parent_consent_required")];
    await open();
    await fill();
    moved.mockClear();
    await create();
    expect(screen.getByTestId("guardian-note")).toHaveTextContent(PARENT);
    expect(screen.getByTestId("check-guardian").props.accessibilityValue).toMatchObject({
      text: `checkbox, not checked, ${MISSING}`,
    });
    expect(focused()).toEqual(["check-guardian"]);
    nothingLost();
    await press("check-guardian");
    await create();
    expect(mockServer.registrations[1]!.birth.parentConsent).toBe(true);
    // Refused before it was spent: the same token.
    expect(mockServer.registrations[1]!.registrationToken).toBe("t1");
  });

  it("the server does not take the month and year (a month's edge): the field asks again", async () => {
    mockServer.registerErrors = [mockRefuse("invalid_request", "birth_date_required")];
    await open();
    await fill();
    moved.mockClear();
    await create();
    expect(screen.getByTestId("sign-up-birth").props.accessibilityLabel).toContain(
      "Please choose the month and the year you were born.",
    );
    expect(focused()).toEqual(["sign-up-birth"]);
  });
});
