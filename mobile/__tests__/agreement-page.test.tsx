/**
 * The page for a member who must agree to the Terms & Conditions (1.4, design D7): what changed,
 * the one agreement control, Continue, Not now, Delete my account instead. The page runs on the
 * app's own account code (src/account) against a small server that answers as docs/api-v1.md §7.5
 * does. The control itself is in terms-check.test.tsx; when the page opens over the app and from a
 * sign-in is in agreement-comes.test.tsx, onboarding.test.tsx and agreement-hold.test.tsx.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { onAgreementPrompt, promptAgreement } from "@/account/agreementPrompt";
import type {
  AgreementCheck,
  AgreementConsent,
  AgreementDoc,
  AgreementStanding,
  User,
} from "@/api/account";
import { ApiError } from "@/api/errors";
import { translate, type MessageKey } from "@/i18n";
import { resetConnection, useConnection } from "@/offline/network";
import { useFarewell } from "@/onboarding/farewell";
import { resetGate, useGate } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { useTerms } from "@/store/terms";
import { syncNow } from "@/sync/account";
import AgreementScreen, { whatIsAsked } from "../app/account/agreement";

import { stands } from "./support/reader";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(run, [run]),
}));

/** The text as the server sends it, with the words the apps before 1.4 drew from it. */
const DOC = {
  version: "2026-12-12",
  effectiveDate: "2026-12-12",
  sha256: "a".repeat(64),
  locale: "en",
  requestedLocale: "en",
  title: "Via Fidei Agreement",
  material: true,
  changeSummary: "The Terms are shorter, and they say what a prayer streak keeps.",
  url: "https://etviafidei.com/agreement",
  screen: {
    title: "Via Fidei Agreement",
    lead: "Please read and accept the Via Fidei Agreement to continue.",
    keyPointsHeading: "The points that matter most",
    keyPoints: ["Disputes are settled by individual arbitration.", "Gifts go to Averentium LLC."],
    read: "Read the Via Fidei Agreement",
    agreementCheckbox: "I agree to the Via Fidei Agreement.",
    faithCheckbox: "I consent to Via Fidei keeping the favorites I save.",
    englishGoverns: "The English text of the Agreement governs.",
    englishShown: null,
    missing: "Check the boxes to continue.",
    submit: "Agree and continue",
    accepted: "Agreement accepted.",
  },
} as unknown as AgreementDoc;
const NEWER = {
  ...DOC,
  version: "2027-02-01",
  sha256: "b".repeat(64),
  changeSummary: "Journals are named.",
} as AgreementDoc;

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
} as User;
const offline = () => new ApiError("offline", 0);

const mockServer = {
  doc: DOC as AgreementDoc | null,
  /** The text loaded in this run: asked for again only when it is asked for fresh. */
  remembered: null as AgreementDoc | null,
  /** What the next calls meet, one each. */
  agreementErrors: [] as ApiError[],
  acceptErrors: [] as ApiError[],
  accepted: [] as AgreementConsent[],
  /** Held until a test lets it go: a slow connection. */
  gate: null as Promise<void> | null,
};
const mockApi = {
  agreementCheck: jest.fn(async (_locale: string, fresh = false): Promise<AgreementCheck> => {
    if (mockServer.remembered && !fresh) return { doc: mockServer.remembered, state: "live" };
    if (mockServer.gate) await mockServer.gate;
    const error = mockServer.agreementErrors.shift();
    if (error) return { doc: null, state: "unknown", error };
    if (!mockServer.doc) return { doc: null, state: "absent" };
    mockServer.remembered = mockServer.doc;
    return { doc: mockServer.doc, state: "live" };
  }),
  acceptAgreement: jest.fn(async (consent: AgreementConsent) => {
    mockServer.accepted.push(consent);
    if (mockServer.gate) await mockServer.gate;
    const error = mockServer.acceptErrors.shift();
    if (error) {
      // As src/api/client.ts does when the server has ended the login for good.
      if (error.status === 401) useAccount.getState().clear();
      throw error;
    }
    if (consent.sha256 !== mockServer.doc?.sha256) {
      throw new ApiError("conflict", 409, { reason: "agreement_outdated" });
    }
    const agreement: AgreementStanding = {
      required: false,
      version: consent.version,
      sha256: consent.sha256,
      accepted: { version: consent.version, at: "2026-12-12T12:00:00.000Z" },
    };
    return { agreement };
  }),
  logout: jest.fn(async () => {
    if (mockServer.gate) await mockServer.gate;
  }),
};
jest.mock("@/api", () => ({
  getAccountApi: () => mockApi,
  getSession: () => ({ signedIn: async () => false }),
  setOnSignedOut: () => undefined,
}));
// What waited for the acceptance (settings, favorites) has its own tests.
jest.mock("@/sync/account", () => ({
  adoptPhoneSettings: jest.fn(),
  resetSync: jest.fn(),
  sendWhatWaits: () => null,
  setAccountApi: jest.fn(),
  startAccountSync: jest.fn(),
  syncNow: jest.fn(),
  watchChanges: jest.fn(),
}));

