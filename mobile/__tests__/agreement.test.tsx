import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { AgreementCheck, AgreementDoc } from "@/api/account";
import {
  onAgreementPrompt,
  promptAgreement,
  resetAgreementPrompt,
} from "@/account/agreementPrompt";

const BODY = [
  "# Via Fidei Agreement",
  "",
  "Version 2026-12-04. Effective date: December 4, 2026.",
  "",
  "# Part 1. Terms of Use",
  "",
  "## 1. About this Agreement",
  "",
  "This Agreement is between you and Averentium.",
  "",
  "# Part 2. Privacy Policy",
  "",
  "## 32. Cookies and browser storage",
  "",
  "| Name | How long |",
  "| ---- | -------- |",
  "| vf_session | Until you sign out, or 14 days |",
  "",
  "# Part 3. Giving",
  "",
  "## 46. What a gift is",
  "",
  "A gift is a voluntary payment.",
].join("\n");

const PARTS = [
  { id: "terms-of-use", number: 1, heading: "Part 1. Terms of Use", sections: [] },
  { id: "privacy-policy", number: 2, heading: "Part 2. Privacy Policy", sections: [] },
  { id: "giving", number: 3, heading: "Part 3. Giving", sections: [] },
];

const doc = (sections: AgreementDoc["sections"]): AgreementDoc =>
  ({
    version: "2026-12-04",
    effectiveDate: "2026-12-04",
    sha256: "a".repeat(64),
    locale: "en",
    title: "Via Fidei Agreement",
    url: "https://etviafidei.com/agreement",
    screen: {
      title: "Via Fidei Agreement",
      lead: "Please read and accept.",
      keyPointsHeading: "The points that matter most",
      keyPoints: [],
      read: "Read the Via Fidei Agreement",
      agreementCheckbox: "I agree.",
      faithCheckbox: "I consent.",
      englishGoverns: "The English text governs.",
      englishShown: null,
      missing: "Check the boxes to continue.",
      submit: "Agree and continue",
      accepted: "Agreement accepted.",
    },
    sections,
    body: BODY,
  }) as AgreementDoc;

const mockAnswer: { current: AgreementCheck } = { current: { doc: null, state: "unknown" } };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/api", () => ({
  getAccountApi: () => ({ agreementCheck: async () => mockAnswer.current }),
}));
jest.mock("@/account", () => ({ locale: () => "en" }));

// eslint-disable-next-line import/first
import AgreementTextScreen from "../app/account/agreement-text";

async function show(d: AgreementDoc) {
  mockAnswer.current = { doc: d, state: "live" };
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <AgreementTextScreen />
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
}

describe("the full Agreement in the apps", () => {
  it("Part 3 is there, folded closed under the heading note the server sends", async () => {
    await show(
      doc(
        PARTS.map((p) => ({
          ...p,
          websiteOnly: p.id === "giving",
          ...(p.id === "giving"
            ? { websiteOnlyNote: "Applies only to gifts made on the website" }
            : {}),
        })),
      ),
    );
    // Parts 1 and 2 read as headings with their sections.
    expect(screen.getByRole("header", { name: "Part 1. Terms of Use" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "1. About this Agreement" })).toBeTruthy();
    // A table row is one stop with its column names, never the drawn bars.
    expect(
      screen.getByLabelText("Name: vf_session. How long: Until you sign out, or 14 days"),
    ).toBeTruthy();
    // Part 3: a heading that says what it covers, collapsed; its text only when opened.
    const giving = screen.getByTestId("agreement-part-giving");
    expect(giving.props.accessibilityRole).toBe("header");
    expect(giving.props.accessibilityLabel).toBe(
      "Part 3. Giving. Applies only to gifts made on the website",
    );
    expect(giving.props.accessibilityState).toMatchObject({ expanded: false });
    // VoiceOver: "…, collapsed, heading. Opens here, on this page." (finding F1).
    expect(giving.props.accessibilityValue).toMatchObject({ text: "collapsed" });
    expect(giving.props.accessibilityHint).toBe("Opens here, on this page.");
    expect(screen.queryByText("A gift is a voluntary payment.")).toBeNull();
    await act(async () => fireEvent.press(giving));
    expect(screen.getByText("A gift is a voluntary payment.")).toBeTruthy();
    expect(screen.getByTestId("agreement-part-giving").props.accessibilityState).toMatchObject({
      expanded: true,
    });
    expect(
      screen.getByTestId("agreement-part-giving").props.accessibilityValue?.text,
    ).toBeUndefined();
    expect(screen.getByTestId("agreement-part-giving").props.accessibilityHint).toBe(
      "Closes it again.",
    );
  });

  it("a server that does not mark it yet still has Part 3 folded, with the app's own note", async () => {
    await show(doc(PARTS));
    const giving = screen.getByTestId("agreement-part-giving");
    expect(giving.props.accessibilityLabel).toBe(
      "Part 3. Giving. Applies only to gifts made on the website",
    );
    expect(screen.queryByText("A gift is a voluntary payment.")).toBeNull();
  });
});

describe("showing the Agreement when the account is held", () => {
  afterEach(() => {
    onAgreementPrompt(null);
    resetAgreementPrompt();
  });

  it("asks once for several holds at the same moment, and again later", () => {
    const shown: string[] = [];
    onAgreementPrompt((why) => shown.push(why));
    expect(promptAgreement("held-write", 1_000)).toBe(true);
    expect(promptAgreement("held-write", 1_500)).toBe(false);
    expect(promptAgreement("favorite", 9_000)).toBe(true);
    expect(shown).toEqual(["held-write", "favorite"]);
  });

  it("nothing happens before the app's root listens", () => {
    resetAgreementPrompt();
    expect(promptAgreement("launch", 50_000)).toBe(false);
  });
});

describe("the note that the Agreement is shown in English", () => {
  const words = {
    englishShown: "The Agreement is shown in English until a reviewed translation is ready.",
  };
  it("is said only to a reader who asked for another language", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { englishShownNote } = require("@/api/account") as typeof import("@/api/account");
    const d = (requestedLocale: string | undefined, locale = "en") =>
      ({ locale, requestedLocale, screen: words }) as never;
    expect(englishShownNote(d("en"))).toBeNull();
    expect(englishShownNote(d(undefined))).toBeNull();
    expect(englishShownNote(d("ko"))).toBe(words.englishShown);
    expect(
      englishShownNote({
        locale: "es",
        requestedLocale: "es",
        screen: { englishShown: null },
      } as never),
    ).toBeNull();
  });
});
