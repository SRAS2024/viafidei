/**
 * The Agreement read as two pages since 1.4 (design D8): Terms & Conditions and Privacy Policy
 * (src/screens/LegalText.tsx). How its Markdown is cut into blocks and Parts is in
 * account.test.tsx; how the pages open from Account management is in profile-pages.test.tsx.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { translate } from "@/i18n";
import { legalParts, LegalText, WholeAgreement, type AgreementTextPart } from "@/screens/LegalText";
import { useSettings } from "@/store/settings";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: () => undefined,
}));

const mockDoc: { doc: unknown; loading: boolean } = { doc: null, loading: false };
jest.mock("@/screens/AgreementBlock", () => ({ useAgreementDoc: () => mockDoc }));

const DOC = {
  locale: "en",
  title: "Via Fidei Agreement",
  screen: { title: "Via Fidei Agreement", englishShown: null },
  sections: [
    { id: "terms-of-use", number: 1, heading: "Part 1. Terms of Use" },
    { id: "privacy-policy", number: 2, heading: "Part 2. Privacy Policy" },
    { id: "giving", number: 3, heading: "Part 3. Giving", websiteOnly: true },
  ],
  body: [
    "# Via Fidei Agreement",
    "The opening.",
    "# Part 1. Terms of Use",
    "The terms.",
    "# Part 2. Privacy Policy",
    "What is kept.",
    "# Part 3. Giving",
    "A gift is a voluntary payment.",
  ].join("\n\n"),
};

const part = (heading: string, id?: string): AgreementTextPart => ({
  heading,
  part: id ? { id, number: 0, heading } : null,
  blocks: [],
});
const names = (parts: AgreementTextPart[]) => parts.map((p) => p.heading);

const show = async (page: React.ReactElement) => {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      {page}
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
};
const headers = () =>
  screen
    .getAllByRole("header")
    .map((h) => (h.props.accessibilityLabel as string | undefined) ?? textOf(h));
const textOf = (n: unknown): string =>
  typeof n === "string" ? n : ((n as { children?: unknown[] }).children ?? []).map(textOf).join("");

beforeEach(async () => {
  mockRouter.back.mockClear();
  mockDoc.doc = DOC;
  mockDoc.loading = false;
  await act(async () => useSettings.setState({ locale: null, appearance: "light" }));
});

describe("which Parts a page holds", () => {
  const parts = [
    part("Part 1. Terms of Use", "terms-of-use"),
    part("Part 2. Privacy Policy", "privacy-policy"),
    part("Part 3. Giving", "giving"),
  ];
  it("Privacy Policy is Part 2 by its id; Terms & Conditions is every other Part, in order", () => {
    expect(names(legalParts(parts, "privacy"))).toEqual(["Part 2. Privacy Policy"]);
    expect(names(legalParts(parts, "terms"))).toEqual(["Part 1. Terms of Use", "Part 3. Giving"]);
  });
  it("the id decides, not the place", () => {
    const moved = [parts[0]!, parts[2]!, parts[1]!];
    expect(names(legalParts(moved, "privacy"))).toEqual(["Part 2. Privacy Policy"]);
    expect(names(legalParts(moved, "terms"))).toEqual(["Part 1. Terms of Use", "Part 3. Giving"]);
  });
  it("without an outline, the second Part is the privacy policy", () => {
    const bare = [part("Part 1. Terms of Use"), part("Part 2. Privacy Policy"), part("Part 3")];
    expect(names(legalParts(bare, "privacy"))).toEqual(["Part 2. Privacy Policy"]);
    expect(names(legalParts(bare, "terms"))).toEqual(["Part 1. Terms of Use", "Part 3"]);
  });
  it("every Part is on one page, and on one only, a new one too", () => {
    const more = [...parts, part("Part 4. Something new", "new")];
    expect(
      [...names(legalParts(more, "terms")), ...names(legalParts(more, "privacy"))].sort(),
    ).toEqual(names(more).sort());
  });
});

describe("the pages", () => {
  it("Terms & Conditions: named, the opening, each Part a heading, Giving folded under its note, Back at both ends", async () => {
    await show(<LegalText part="terms" place="stack" />);
    expect(screen.getByTestId("screen-terms")).toBeTruthy();
    expect(headers().slice(0, 2)).toEqual(["Terms & Conditions", "Part 1. Terms of Use"]);
    expect(screen.getByText("The opening.")).toBeTruthy();
    expect(screen.queryByText("What is kept.")).toBeNull();
    const giving = screen.getByTestId("agreement-part-giving");
    expect(giving.props.accessibilityState).toEqual(expect.objectContaining({ expanded: false }));
    expect(screen.getByText("Applies only to gifts made on the website")).toBeTruthy();
    await fireEvent.press(giving);
    expect(screen.getByText("A gift is a voluntary payment.")).toBeTruthy();
    expect(screen.getByTestId("header-back")).toBeTruthy();
    const backs = screen.getAllByRole("button", { name: "Back" });
    expect(backs).toHaveLength(2);
    await fireEvent.press(backs[1]!);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("Privacy Policy: named, Part 2 and nothing of the rest; over the tabs it has Close", async () => {
    await show(<LegalText part="privacy" place="modal" />);
    expect(screen.getByTestId("screen-privacy")).toBeTruthy();
    expect(headers()).toEqual(["Privacy Policy", "Part 2. Privacy Policy"]);
    expect(screen.getByText("What is kept.")).toBeTruthy();
    expect(screen.queryByText("The opening.")).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.queryByTestId("header-back")).toBeNull();
  });

  it("the whole Agreement keeps its own title, the opening and all three Parts", async () => {
    await show(<WholeAgreement place="modal" />);
    expect(screen.getByTestId("screen-agreement-text")).toBeTruthy();
    expect(headers().slice(0, 3)).toEqual([
      "Via Fidei Agreement",
      "Part 1. Terms of Use",
      "Part 2. Privacy Policy",
    ]);
    expect(screen.getByTestId("agreement-part-giving")).toBeTruthy();
    expect(screen.getByText("The opening.")).toBeTruthy();
  });

  it("each page keeps its name while the text loads, and when none is saved it says so under it", async () => {
    const nothingSaved = translate("en", "offline.nothingSaved");
    mockDoc.doc = null;
    mockDoc.loading = true;
    await show(<LegalText part="terms" place="stack" />);
    expect(headers()).toEqual(["Terms & Conditions"]);
    expect(screen.queryByText(nothingSaved)).toBeNull();
    mockDoc.loading = false;
    await show(<LegalText part="privacy" place="stack" />);
    expect(headers()).toEqual(["Privacy Policy"]);
    expect(screen.getByText(nothingSaved)).toBeTruthy();
    expect(screen.getByTestId("header-back")).toBeTruthy();
  });
});