const en = (key: string) => translate("en", key as MessageKey);
const TITLE = { updated: "The Terms & Conditions were updated", plain: "Terms & Conditions" };

async function pass(ms: number) {
  for (let left = ms; left >= 0; left -= 250) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 250))));
  }
  // What is said at once waits a tick for a move that comes with it.
  await act(async () => void (await jest.advanceTimersByTimeAsync(1)));
}
const press = async (id: string) => {
  await act(async () => fireEvent.press(screen.getByTestId(id)));
  await pass(0);
};
/** Two presses before React has drawn the first one's answer. */
const pressTwice = (id: string) =>
  act(async () => {
    const onPress = screen.getByTestId(id).props.onClick as (e: object) => void;
    onPress({});
    onPress({});
  });

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <AgreementScreen />
    </SafeAreaProvider>,
  );
  // The page has been named.
  await pass(800);
}
const stateOf = (id: string) => stands(screen.getByTestId(id));
const box = () => screen.getByTestId("check-agreement");
const headers = () =>
  screen.getAllByRole("header").map((h) => (h.props.accessibilityLabel as string) ?? textOf(h));
const textOf = (n: unknown): string =>
  typeof n === "string" ? n : ((n as { children?: unknown[] }).children ?? []).map(textOf).join("");
/** What the page holds for a finger or a screen reader to act on, top to bottom. */
const controls = () => {
  const found: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n === "string") return;
    const { props, children } = n as { props: Record<string, unknown>; children?: unknown[] };
    // (A box has no role that iOS knows: src/a11y/state.ts.)
    if (/^(button|link|none)$/.test(String(props.accessibilityRole ?? ""))) {
      found.push(String(props.testID ?? props.accessibilityLabel));
    }
    children?.forEach(walk);
  };
  walk(screen.getByTestId("screen-agreement"));
  return found;
};

/**
 * The server's word about this member (docs/api-v1.md §7.5). `accepted` is the newest version
 * they agreed to that still counts: none, once a version asks everybody again.
 */
const standing = (accepted: string | null) =>
  useTerms.getState().learn(EMMA.id, {
    required: true,
    version: DOC.version,
    accepted: accepted ? { version: accepted, at: "2026-12-04T12:00:00.000Z" } : null,
  });

let said: jest.SpyInstance;
let moved: jest.SpyInstance;
let alert: jest.SpyInstance;
const heard = () => said.mock.calls.map((c) => c[0] as string);
const focused = () =>
  moved.mock.calls
    .filter((c) => c[1] === "focus")
    .map((c) => (c[0] as { props: { testID?: string } } | null)?.props.testID ?? "heading");

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 12, 12, 0) });
  Object.assign(mockServer, {
    doc: DOC,
    remembered: null,
    agreementErrors: [],
    acceptErrors: [],
    accepted: [],
    gate: null,
  });
  for (const f of Object.values(mockApi)) f.mockClear();
  for (const f of Object.values(mockRouter)) f.mockClear();
  (syncNow as jest.Mock).mockClear();
  resetGate();
  useAccount.setState({ user: EMMA, agreementRequired: true, previous: null });
  useTerms.setState({ standing: null, told: [], agreed: [] });
  useFarewell.setState({ line: null, said: false });
  standing(null);
  said = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  moved = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => undefined);
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  for (const spy of [said, moved, alert]) spy.mockClear();
  await act(async () => useSettings.setState({ locale: null, appearance: "light" }));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  resetConnection();
});

