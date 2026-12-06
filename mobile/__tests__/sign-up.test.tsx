import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Keyboard } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { AgreementCheck, AgreementDoc } from "@/api/account";
import { ApiError } from "@/api/errors";

const DOC = {
  version: "2026-12-01",
  sha256: "a".repeat(64),
  locale: "en",
  screen: {
    title: "Via Fidei Agreement",
    lead: "Please read and accept.",
    keyPointsHeading: "Key points",
    keyPoints: [],
    read: "Read it",
    agreementCheckbox: "I agree to the Via Fidei Agreement.",
    faithCheckbox: "I consent.",
    englishGoverns: "English governs.",
    englishShown: null,
    missing: "Check the boxes to continue.",
    submit: "Agree and continue",
    accepted: "Accepted.",
  },
} as unknown as AgreementDoc;

const mockAnswers: AgreementCheck[] = [];
const mockAgreementCheck = jest.fn(
  async (): Promise<AgreementCheck> => mockAnswers.shift() ?? { doc: null, state: "unknown" },
);
const mockSignUp = jest.fn(
  async (_input: {
    agreement: unknown;
    birth: { month: number; year: number; parentConsent: boolean };
  }): Promise<{ verificationEmailSent: boolean | null }> => ({ verificationEmailSent: true }),
);
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };

jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));
jest.mock("@/api", () => ({
  getAccountApi: () => ({
    agreementCheck: mockAgreementCheck,
    registrationToken: async () => ({ token: "t", notBefore: "2000-01-01T00:00:00Z" }),
  }),
  accountErrorKey: () => "site:auth.error.generic",
}));
jest.mock("@/account", () => ({
  signUp: (input: {
    agreement: unknown;
    birth: { month: number; year: number; parentConsent: boolean };
  }) => mockSignUp(input),
  consentFor: (d: AgreementDoc) => ({ version: d.version, sha256: d.sha256 }),
  locale: () => "en",
}));

// eslint-disable-next-line import/first
import { takeHeldLink } from "@/onboarding/heldLink";
// eslint-disable-next-line import/first
import SignUpScreen, { verifyAfterEntry } from "../app/account/sign-up";

/** Chooses the month and year of birth the way a person does: open the list, pick one. */
async function chooseBirth(month: number, year: number) {
  await act(async () => fireEvent.press(screen.getByTestId("sign-up-month")));
  await act(async () =>
    fireEvent.press(within(screen.getByTestId("month-sheet")).getByTestId(`month-${month}`)),
  );
  await act(async () => fireEvent.press(screen.getByTestId("sign-up-year")));
  await act(async () =>
    fireEvent.press(within(screen.getByTestId("year-sheet")).getByTestId(`year-${year}`)),
  );
}

async function fillDetails(month = 5, year = 1990) {
  const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
  await type("sign-up-first", "Emma");
  await type("sign-up-last", "Dawson");
  await type("sign-up-email", "emma@example.org");
  await type("sign-up-password", "Aa1!aaaaaaaa");
  await type("sign-up-password2", "Aa1!aaaaaaaa");
  await chooseBirth(month, year);
}

async function renderSignUp() {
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
  await act(async () => undefined);
}

describe("sign-up when the Agreement check fails", () => {
  beforeEach(() => {
    mockAnswers.length = 0;
    mockAgreementCheck.mockClear();
    mockSignUp.mockClear();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
  });

  it("never registers while it is unknown, says so, and recovers on the next try", async () => {
    mockAnswers.push({ doc: null, state: "unknown" }, { doc: null, state: "unknown" });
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
    await act(async () => undefined);
    await fillDetails();
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByTestId("sign-up-error")).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      expect.stringContaining("could not be loaded"),
      expect.anything(),
    );
    // Back online: the Agreement is asked again and shown before anything is sent.
    mockAnswers.push({ doc: DOC, state: "live" });
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByTestId("agreement-block")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("check-agreement"));
    await fireEvent.press(screen.getByText("I consent."));
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockSignUp.mock.calls[0]![0].agreement).toEqual({
      version: DOC.version,
      sha256: DOC.sha256,
    });
  });

  it("once the account is made: back to the landing (the doors, the welcome), the code page after", async () => {
    mockAnswers.push({ doc: null, state: "absent" });
    mockRouter.replace.mockClear();
    mockRouter.back.mockClear();
    await renderSignUp();
    await fillDetails();
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    // The verification email's code opens over the tabs once they show.
    expect(takeHeldLink()).toBe("/account/verify-email?created=1");
    expect(screen.queryByTestId("sign-up-error")).toBeNull();
  });

  it("an email that could not be sent is said on the code page (sent=0)", async () => {
    mockAnswers.push({ doc: null, state: "absent" });
    mockSignUp.mockImplementationOnce(async () => ({ verificationEmailSent: false }));
    await renderSignUp();
    await fillDetails();
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(takeHeldLink()).toBe("/account/verify-email?created=1&sent=0");
    expect(verifyAfterEntry(null)).toBe("/account/verify-email?created=1");
  });

  it("a server that has no Agreement yet (404) gets the account without one", async () => {
    mockAnswers.push({ doc: null, state: "absent" });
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
    await act(async () => undefined);
    await fillDetails();
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockSignUp.mock.calls[0]![0].agreement).toBeNull();
  });

  it("refused for want of the Agreement (it went live meanwhile): shows it, sends nothing more", async () => {
    mockAnswers.push({ doc: null, state: "absent" }, { doc: DOC, state: "live" });
    mockSignUp.mockImplementationOnce(async () => {
      throw new ApiError("invalid_request", 400);
    });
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
    await act(async () => undefined);
    await fillDetails();
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("agreement-block")).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      "Please read the Via Fidei Agreement and accept it to create your account.",
      expect.anything(),
    );
  });
});

