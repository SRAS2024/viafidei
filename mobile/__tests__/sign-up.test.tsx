import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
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
const mockSignUp = jest.fn(async (_input: { agreement: unknown }) => undefined);

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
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
  signUp: (input: { agreement: unknown }) => mockSignUp(input),
  consentFor: (d: AgreementDoc) => ({ version: d.version, sha256: d.sha256 }),
  locale: () => "en",
}));

// eslint-disable-next-line import/first
import SignUpScreen from "../app/account/sign-up";

async function fillDetails() {
  const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
  await type("sign-up-first", "Emma");
  await type("sign-up-last", "Dawson");
  await type("sign-up-email", "emma@example.org");
  await type("sign-up-password", "Aa1!aaaaaaaa");
  await type("sign-up-password2", "Aa1!aaaaaaaa");
  await type("sign-up-month", "5");
  await type("sign-up-year", "1990");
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