describe("what the page says first", () => {
  const doc = (over: Partial<AgreementDoc> = {}) => ({ ...DOC, ...over });
  const small = doc({ material: false, changeSummary: "A comma." });
  const EARLIER = "2026-12-04";
  const said = (summary: string) => [
    { version: DOC.version, effectiveDate: DOC.effectiveDate, summary },
  ];
  it.each([
    ["everybody is asked again, and an earlier agreement is known", doc(), EARLIER, true],
    ["everybody is asked again, and none is known", doc(), null, true],
    ["a small one after an agreement that counts", small, EARLIER, true],
  ])("%s: it was updated, and what changed", (_name, d, agreed, updated) => {
    expect(whatIsAsked(d, agreed)).toEqual({ updated, changes: said(d.changeSummary!) });
  });
  it.each([
    ["this one agreed to on the website", doc(), DOC.version, false],
    [
      "the first text of all: nothing to compare it with",
      doc({ changeSummary: null }),
      null,
      false,
    ],
    ["an empty summary", doc({ changeSummary: "  " }), null, false],
    ["a small one, and not known what was agreed to: not the whole change", small, null, false],
    ["a small one without a summary", doc({ changeSummary: null, material: false }), EARLIER, true],
  ])("%s: nothing is named as a change", (_name, d, agreed, updated) => {
    expect(whatIsAsked(d, agreed)).toEqual({ updated, changes: [] });
  });
});