describe("the age question (month and year of birth, nothing stored)", () => {
  const thisYear = new Date().getFullYear();
  afterEach(async () => {
    // Let the screen reader's focus moves (timers) run before the next test.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 700));
    });
  });
  beforeEach(() => {
    mockAnswers.length = 0;
    mockAgreementCheck.mockClear();
    mockSignUp.mockClear();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
  });

  it("months and years are lists a screen reader walks: named choices, decades as headings", async () => {
    mockAnswers.push({ doc: DOC, state: "live" });
    await renderSignUp();
    expect(screen.getByTestId("sign-up-month").props.accessibilityLabel).toBe(
      "Month of birth, Not chosen",
    );
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-month")));
    const months = within(screen.getByTestId("month-sheet"));
    expect(months.getByLabelText("Month of birth").props.accessibilityRole).toBe("radiogroup");
    expect(months.getAllByRole("radio")).toHaveLength(12);
    await act(async () => fireEvent.press(months.getByRole("radio", { name: "May" })));
    expect(screen.getByTestId("sign-up-month").props.accessibilityLabel).toBe(
      "Month of birth, May",
    );
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-year")));
    const years = within(screen.getByTestId("year-sheet"));
    const decade = `${thisYear - (thisYear % 10)} to ${thisYear}`;
    expect(years.getByRole("header", { name: decade })).toBeTruthy();
    expect(years.getByRole("header", { name: "1900 to 1909" })).toBeTruthy();
    await act(async () => fireEvent.press(years.getByRole("radio", { name: "1990" })));
    expect(screen.getByTestId("sign-up-year").props.accessibilityLabel).toBe("Year of birth, 1990");
  });

  it("under 13 gets no account, is told so once, and nothing about the age is saved", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-async-storage/async-storage");
    const storage = (mod.default ?? mod) as { setItem: jest.Mock };
    storage.setItem.mockClear();
    mockAnswers.push({ doc: DOC, state: "live" });
    await renderSignUp();
    await fillDetails(1, thisYear - 10);
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByTestId("sign-up-under13")).toBeTruthy();
    expect(screen.queryByTestId("agreement-block")).toBeNull();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      expect.stringContaining("13 and older"),
      expect.anything(),
    );
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("13 to 17 tick that a parent or guardian agrees, and the consent is sent", async () => {
    mockAnswers.push({ doc: DOC, state: "live" });
    await renderSignUp();
    await fillDetails(1, thisYear - 15);
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(screen.getByTestId("agreement-block")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("check-faith"));
    // Without the guardian's box the button names the missing box and sends nothing.
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(mockSignUp).not.toHaveBeenCalled();
    // And shows why, right under that box (the two ticked boxes show nothing).
    expect(screen.getByTestId("check-guardian-error")).toHaveTextContent(
      "Check the box to confirm that your parent or guardian agrees.",
    );
    expect(screen.queryByTestId("check-agreement-error")).toBeNull();
    expect(screen.queryByTestId("check-faith-error")).toBeNull();
    await fireEvent.press(screen.getByTestId("check-guardian"));
    expect(screen.queryByTestId("check-guardian-error")).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockSignUp.mock.calls[0]![0].birth).toEqual({
      month: 1,
      year: thisYear - 15,
      parentConsent: true,
    });
  });

  it("an adult sees no guardian box and sends no consent", async () => {
    mockAnswers.push({ doc: DOC, state: "live" });
    await renderSignUp();
    await fillDetails(5, 1990);
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(screen.queryByTestId("check-guardian")).toBeNull();
    await fireEvent.press(screen.getByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("check-faith"));
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(mockSignUp.mock.calls[0]![0].birth).toEqual({
      month: 5,
      year: 1990,
      parentConsent: false,
    });
  });

  it("no month or year chosen: said, and nothing is sent", async () => {
    mockAnswers.push({ doc: DOC, state: "live" });
    await renderSignUp();
    const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
    await type("sign-up-first", "Emma");
    await type("sign-up-last", "Dawson");
    await type("sign-up-email", "emma@example.org");
    await type("sign-up-password", "Aa1!aaaaaaaa");
    await type("sign-up-password2", "Aa1!aaaaaaaa");
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(screen.getByTestId("sign-up-error")).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      "Please choose the month and the year you were born.",
      expect.anything(),
    );
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("the server's age answers are shown and spoken: a parent's agreement it asks for", async () => {
    mockAnswers.push({ doc: DOC, state: "live" });
    mockSignUp.mockImplementationOnce(async () => {
      throw new ApiError("invalid_request", 400, { reason: "parent_consent_required" });
    });
    await renderSignUp();
    await fillDetails(5, 1990);
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    await fireEvent.press(screen.getByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("check-faith"));
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(screen.getByTestId("sign-up-error")).toHaveTextContent(
      "Check the box to confirm that your parent or guardian agrees.",
    );
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith(
      "Check the box to confirm that your parent or guardian agrees.",
      expect.anything(),
    );
    // The website's words above the box: why it is asked.
    expect(screen.getByTestId("guardian-note")).toHaveTextContent(/under 18/);
    // The box is offered now; ticked, the account is asked for again with the consent.
    await fireEvent.press(screen.getByTestId("check-guardian"));
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(mockSignUp).toHaveBeenCalledTimes(2);
    expect(mockSignUp.mock.calls[1]![0].birth.parentConsent).toBe(true);
  });

  it("the server's under-13 answer ends the sign-up the same way", async () => {
    mockAnswers.push({ doc: DOC, state: "live" });
    mockSignUp.mockImplementationOnce(async () => {
      throw new ApiError("invalid_request", 400, { reason: "age_too_young" });
    });
    await renderSignUp();
    await fillDetails(5, 1990);
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    await fireEvent.press(screen.getByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("check-faith"));
    await act(async () => fireEvent.press(screen.getByTestId("agreement-submit")));
    expect(screen.getByTestId("sign-up-under13")).toBeTruthy();
  });
});

