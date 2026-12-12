/**
 * The Terms & Conditions and the Privacy Policy as the member meets them in the whole app (1.4,
 * design D7 and D8): from Create account before an account exists, from the support form, from
 * the page that asks a member to agree again, and from the notice of a later version. Each opens
 * the app's own page over the one that named it; what was typed stays, and the cursor comes back
 * to the link. Nothing opens the website. The pages themselves: legal-text.test.tsx.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { AccessibilityInfo, Alert, Linking, type AlertButton } from "react-native";

import { TERMS_NOTICE_DELAY_MS } from "@/account/TermsNotice";
import type { AgreementDoc } from "@/api/account";
import { signedInForTests, useGate } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { useTerms } from "@/store/terms";

import { stands } from "./support/reader";

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
};
const mockDoc = {
  version: "2026-12-12",
  effectiveDate: "2026-12-12",
  sha256: "a".repeat(64),
  locale: "en",
  title: "Via Fidei Agreement",
  material: true,
  changeSummary: "The Terms are shorter.",
  url: "https://etviafidei.com/agreement",
  screen: { title: "Via Fidei Agreement", englishShown: null },
  sections: [
    { id: "terms-of-use", number: 1, heading: "Part 1. Terms of Use" },
    { id: "privacy-policy", number: 2, heading: "Part 2. Privacy Policy" },
    { id: "giving", number: 3, heading: "Part 3. Giving", websiteOnly: true },
  ],
  body: [
    "# Via Fidei Agreement",
    "",
    "# Part 1. Terms of Use",
    "",
    "The terms.",
    "",
    "# Part 2. Privacy Policy",
    "",
    "What is kept.",
    "",
    "# Part 3. Giving",
    "",
    "A gift is a voluntary payment.",
  ].join("\n"),
} as unknown as AgreementDoc;

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const offline = async () => {
    throw new ApiError("offline", 0);
  };
  return {
    apiBase: async () => "https://etviafidei.com/api/v1",
    getApiClient: () => ({ cached: async () => null, get: offline, store: async () => undefined }),
    getAccountApi: () => ({
      agreementCheck: async () => ({ doc: mockDoc, state: "live" }),
      savedAgreement: async () => null,
      registrationToken: async () => null,
      me: async () => null,
      logout: async () => undefined,
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");

/** Where the screen reader is put, by test id, in order. */
let focused: string[] = [];
let browser: jest.SpyInstance;
const settle = (ms = 520) => act(async () => jest.advanceTimersByTime(ms));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const at = async (r: { getPathname: () => string }, where: string) =>
  waitFor(() => expect(r.getPathname()).toBe(where));

/** The page is there, named, and the screen reader starts at its name. */
async function opened(r: { getPathname: () => string }, where: string, testID: string) {
  await at(r, where);
  const page = await screen.findByTestId(testID);
  await settle();
  expect(focused.at(-1)).toBe("screen-title");
  return within(page);
}

jest.setTimeout(30_000);