describe("one page", () => {
  it("a new version: what changed, the one control, Continue, Not now, Delete my account instead", async () => {
    await open();
    expect(headers()).toEqual([TITLE.updated, "What changed"]);
    expect(screen.getByTestId("agreement-changes")).toHaveTextContent(DOC.changeSummary!);
    expect(controls().slice(1)).toEqual([
      "check-agreement",
      "terms-link",
      "agreement-submit",
      "agreement-not-now",
      "agreement-delete-instead",
    ]);
    expect(screen.getByLabelText("I Agree with Terms & Conditions")).toBe(box());
    expect(stateOf("check-agreement").checked).toBe(false);
    // The button is never dimmed for an empty box: pressed, it says what is missing.
    expect(stateOf("agreement-submit")).toMatchObject({ disabled: false });
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not now (logs out of the account)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete my account instead" })).toBeTruthy();
  });

  it("nothing of the old page's extra text is left, and giving is not named", async () => {
    await open();
    for (const gone of [
      /read and accept/i,
      /points that matter/i,
      /arbitration/i,
      /gift|donat/i,
      /Read the/,
      /consent/i,
      /faith/i,
      /English/,
      /Via Fidei Agreement/,
      /Agree and continue/,
    ]) {
      expect(screen.queryByText(gone)).toBeNull();
      expect(screen.queryByLabelText(gone)).toBeNull();
    }
    expect(screen.queryByTestId("check-faith")).toBeNull();
  });

  it("the words open the terms over the page, the box and what it holds staying", async () => {
    await open();
    await press("check-agreement");
    await fireEvent.press(screen.getByRole("link", { name: "Terms & Conditions" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/account/terms");
    expect(stateOf("check-agreement").checked).toBe(true);
  });

  it("agreed to on the website already, this app asks once too: plainly, and nothing is called a change", async () => {
    standing(DOC.version);
    await open();
    expect(headers()).toEqual([TITLE.plain]);
    expect(screen.getByTestId("agreement-ask")).toHaveTextContent(
      "To keep using your account, please agree to the Terms & Conditions.",
    );
    expect(screen.queryByTestId("agreement-changes")).toBeNull();
  });

  it("what is known about another member is not said of this one", async () => {
    useTerms.getState().learn("someone-else", {
      required: true,
      version: DOC.version,
      accepted: { version: DOC.version, at: "2026-12-12T09:00:00.000Z" },
    });
    await open();
    expect(headers()).toEqual([TITLE.updated, "What changed"]);
  });

  it("asked for in an app open since before the new version: the new text, never the one agreed to already", async () => {
    const EARLIER = { ...DOC, version: "2026-12-04", sha256: "e".repeat(64) } as AgreementDoc;
    mockServer.remembered = EARLIER;
    // What the server said at launch: nothing to agree to then.
    useTerms.getState().learn(EMMA.id, {
      required: false,
      version: EARLIER.version,
      accepted: { version: EARLIER.version, at: "2026-12-04T12:00:00.000Z" },
    });
    await open();
    expect(mockApi.agreementCheck.mock.calls).toEqual([
      ["en", false],
      ["en", true],
    ]);
    expect(headers()).toEqual([TITLE.updated, "What changed"]);
    await press("check-agreement");
    await press("agreement-submit");
    expect(mockServer.accepted.map((c) => c.sha256)).toEqual([DOC.sha256]);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("several versions since the one agreed to: each with its day, the newest first", async () => {
    const text = DOC.changeSummary!;
    const change = (version: string, changeSummary: string | null, material = false) => ({
      ...{ version, effectiveDate: version, material, changeSummary },
    });
    mockServer.doc = {
      ...DOC,
      version: "2027-03-01",
      changeSummary: "The support address changed.",
      material: false,
      changes: [
        change("2027-03-01", "The support address changed."),
        change("2027-02-01", null),
        change(DOC.version, text, true),
        change("2026-12-04", "The first text."),
      ],
    } as AgreementDoc;
    // The member agreed to the first text here; since then everybody is asked again.
    standing("2026-12-04");
    useTerms.getState().learn(EMMA.id, { required: true, version: "2027-03-01", accepted: null });
    await open();
    expect(headers()).toEqual([TITLE.updated, "What changed"]);
    const told = screen.getAllByTestId("agreement-changes");
    expect(told.map(textOf)).toEqual(["The support address changed.", text]);
    // Each line has its day before it, and both are there for a screen reader, one by one.
    const read: string[] = [];
    const walk = (n: unknown) => {
      if (!n || typeof n === "string") return;
      const { props, children } = n as { props: Record<string, unknown>; children?: unknown[] };
      if (props.accessible !== false && children?.every((c) => typeof c === "string")) {
        read.push(textOf(n));
      } else children?.forEach(walk);
    };
    walk(screen.getByTestId("screen-agreement"));
    const from = read.indexOf("What changed");
    expect(read.slice(from + 1, from + 5)).toEqual([
      ...["March 1, 2027", "The support address changed."],
      ...["December 12, 2026", text],
    ]);
    expect(read).not.toContain("The first text.");
  });

  it("the text the server asked for, at hand already, is shown without asking again", async () => {
    mockServer.remembered = DOC;
    await open();
    expect(mockApi.agreementCheck).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("agreement-changes")).toBeTruthy();
  });

  it("the summary is in the language of the text that is shown, and spoken in it", async () => {
    mockServer.doc = { ...DOC, locale: "ko", changeSummary: "약관이 짧아졌습니다." };
    await act(async () => useSettings.setState({ locale: "ko" }));
    await open();
    expect(headers()[0]).toBe(translate("ko", "terms.updated"));
    // In the app's own language, which the whole app is read in.
    expect(screen.getByTestId("agreement-changes").props.accessibilityLanguage).toBeUndefined();
    expect(box().props.accessibilityLabel).toBe("약관에 동의합니다");
  });

  it("a summary that came in English is read in English", async () => {
    mockServer.doc = { ...DOC, locale: "en", changeSummary: "The terms are shorter." };
    await act(async () => useSettings.setState({ locale: "ko" }));
    await open();
    const summary = screen.getByTestId("agreement-changes");
    expect(summary).toHaveTextContent("The terms are shorter.");
    expect(summary.props.accessibilityLanguage).toBe("en-US");
  });

  it("over the tabs it is the modal with Close; on the landing a page with Back", async () => {
    await open();
    expect(screen.getByTestId("header-back")).toBeTruthy();
    await screen.unmount();
    useGate.setState({ entered: true });
    await open();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.queryByTestId("header-back")).toBeNull();
  });
});

describe("Continue", () => {
  it("with the box empty: the box says why, with the cursor on it, and nothing is sent", async () => {
    await open();
    await pass(1000);
    moved.mockClear();
    await press("agreement-submit");
    expect(box().props.accessibilityValue).toMatchObject({
      text: "checkbox, not checked, Check this box to continue.",
    });
    expect(
      screen.getByTestId("check-agreement-error", { includeHiddenElements: true }),
    ).toHaveTextContent("Check this box to continue.");
    await pass(500);
    expect(focused()).toEqual(["check-agreement"]);
    expect(heard()).toEqual([]);
    expect(mockServer.accepted).toEqual([]);
    await press("check-agreement");
    expect(box().props.accessibilityValue?.text).toBe("checkbox, checked");
  });

  it("agreed: both consents for the text that was shown, the account goes on, the page closes, and it is said", async () => {
    await open();
    await press("check-agreement");
    await press("agreement-submit");
    expect(mockServer.accepted).toEqual([
      {
        version: DOC.version,
        sha256: DOC.sha256,
        shownLocale: "en",
        consents: { agreement: true, faith: true },
      },
    ]);
    expect(useAccount.getState()).toMatchObject({ user: EMMA, agreementRequired: false });
    expect(syncNow).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(heard()).toEqual([]);
    // Nothing on the page changes while it goes, and nothing of it answers any more.
    expect(headers()).toEqual([TITLE.updated, "What changed"]);
    expect(stateOf("agreement-submit")).toMatchObject({ busy: true, disabled: true });
    await press("agreement-submit");
    await press("agreement-not-now");
    expect(mockServer.accepted).toHaveLength(1);
    expect(mockApi.logout).not.toHaveBeenCalled();
    await pass(750);
    expect(heard()).toEqual(["You agreed to the Terms & Conditions."]);
    // The update notice has nothing to tell about it (terms-notice.test.tsx).
    expect(useTerms.getState().standing).toEqual({
      userId: "u1",
      version: DOC.version,
      accepted: DOC.version,
      required: false,
    });
  });

  it("pressed twice, it is sent once; nothing opens over the page meanwhile", async () => {
    await open();
    await press("check-agreement");
    let go: () => void = () => undefined;
    mockServer.gate = new Promise<void>((r) => (go = r));
    await pressTwice("agreement-submit");
    expect(mockServer.accepted).toHaveLength(1);
    expect(stateOf("agreement-submit")).toMatchObject({ busy: true, disabled: true });
    for (const id of ["check-agreement", "terms-link", "agreement-delete-instead"]) {
      expect(stateOf(id)).toMatchObject({ disabled: true });
      await press(id);
    }
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    expect(stateOf("check-agreement").checked).toBe(true);
    await act(async () => go());
    await pass(0);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it.each<[string, ApiError, string, boolean?]>([
    ["offline", offline(), "account.offline", true],
    // Round 4: no answer while the phone is online: Via Fidei is not answering.
    ["no answer, online", offline(), "noAnswer.tryAgain"],
    ["too many requests", new ApiError("rate_limited", 429), "site:auth.error.rateLimited"],
    ["a server error", new ApiError("server_error", 503), "site:agreement.failed"],
  ])(
    "%s: said once above the button, the box as it was, and the next press goes through",
    async (_name, error, key, phoneOffline = false) => {
      resetConnection();
      if (phoneOffline) useConnection.setState({ offline: true });
      mockServer.acceptErrors = [error];
      await open();
      await press("check-agreement");
      await press("agreement-submit");
      expect(screen.getByTestId("agreement-error")).toHaveTextContent(en(key));
      expect(heard()).toEqual([en(key)]);
      expect(stateOf("check-agreement").checked).toBe(true);
      expect(useAccount.getState().agreementRequired).toBe(true);
      expect(mockRouter.back).not.toHaveBeenCalled();
      await press("agreement-submit");
      expect(screen.queryByTestId("agreement-error")).toBeNull();
      expect(useAccount.getState().agreementRequired).toBe(false);
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
    },
  );

  it("a newer version came meanwhile: its summary, the box emptied and saying so; only that one is agreed to", async () => {
    await open();
    await press("check-agreement");
    mockServer.doc = NEWER;
    await pass(1000);
    moved.mockClear();
    await press("agreement-submit");
    expect(screen.getByTestId("agreement-changes")).toHaveTextContent("Journals are named.");
    expect(stateOf("check-agreement").checked).toBe(false);
    expect(box().props.accessibilityValue).toMatchObject({
      text: "checkbox, not checked, The Terms & Conditions were updated while this page was open. Please agree to them again.",
    });
    await pass(500);
    expect(focused()).toEqual(["check-agreement"]);
    expect(heard()).toEqual([]);
    await press("check-agreement");
    await press("agreement-submit");
    expect(mockServer.accepted.map((c) => c.sha256)).toEqual([DOC.sha256, NEWER.sha256]);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("a newer version that cannot be loaded: said, and nothing is agreed to for the member", async () => {
    await open();
    await press("check-agreement");
    mockServer.doc = NEWER;
    mockServer.agreementErrors = [offline()];
    await press("agreement-submit");
    expect(screen.getByTestId("agreement-not-loaded")).toBeTruthy();
    // Round 4, round 2: the phone is online, so they could not be had from Via Fidei.
    expect(heard()).toEqual([en("noAnswer.termsNotLoaded")]);
    await press("agreement-try-again");
    // Another text: its box is the member's to check.
    expect(screen.getByTestId("agreement-changes")).toHaveTextContent("Journals are named.");
    expect(stateOf("check-agreement").checked).toBe(false);
    expect(screen.queryByTestId("agreement-error")).toBeNull();
    await press("check-agreement");
    await press("agreement-submit");
    expect(mockServer.accepted.map((c) => c.sha256)).toEqual([DOC.sha256, NEWER.sha256]);
  });

  it("refused as no longer current, but the network still gives the old text: not sent again, said, and asked for at the next press", async () => {
    await open();
    await press("check-agreement");
    mockServer.acceptErrors = [new ApiError("conflict", 409, { reason: "agreement_outdated" })];
    await press("agreement-submit");
    expect(screen.getByTestId("agreement-error")).toHaveTextContent(en("noAnswer.termsNotLoaded"));
    expect(heard()).toEqual([en("noAnswer.termsNotLoaded")]);
    mockServer.doc = NEWER;
    await press("agreement-submit");
    expect(mockServer.accepted).toHaveLength(1);
    expect(stateOf("check-agreement").checked).toBe(false);
    expect(screen.queryByTestId("agreement-error")).toBeNull();
    await press("check-agreement");
    await press("agreement-submit");
    expect(mockServer.accepted.map((c) => c.sha256)).toEqual([DOC.sha256, NEWER.sha256]);
  });

  it("the server has ended the login meanwhile: back to the landing, without saying it was agreed to", async () => {
    mockServer.acceptErrors = [new ApiError("unauthorized", 401)];
    await open();
    await press("check-agreement");
    await press("agreement-submit");
    expect(useAccount.getState().user).toBeNull();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await pass(1000);
    expect(heard()).toEqual([]);
  });

  it("the page closed while it was sent: what is open now stays open, and the outcome is said", async () => {
    await open();
    await press("check-agreement");
    let go: () => void = () => undefined;
    mockServer.gate = new Promise<void>((r) => (go = r));
    await press("agreement-submit");
    await screen.unmount();
    await act(async () => go());
    await pass(1000);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(useAccount.getState().agreementRequired).toBe(false);
    expect(heard()).toEqual(["You agreed to the Terms & Conditions."]);
  });

  it.each<[string, () => void, string]>([
    [
      "the server could not save it",
      () => (mockServer.acceptErrors = [new ApiError("server_error", 503)]),
      "site:agreement.failed",
    ],
    ["a newer text has come", () => (mockServer.doc = NEWER), "account.agreementChanged"],
  ])(
    "the page closed while it was sent, and %s: said, once the page in front has been named",
    async (_name, meets, key) => {
      await open();
      await press("check-agreement");
      let go: () => void = () => undefined;
      mockServer.gate = new Promise<void>((r) => (go = r));
      await press("agreement-submit");
      await screen.unmount();
      meets();
      await act(async () => go());
      await pass(500);
      expect(heard()).toEqual([]);
      await pass(500);
      expect(heard()).toEqual([en(key)]);
      expect(useAccount.getState().agreementRequired).toBe(true);
    },
  );
});

describe("the text cannot be loaded", () => {
  it("is said, with Try again; leaving and deleting do not wait for it", async () => {
    mockServer.agreementErrors = [offline(), offline()];
    await open();
    expect(headers()).toEqual([TITLE.plain]);
    // Round 4, round 2: the phone is online; "Check your connection" only while it is offline.
    const words =
      "The Terms & Conditions could not be loaded from Via Fidei right now. Please try again in a little while.";
    expect(heard()).toEqual([words]);
    expect(controls().slice(1)).toEqual([
      "agreement-try-again",
      "agreement-not-now",
      "agreement-delete-instead",
    ]);
    // Not yet: the same words, said again.
    await press("agreement-try-again");
    expect(heard()).toEqual([words, words]);
    await pass(1000);
    moved.mockClear();
    // Here at last: the page is named again, under its own title.
    await press("agreement-try-again");
    expect(headers()).toEqual([TITLE.updated, "What changed"]);
    expect(heard()).toHaveLength(2);
    expect(stateOf("check-agreement").checked).toBe(false);
  });

  it("the phone goes offline meanwhile: the connection's words where they stand, drawn and not said again (round 4, round 2)", async () => {
    mockServer.agreementErrors = [offline(), offline()];
    await open();
    const notice = () => screen.getByTestId("agreement-not-loaded");
    expect(notice()).toHaveTextContent(`${en("noAnswer.termsNotLoaded")}Try again`);
    expect(notice()).not.toHaveTextContent(/connection/);
    expect(heard()).toEqual([en("noAnswer.termsNotLoaded")]);
    await act(async () => useConnection.setState({ offline: true }));
    await pass(2000);
    expect(notice()).toHaveTextContent(`${en("terms.notLoaded")}Try again`);
    expect(heard()).toEqual([en("noAnswer.termsNotLoaded")]);
    // Asked again while offline: the words of now, said.
    await press("agreement-try-again");
    expect(heard()).toEqual([en("noAnswer.termsNotLoaded"), en("terms.notLoaded")]);
    // Online again: drawn again, not said.
    await act(async () => useConnection.setState({ offline: false }));
    await pass(2000);
    expect(notice()).toHaveTextContent(`${en("noAnswer.termsNotLoaded")}Try again`);
    expect(heard()).toHaveLength(2);
  });

  it("the button waits in its place while it asks: two presses ask once", async () => {
    mockServer.agreementErrors = [offline()];
    await open();
    let go: () => void = () => undefined;
    mockServer.gate = new Promise<void>((r) => (go = r));
    await press("agreement-try-again");
    expect(stateOf("agreement-try-again")).toMatchObject({ busy: true, disabled: true });
    await press("agreement-try-again");
    expect(mockApi.agreementCheck).toHaveBeenCalledTimes(2);
    expect(stateOf("agreement-delete-instead")).toMatchObject({ disabled: false });
    await act(async () => go());
    expect(screen.getByTestId("agreement-changes")).toBeTruthy();
  });

  it("the copy saved on this device is shown meanwhile; agreeing needs the connection", async () => {
    mockApi.agreementCheck.mockImplementationOnce(async () => ({
      doc: DOC,
      state: "live",
      saved: true,
    }));
    mockServer.acceptErrors = [offline()];
    await open();
    await press("check-agreement");
    await press("agreement-submit");
    // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
    expect(heard()).toEqual([en("noAnswer.tryAgain")]);
  });
});

describe("Not now, and Delete my account instead", () => {
  /** The landing draws the sentence and says it, once (farewell.ts): the page itself says nothing. */
  const LEFT = { line: "account.agreementHeldSignedOut", said: false };

  it("Not now logs this phone out once, whatever the server answers, and the landing says what that means", async () => {
    mockApi.logout.mockImplementationOnce(async () => {
      throw offline();
    });
    await open();
    await pressTwice("agreement-not-now");
    expect(mockApi.logout).toHaveBeenCalledTimes(1);
    expect(useAccount.getState().user).toBeNull();
    // Opened on the landing: back to it.
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(useFarewell.getState()).toEqual(LEFT);
    await pass(750);
    expect(heard()).toEqual([]);
    expect(mockServer.accepted).toEqual([]);
  });

  it("over the tabs, the sign-in wall takes the page away: it does not go back by itself", async () => {
    useGate.setState({ entered: true });
    await open();
    await press("agreement-not-now");
    expect(useAccount.getState().user).toBeNull();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(useFarewell.getState()).toEqual(LEFT);
    await pass(750);
    expect(heard()).toEqual([]);
  });

  it("Delete asks first, then opens the password page over this one", async () => {
    await open();
    await press("agreement-delete-instead");
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = alert.mock.calls[0] as [string, string, AlertButton[]];
    expect(title).toBe("Delete your account?");
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Delete", "destructive"],
    ]);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await act(async () => buttons[1]!.onPress?.());
    expect(mockRouter.push).toHaveBeenCalledWith("/account/delete");
  });
});

describe("asked for while it is open", () => {
  afterEach(() => onAgreementPrompt(null));

  it("the app's own asking opens no second page over it, nor over the terms read from it", async () => {
    const opened: string[] = [];
    onAgreementPrompt((why) => opened.push(why));
    const now = Date.now();
    await open();
    expect(promptAgreement("launch", now + 60_000)).toBe(false);
    expect(promptAgreement("favorite", now + 70_000)).toBe(false);
    expect(opened).toEqual([]);
    // Closed, the next one is answered at once.
    await screen.unmount();
    expect(promptAgreement("launch", now + 120_000)).toBe(true);
    expect(opened).toEqual(["launch"]);
  });
});