describe("the form's own guardian box and the keyboard", () => {
  const thisYear = new Date().getFullYear();
  afterEach(async () => {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 700));
    });
  });
  beforeEach(() => {
    mockAnswers.length = 0;
    mockSignUp.mockClear();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
  });

  it("with no Agreement step, an unticked guardian box shows why under itself", async () => {
    mockAnswers.push({ doc: null, state: "absent" });
    await renderSignUp();
    await fillDetails(1, thisYear - 15);
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-submit")));
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByTestId("check-guardian-error")).toHaveTextContent(
      "Check the box to confirm that your parent or guardian agrees.",
    );
    expect(screen.getByTestId("check-guardian").props.accessibilityValue).toMatchObject({
      text: "Check the box to confirm that your parent or guardian agrees.",
    });
    await fireEvent.press(screen.getByTestId("check-guardian"));
    expect(screen.queryByTestId("check-guardian-error")).toBeNull();
  });

  it("the keyboard is put away before a list opens, so it never comes back over Year", async () => {
    let sheetShownAtFirstDismiss: boolean | null = null;
    const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {
      sheetShownAtFirstDismiss ??= screen.queryByTestId("month-sheet") !== null;
    });
    mockAnswers.push({ doc: DOC, state: "live" });
    await renderSignUp();
    // The member was typing the password again, then chose Month.
    await act(async () => fireEvent(screen.getByTestId("sign-up-password2"), "focus"));
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-month")));
    expect(dismiss).toHaveBeenCalled();
    expect(sheetShownAtFirstDismiss).toBe(false);
    await act(async () =>
      fireEvent.press(within(screen.getByTestId("month-sheet")).getByTestId("month-5")),
    );
    dismiss.mockClear();
    await act(async () => fireEvent.press(screen.getByTestId("sign-up-year")));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it("the age words are the website's, numbers filled in", async () => {
    mockAnswers.push({ doc: null, state: "absent" });
    await renderSignUp();
    expect(screen.getByText("Month and year of birth")).toBeTruthy();
    expect(screen.getByTestId("birth-date-hint")).toHaveTextContent(
      "Used only to confirm your age. It is not saved.",
    );
    await fillDetails(1, thisYear - 15);
    expect(screen.getByTestId("guardian-note")).toHaveTextContent(
      "Because you are under 18, a parent or guardian must agree too. Check the box below.",
    );
  });
});

describe("the privacy policy before any account exists (F33, App Review 5.1.1)", () => {
  it("the website's privacy line is on Create account: one link, opened in the browser", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Linking } = require("react-native") as typeof import("react-native");
    const open = jest.spyOn(Linking, "openURL").mockImplementation(async () => undefined);
    await renderSignUp();
    const link = screen.getByRole("link", {
      name: "By selecting create account, you agree to our privacy policy.",
    });
    expect(link.props.accessibilityHint).toBe("Opens in your browser.");
    await act(async () => fireEvent.press(link));
    expect(open).toHaveBeenCalledWith("https://etviafidei.com/privacy");
    open.mockRestore();
  });
});