beforeEach(async () => {
  focused = [];
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  // The preset's own mock: with a screen reader the landing is whole from its first frame.
  (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) focused.push(id);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  browser = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  browser.mockClear();
  await act(async () => {
    useSettings.setState({ locale: "en", appearance: "light", onboardingDone: true });
    useTerms.setState({ standing: null, told: [] });
  });
});
afterEach(() => {
  expect(browser).not.toHaveBeenCalled();
  jest.restoreAllMocks();
  (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockResolvedValue(false);
});

describe("before an account exists", () => {
  it("Create account: the terms, and the Privacy Policy from them, open over the form; what was typed stays", async () => {
    await act(async () => {
      useAccount.setState({ user: null, agreementRequired: false });
      useGate.setState({ resolved: true, entered: false, tabsMounted: false });
    });
    const r = await renderRouter(APP, { initialUrl: "/" });
    await at(r, "/landing");
    await fireEvent.press(await screen.findByRole("button", { name: "Create account" }));
    await at(r, "/account/sign-up");
    await screen.findByTestId("terms-link");
    await type("sign-up-first", "Emma");
    await type("sign-up-email", "emma.dawson@example.com");
    await type("sign-up-password", "Aa1!aaaaaaaa");
    await fireEvent.press(screen.getByTestId("check-agreement"));

    await fireEvent.press(screen.getByTestId("terms-link"));
    const terms = await opened(r, "/account/terms", "screen-terms");
    expect(terms.getByRole("header", { name: "Terms & Conditions" })).toBeTruthy();
    expect(await terms.findByText("The terms.")).toBeTruthy();

    await fireEvent.press(terms.getByRole("link", { name: "Privacy Policy" }));
    const privacy = await opened(r, "/account/privacy", "screen-privacy");
    expect(privacy.getByRole("header", { name: "Privacy Policy" })).toBeTruthy();
    expect(await privacy.findByText("What is kept.")).toBeTruthy();

    await fireEvent.press(privacy.getByTestId("header-back"));
    await at(r, "/account/terms");
    await settle();
    expect(focused.at(-1)).toBe("terms-privacy");
    await fireEvent.press(terms.getByTestId("header-back"));
    await at(r, "/account/sign-up");
    await settle();
    expect(focused.at(-1)).toBe("terms-link");
    expect(screen.getByTestId("sign-up-first").props.value).toBe("Emma");
    expect(screen.getByTestId("sign-up-email").props.value).toBe("emma.dawson@example.com");
    expect(screen.getByTestId("sign-up-password").props.value).toBe("Aa1!aaaaaaaa");
    expect(stands(screen.getByTestId("check-agreement")).checked).toBe(true);
    expect(useAccount.getState().user).toBeNull();
  });
});

describe("inside the app", () => {
  it("the support form's privacy line opens the Privacy Policy over it; the message stays", async () => {
    signedInForTests(EMMA);
    const r = await renderRouter(APP, { initialUrl: "/support" });
    await screen.findByTestId("support-message");
    await type("support-message", "The organ is too loud.");
    const line = screen.getByTestId("support-privacy");
    expect(line.props.accessibilityRole).toBe("link");
    expect(line.props.accessibilityHint).toBeUndefined();
    await fireEvent.press(line);
    const privacy = await opened(r, "/account/privacy", "screen-privacy");
    expect(await privacy.findByText("What is kept.")).toBeTruthy();
    await fireEvent.press(privacy.getByRole("button", { name: "Close" }));
    await at(r, "/support");
    await settle();
    expect(focused.at(-1)).toBe("support-privacy");
    expect(screen.getByTestId("support-message").props.value).toBe("The organ is too loud.");
  });

  it("a member who must agree again reads the terms over the page that asks, and comes back to it as it was", async () => {
    signedInForTests(EMMA);
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    await screen.findByTestId("profile-name");
    // The server asks for it while the app is open: the page comes by itself, once. The earlier
    // agreement counts no more, so the server names none (docs/api-v1.md §7.5).
    await act(async () => {
      useTerms.getState().learn(EMMA.id, {
        required: true,
        version: mockDoc.version,
        accepted: null,
      });
      useAccount.setState({ agreementRequired: true });
    });
    await settle(TERMS_NOTICE_DELAY_MS);
    const asks = await opened(r, "/account/agreement", "screen-agreement");
    expect(asks.getByRole("header", { name: "The Terms & Conditions were updated" })).toBeTruthy();
    expect(asks.getByText("The Terms are shorter.")).toBeTruthy();
    await fireEvent.press(asks.getByTestId("check-agreement"));
    await fireEvent.press(asks.getByTestId("terms-link"));
    const terms = await opened(r, "/account/terms", "screen-terms");
    await fireEvent.press(terms.getByRole("button", { name: "Close" }));
    await at(r, "/account/agreement");
    await settle();
    expect(focused.at(-1)).toBe("terms-link");
    expect(stands(asks.getByTestId("check-agreement")).checked).toBe(true);
    // Not now: logged out, and the landing alone.
    await fireEvent.press(asks.getByTestId("agreement-not-now"));
    await at(r, "/landing");
    expect(useAccount.getState().user).toBeNull();
    expect(screen.queryByTestId("screen-agreement")).toBeNull();
    expect(
      await screen.findByText(
        "You're logged out. Agree to the Terms & Conditions when you log in to use your account.",
      ),
    ).toBeTruthy();
  });

  it("a later version that needs no new agreement is told over the tabs, once, and Read opens it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    alert.mockClear();
    signedInForTests(EMMA);
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    await screen.findByTestId("profile-name");
    await act(async () =>
      useTerms.getState().learn(EMMA.id, {
        required: false,
        version: mockDoc.version,
        accepted: { version: "2026-12-04", at: "2026-12-04T12:00:00.000Z" },
      }),
    );
    expect(alert).not.toHaveBeenCalled();
    await settle(TERMS_NOTICE_DELAY_MS);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    const [title, body, buttons] = alert.mock.calls[0] as [string, string, AlertButton[]];
    expect([title, body]).toEqual([
      "The Terms & Conditions were updated",
      "The Terms are shorter.",
    ]);
    await act(async () => buttons[0]!.onPress?.());
    const terms = await opened(r, "/account/terms", "screen-terms");
    await fireEvent.press(terms.getByRole("button", { name: "Close" }));
    await at(r, "/profile");
    await settle(5000);
    expect(alert).toHaveBeenCalledTimes(1);
  });
});

describe("no page of the app sends a reader to the website for them", () => {
  const ROOT = path.join(__dirname, "..");
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) return sources(file);
      return /\.tsx?$/.test(name) ? [file] : [];
    });

  it("the app's source holds no address of the website's legal pages", () => {
    const files = [...sources(path.join(ROOT, "app")), ...sources(path.join(ROOT, "src"))];
    expect(files.length).toBeGreaterThan(200);
    const found = files.filter((file) =>
      /etviafidei\.com\/(privacy|terms|agreement)\b|PRIVACY_URL|AGREEMENT_URL/.test(
        readFileSync(file, "utf8"),
      ),
    );
    expect(found.map((file) => path.relative(ROOT, file))).toEqual([]);
  });
});
