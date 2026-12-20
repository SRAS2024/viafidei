/**
 * The Agreement read as two pages since 1.4 (design D8): Terms & Conditions and Privacy Policy
 * (src/screens/LegalText.tsx), signed out and offline too. How its Markdown is cut into blocks
 * and Parts is in account.test.tsx; how the pages open from Account management is in
 * profile-pages.test.tsx.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Linking, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { AgreementCheck, AgreementDoc, SavedAgreement } from "@/api/account";
import { ApiError } from "@/api/errors";
import { translate, type Locale } from "@/i18n";
import { useConnection } from "@/offline/network";
import { legalParts, LegalText, type AgreementTextPart } from "@/screens/LegalText";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import PrivacyScreen from "../app/account/privacy";
import TermsScreen from "../app/account/terms";
import ProfilePrivacyScreen from "../app/(tabs)/(profile)/profile/account/privacy";
import ProfileTermsScreen from "../app/(tabs)/(profile)/profile/account/terms";

import { stands } from "./support/reader";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(run, [run]),
}));

/**
 * The server's answers, in order (the last one stays), and what this device has kept (a promise:
 * its storage is still being read).
 */
const mockServer: { answers: (AgreementCheck | Promise<AgreementCheck>)[] } = { answers: [] };
const mockKept: { copy: SavedAgreement | null | Promise<SavedAgreement | null> } = { copy: null };
const mockCheck = jest.fn(async (_locale: string, _fresh: boolean): Promise<AgreementCheck> =>
  mockServer.answers.length > 1 ? mockServer.answers.shift()! : mockServer.answers[0]!,
);
jest.mock("@/api", () => ({
  getAccountApi: () => ({
    agreementCheck: (locale: string, fresh: boolean) => mockCheck(locale, fresh),
    savedAgreement: async () => mockKept.copy,
  }),
}));

const DOC = {
  version: "2026-12-12",
  sha256: "a".repeat(64),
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
    "## 1. About this Agreement",
    "The terms.",
    "# Part 2. Privacy Policy",
    "What is kept.",
    "# Part 3. Giving",
    "A gift is a voluntary payment.",
  ].join("\n\n"),
} as unknown as AgreementDoc;

const SPANISH = {
  ...DOC,
  locale: "es",
  title: "Acuerdo de Via Fidei",
  sections: [
    { id: "terms-of-use", number: 1, heading: "Parte 1. Condiciones de uso" },
    { id: "privacy-policy", number: 2, heading: "Parte 2. Política de privacidad" },
  ],
  body: [
    "# Acuerdo de Via Fidei",
    "El comienzo.",
    "# Parte 1. Condiciones de uso",
    "Las condiciones.",
    "# Parte 2. Política de privacidad",
    "Lo que se guarda.",
  ].join("\n\n"),
} as unknown as AgreementDoc;

const live = (doc: AgreementDoc): AgreementCheck => ({ doc, state: "live" });
const offline: AgreementCheck = {
  doc: null,
  state: "unknown",
  error: new ApiError("offline", 0),
};
const serverDown: AgreementCheck = {
  doc: null,
  state: "unknown",
  error: new ApiError("server_error", 503),
};

const en = (key: Parameters<typeof translate>[1], vars?: Record<string, string>) =>
  translate("en", key, vars);
const part = (heading: string, id?: string): AgreementTextPart => ({
  heading,
  part: id ? { id, number: 0, heading } : null,
  blocks: [],
});
const names = (parts: AgreementTextPart[]) => parts.map((p) => p.heading);

const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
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
  // The page has been named; what it opened with has been said after that.
  await pass(1000);
};
const terms = (place: "stack" | "modal" = "stack") => (
  <LegalText part="terms" place={place} privacyPage="/account/privacy" />
);
const textOf = (n: unknown): string =>
  typeof n === "string" ? n : ((n as { children?: unknown[] }).children ?? []).map(textOf).join("");
const headers = () =>
  screen
    .getAllByRole("header")
    .map((h) => (h.props.accessibilityLabel as string | undefined) ?? textOf(h));

let said: jest.SpyInstance;
let opened: jest.SpyInstance;
beforeEach(async () => {
  jest.useFakeTimers();
  mockRouter.back.mockClear();
  mockRouter.push.mockClear();
  mockCheck.mockClear();
  mockServer.answers = [live(DOC)];
  mockKept.copy = null;
  said = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  said.mockClear();
  opened = jest.spyOn(Linking, "openURL").mockImplementation(async () => undefined);
  opened.mockClear();
  await act(async () => useSettings.setState({ locale: null, appearance: "light" }));
});
/** No page of the text ever leaves the app. */
afterEach(() => {
  jest.useRealTimers();
  expect(opened).not.toHaveBeenCalled();
});

/** What has been said, with what waits a tick for a move that may come with it (voice.ts). */
const saidWords = () => {
  jest.advanceTimersByTime(1);
  return said.mock.calls.map((c) => c[0] as string);
};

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
  it("Terms & Conditions: named, the opening, a heading for each Part and section, Giving folded under its note, Back at both ends", async () => {
    await show(terms());
    expect(screen.getByTestId("screen-terms")).toBeTruthy();
    expect(headers().slice(0, 3)).toEqual([
      "Terms & Conditions",
      "Part 1. Terms of Use",
      "1. About this Agreement",
    ]);
    expect(screen.getByText("The opening.")).toBeTruthy();
    expect(screen.queryByText("What is kept.")).toBeNull();
    const giving = screen.getByTestId("agreement-part-giving");
    expect(stands(giving)).toEqual(expect.objectContaining({ expanded: false }));
    expect(screen.getByText("Applies only to gifts made on the website")).toBeTruthy();
    await fireEvent.press(giving);
    expect(screen.getByText("A gift is a voluntary payment.")).toBeTruthy();
    expect(screen.getByTestId("header-back")).toBeTruthy();
    const backs = screen.getAllByRole("button", { name: "Back" });
    expect(backs).toHaveLength(2);
    await fireEvent.press(backs[1]!);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    // The server's own text: no notice about copies.
    expect(screen.queryByTestId("agreement-notice")).toBeNull();
  });

  it("Privacy Policy: named, Part 2 and nothing of the rest; over the tabs it has Close", async () => {
    await show(<LegalText part="privacy" place="modal" />);
    expect(screen.getByTestId("screen-privacy")).toBeTruthy();
    expect(headers()).toEqual(["Privacy Policy", "Part 2. Privacy Policy"]);
    expect(screen.getByText("What is kept.")).toBeTruthy();
    expect(screen.queryByText("The opening.")).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.queryByTestId("header-back")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("the Privacy Policy's link at the top of the terms", () => {
  it("is a link of the app's own, the first thing on the page, before any text has come", async () => {
    mockServer.answers = [new Promise<AgreementCheck>(() => undefined)];
    await show(terms());
    expect(headers()).toEqual(["Terms & Conditions"]);
    expect(screen.getByRole("progressbar", { name: "Loading Terms & Conditions" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith("/account/privacy");
  });

  it.each([
    ["over another page", <TermsScreen key="a" />, "/account/privacy"],
    ["inside the Profile tab", <ProfileTermsScreen key="b" />, "/profile/account/privacy"],
  ])("%s, it opens the page of the same place", async (_where, page, route) => {
    await show(page);
    expect(screen.getByTestId("screen-terms")).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    // The page's address; which tab's stack holds it is the router's part (src/routes/nav.ts).
    const [opens] = mockRouter.push.mock.calls[0] as [string];
    expect(opens.replace(/\/\([a-z]+\)/g, "")).toBe(route);
  });

  it("both privacy pages hold Part 2", async () => {
    await show(<PrivacyScreen />);
    expect(screen.getByTestId("screen-privacy")).toBeTruthy();
    expect(screen.getByText("What is kept.")).toBeTruthy();
    await show(<ProfilePrivacyScreen />);
    expect(screen.getByText("What is kept.")).toBeTruthy();
    expect(screen.getByTestId("header-back")).toBeTruthy();
  });
});

describe("signed out, offline, and when the server cannot answer", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(async () => {
    jest.useRealTimers();
    await act(async () => useConnection.setState({ offline: false }));
  });
  /** The phone is offline (src/offline/network.ts): round 4, only then the offline words. */
  const phoneOffline = () => act(async () => useConnection.setState({ offline: true }));
  const settle = (ms = 800) => act(async () => jest.advanceTimersByTimeAsync(ms));
  /** The page, once it has been named. */
  const open = async (page: React.ReactElement) => {
    await show(page);
    await settle();
  };

  it("this device's copy is drawn at once; the server is asked for its own, and the newer text takes its place", async () => {
    let answer: (c: AgreementCheck) => void = () => undefined;
    mockServer.answers = [new Promise<AgreementCheck>((r) => (answer = r))];
    mockKept.copy = { doc: DOC, locale: "en" };
    await open(terms());
    expect(screen.getByText("The terms.")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(mockCheck).toHaveBeenCalledWith("en", true);
    await act(async () =>
      answer(
        live({
          ...DOC,
          version: "2027-01-01",
          body: DOC.body!.replace("The terms.", "New terms."),
        }),
      ),
    );
    expect(screen.getByText("New terms.")).toBeTruthy();
    expect(screen.queryByText("The terms.")).toBeNull();
    expect(screen.queryByTestId("agreement-notice")).toBeNull();
    expect(saidWords()).toEqual([]);
  });

  it("offline, with this language's copy: the text, and the app's usual line about a saved copy", async () => {
    await phoneOffline();
    mockServer.answers = [{ doc: DOC, state: "live", saved: true }];
    mockKept.copy = { doc: DOC, locale: "en" };
    await open(terms());
    expect(screen.getByText("The terms.")).toBeTruthy();
    // Round 5 (iPhone round-2 F4): the line under the bar says it ("Showing saved copies"); the
    // page's own "Showing what was saved on this device" is not drawn under it as well.
    expect(screen.getByTestId("offline-line")).toHaveTextContent(en("offline.line"));
    expect(screen.queryByText(en("offline.showingSaved"))).toBeNull();
    expect(screen.queryByTestId("agreement-notice")).toBeNull();
    // It asks nothing of the reader: not said over the page's name, and no button.
    expect(saidWords()).toEqual([]);
    expect(screen.queryByTestId("agreement-try-again")).toBeNull();
  });

  it.each<[string, AgreementCheck]>([
    ["has lost the text", { doc: null, state: "absent", error: new ApiError("not_found", 404) }],
    [
      "is broken",
      { doc: DOC, state: "live", saved: true, error: new ApiError("unavailable", 503) },
    ],
  ])(
    "a server that %s still leaves this device's copy to read, and nobody is called offline",
    async (_what, answer) => {
      mockServer.answers = [answer];
      mockKept.copy = { doc: DOC, locale: "en" };
      await open(terms());
      expect(screen.getByText("The terms.")).toBeTruthy();
      expect(screen.getByTestId("agreement-notice")).toHaveTextContent(en("error.notUpdated"));
      expect(saidWords()).toEqual([]);
    },
  );

  it("offline, with a copy in another language only: that copy, its language named and spoken in, and Try again", async () => {
    mockServer.answers = [offline, live(DOC)];
    mockKept.copy = { doc: SPANISH, locale: "es" };
    await open(terms());
    const words = "This is the copy saved on this device, in another language: Español.";
    expect(en("terms.savedIn", { language: "Español" })).toBe(words);
    expect(screen.getByTestId("agreement-notice")).toHaveTextContent(new RegExp(words));
    expect(saidWords()).toEqual([words]);
    expect(screen.getByText("Las condiciones.").props.accessibilityLanguage).toBe("es-ES");
    expect(screen.getByText("Parte 1. Condiciones de uso").props.accessibilityLanguage).toBe(
      "es-ES",
    );
    // Connected again: the reader's own language, no notice, and the page is named again.
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    focus.mockClear();
    await act(async () => fireEvent.press(screen.getByTestId("agreement-try-again")));
    expect(screen.getByText("The terms.")).toBeTruthy();
    expect(screen.queryByText("Las condiciones.")).toBeNull();
    expect(screen.queryByTestId("agreement-notice")).toBeNull();
    await settle(600);
    expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
    expect(saidWords()).toEqual([words]);
    focus.mockRestore();
  });

  it("offline, with no copy at all: what the page needs, and Try again that says so each time", async () => {
    await phoneOffline();
    mockServer.answers = [offline, offline, live(DOC)];
    await open(terms());
    const words = en("terms.needsInternet");
    expect(headers()).toEqual(["Terms & Conditions"]);
    expect(screen.getByTestId("agreement-notice")).toHaveTextContent(
      new RegExp(words.slice(0, 40)),
    );
    expect(saidWords()).toEqual([words]);
    // The way to the privacy policy stays, as everywhere on this page.
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId("agreement-try-again")));
    expect(screen.getByTestId("agreement-try-again")).toBeTruthy();
    expect(saidWords()).toEqual([words, words]);
    await act(async () => fireEvent.press(screen.getByTestId("agreement-try-again")));
    expect(screen.getByText("The terms.")).toBeTruthy();
    expect(screen.queryByTestId("agreement-notice")).toBeNull();
    expect(saidWords()).toEqual([words, words]);
    await settle(600);
  });

  /**
   * Round 4: the phone is online and Via Fidei does not answer. Never "You're offline", nor that
   * the page needs the internet: Via Fidei is not answering, and what holds here is said so. Going
   * offline meanwhile changes the drawn words, and says nothing more.
   */
  it("online, no answer, with this language's copy: Via Fidei is not answering, the text is this device's (round 4)", async () => {
    mockServer.answers = [{ doc: DOC, state: "live", saved: true }];
    mockKept.copy = { doc: DOC, locale: "en" };
    await open(terms());
    expect(screen.getByText("The terms.")).toBeTruthy();
    const notice = screen.getByTestId("agreement-notice");
    expect(notice).toHaveTextContent(en("noAnswer.showingSaved"));
    expect(textOf(notice)).not.toMatch(/offline/i);
    expect(saidWords()).toEqual([]);
    await phoneOffline();
    // Round 5: offline, the line says it, and the notice is not drawn under it.
    expect(screen.queryByTestId("agreement-notice")).toBeNull();
    expect(screen.getByTestId("offline-line")).toHaveTextContent(en("offline.line"));
    expect(saidWords()).toEqual([]);
  });

  it("online, no answer, with no copy at all: Via Fidei is not answering, said once; Try again says it again (round 4)", async () => {
    mockServer.answers = [offline, offline, offline, live(DOC)];
    await open(terms());
    const words = en("noAnswer.nothingSaved");
    expect(screen.getByTestId("agreement-notice")).toHaveTextContent(
      new RegExp(words.slice(0, 40)),
    );
    expect(saidWords()).toEqual([words]);
    await act(async () => fireEvent.press(screen.getByTestId("agreement-try-again")));
    expect(saidWords()).toEqual([words, words]);
    // The phone goes offline: the words change where they stand, and are not said for that.
    await phoneOffline();
    await settle();
    const needs = en("terms.needsInternet");
    expect(screen.getByTestId("agreement-notice")).toHaveTextContent(
      new RegExp(needs.slice(0, 40)),
    );
    expect(saidWords()).toEqual([words, words]);
    // Asked again offline, the same reason in the words of now.
    await act(async () => fireEvent.press(screen.getByTestId("agreement-try-again")));
    expect(saidWords()).toEqual([words, words, needs]);
    await act(async () => fireEvent.press(screen.getByTestId("agreement-try-again")));
    expect(screen.getByText("The terms.")).toBeTruthy();
    await settle(600);
  });

  it("while it asks again the button waits in its place: two presses ask once", async () => {
    let answer: (c: AgreementCheck) => void = () => undefined;
    mockServer.answers = [offline, new Promise<AgreementCheck>((r) => (answer = r))];
    await open(<LegalText part="privacy" place="stack" />);
    await fireEvent.press(screen.getByTestId("agreement-try-again"));
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId("agreement-try-again"));
    expect(mockCheck).toHaveBeenCalledTimes(2);
    expect(stands(screen.getByTestId("agreement-try-again"))).toMatchObject({
      busy: true,
      disabled: true,
    });
    await act(async () => answer(live(DOC)));
    expect(screen.getByText("What is kept.")).toBeTruthy();
    await settle(600);
  });

  it("the server failing with a connection is not called offline", async () => {
    mockServer.answers = [serverDown];
    await open(<LegalText part="privacy" place="stack" />);
    expect(screen.getByTestId("agreement-notice")).toHaveTextContent(
      new RegExp(en("error.generic").slice(0, 20)),
    );
    expect(saidWords()).toEqual([en("error.generic")]);
    expect(screen.getByTestId("agreement-try-again")).toBeTruthy();
  });

  describe("too many at once", () => {
    const tooMany = (retryAfter: number, doc: AgreementDoc | null = null): AgreementCheck => ({
      doc,
      state: doc ? "live" : "unknown",
      ...(doc ? { saved: true } : null),
      error: new ApiError("rate_limited", 429, { retryAfter }),
    });
    const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
    let focus: jest.SpyInstance;
    beforeEach(() => {
      jest.useFakeTimers();
      focus = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => undefined);
      focus.mockClear();
    });
    afterEach(() => {
      focus.mockRestore();
      jest.useRealTimers();
    });
    /** Opened, and named as every page is: where the screen reader is put from then on. */
    const showNamed = async () => {
      await open(terms());
      focus.mockClear();
    };

    it("says that it comes by itself, once, and then it does, and the page is named again", async () => {
      mockServer.answers = [tooMany(20), tooMany(20), live(DOC)];
      await showNamed();
      const words = en("error.busyNow");
      expect(words).toMatch(/^Too many requests\. This page will try again by itself/);
      expect(screen.getByTestId("agreement-notice")).toHaveTextContent(new RegExp(words));
      expect(screen.getByTestId("agreement-try-again")).toBeTruthy();
      await pass(26_000);
      expect(mockCheck).toHaveBeenCalledTimes(2);
      expect(saidWords()).toEqual([words]);
      expect(focus).not.toHaveBeenCalled();
      await pass(26_000);
      expect(mockCheck).toHaveBeenCalledTimes(3);
      expect(screen.getByText("The terms.")).toBeTruthy();
      expect(screen.queryByTestId("agreement-notice")).toBeNull();
      expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
      expect(saidWords()).toEqual([words]);
      await pass(120_000);
      expect(mockCheck).toHaveBeenCalledTimes(3);
    });

    it("with this device's copy nothing is said, and the new text takes its place", async () => {
      mockServer.answers = [
        tooMany(20, DOC),
        live({
          ...DOC,
          version: "2027-01-01",
          body: DOC.body!.replace("The terms.", "New terms."),
        }),
      ];
      mockKept.copy = { doc: DOC, locale: "en" };
      await showNamed();
      expect(screen.getByText("The terms.")).toBeTruthy();
      expect(screen.queryByTestId("agreement-notice")).toBeNull();
      await pass(26_000);
      expect(screen.getByText("New terms.")).toBeTruthy();
      expect(saidWords()).toEqual([]);
      expect(focus).not.toHaveBeenCalled();
    });

    it("Try again meanwhile asks once, not twice", async () => {
      let answer: (c: AgreementCheck) => void = () => undefined;
      mockServer.answers = [tooMany(5), new Promise<AgreementCheck>((r) => (answer = r))];
      await show(terms());
      await fireEvent.press(screen.getByTestId("agreement-try-again"));
      await pass(20_000);
      expect(mockCheck).toHaveBeenCalledTimes(2);
      await act(async () => answer(live(DOC)));
      expect(screen.getByText("The terms.")).toBeTruthy();
      await pass(20_000);
      expect(mockCheck).toHaveBeenCalledTimes(2);
    });

    it("for long: the reader is asked to wait, and nothing happens by itself", async () => {
      mockServer.answers = [tooMany(900)];
      await open(terms());
      expect(saidWords()).toEqual([en("site:auth.error.rateLimited")]);
      expect(en("site:auth.error.rateLimited")).toMatch(/^Too many requests\. Please wait/);
      await pass(1_000_000);
      expect(mockCheck).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("agreement-try-again")).toBeTruthy();
    });
  });

  it("a page left while it asked again says nothing over the next one", async () => {
    let answer: (c: AgreementCheck) => void = () => undefined;
    mockServer.answers = [offline, new Promise<AgreementCheck>((r) => (answer = r))];
    await open(terms());
    expect(saidWords()).toHaveLength(1);
    await fireEvent.press(screen.getByTestId("agreement-try-again"));
    await act(async () => undefined);
    await screen.unmount();
    await act(async () => answer(offline));
    expect(saidWords()).toHaveLength(1);
  });

  it.each(["de", "ko"] as Locale[])(
    "in %s the notices are whole sentences of that language",
    async (l) => {
      await act(async () => useSettings.setState({ locale: l }));
      mockServer.answers = [offline];
      mockKept.copy = { doc: DOC, locale: "en" };
      await open(terms());
      expect(headers()[0]).toBe(translate(l, "terms.title"));
      const words = translate(l, "terms.savedIn", { language: "English" });
      expect(saidWords()).toEqual([words]);
      expect(words).toContain("English");
      expect(words).not.toContain("{");
    },
  );
});

/**
 * Polish lane data, round 4: signed out and offline, the Terms & Conditions and the Privacy Policy
 * show this device's copy, and the line under the bar says so, as wherever saved copies are shown
 * (round 3 said "Connect to the internet and try again" over the text, for the sign-in). With no
 * copy kept, the page has nothing to read, and the line says what holds there.
 */
describe("the offline line on these pages, signed out (round 4)", () => {
  beforeEach(async () => {
    await act(async () => {
      useAccount.setState({ user: null, agreementRequired: false });
      useConnection.setState({ offline: true });
    });
  });
  afterEach(async () => {
    await act(async () => useConnection.setState({ offline: false }));
  });
  /** What the line drawn under the bar says, to the eye and to the screen reader. */
  const lines = () =>
    screen
      .queryAllByTestId("offline-line", { includeHiddenElements: true })
      .flatMap((l) => [l.props.accessibilityLabel as string, textOf(l)]);

  it.each([
    ["Terms & Conditions", () => <TermsScreen />, "The terms."],
    ["Privacy Policy", () => <PrivacyScreen />, "What is kept."],
  ])(
    "%s with this device's copy: the text, and the line says saved copies are shown",
    async (_, page, text) => {
      mockServer.answers = [{ doc: DOC, state: "live", saved: true }];
      mockKept.copy = { doc: DOC, locale: "en" };
      await show(page());
      expect(screen.getByText(text)).toBeTruthy();
      // Round 5 (iPhone round-2 F4): one offline sentence, the line's.
      expect(screen.queryByTestId("agreement-notice")).toBeNull();
      expect(new Set(lines())).toEqual(new Set([en("offline.line")]));
      // Nothing of it is said over the page's name: it asks nothing of the reader.
      expect(saidWords()).toEqual([]);
    },
  );

  it("with a copy in another language only: that copy, and the line says saved copies are shown", async () => {
    mockServer.answers = [offline];
    mockKept.copy = { doc: SPANISH, locale: "es" };
    await show(<TermsScreen />);
    expect(screen.getByText("Las condiciones.")).toBeTruthy();
    expect(new Set(lines())).toEqual(new Set([en("offline.line")]));
  });

  it.each([
    ["Terms & Conditions", () => <TermsScreen />],
    ["Privacy Policy", () => <PrivacyScreen />],
  ])(
    "%s with no copy kept: nothing to read, and the line says what holds there",
    async (_, page) => {
      mockServer.answers = [offline];
      await show(page());
      expect(screen.getByTestId("agreement-notice")).toHaveTextContent(
        new RegExp(en("terms.needsInternet").slice(0, 40)),
      );
      expect(new Set(lines())).toEqual(new Set([en("account.offline")]));
    },
  );

  /**
   * Round 5: while the server is still asked (offline, three tries: about 2 s, the skeleton
   * drawn), what this device keeps says what the line says: none, and nothing will be shown; a
   * copy in another language, shown once the server has answered. Round 4 said "Showing saved
   * copies" until then, and "Connect to the internet and try again" after. On iPhone and Android.
   */
  describe.each(["ios", "android"] as const)("while the server is still asked, on %s", (os) => {
    const was = Platform.OS;
    let android: jest.SpyInstance;
    beforeEach(() => {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      // Android's own call says the same words.
      android = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation((text) =>
          AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
        );
    });
    afterEach(() => {
      android.mockRestore();
      Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    });
    /** The server's answer, held until a test gives it. */
    const held = () => {
      let give: (c: AgreementCheck) => void = () => undefined;
      mockServer.answers = [new Promise<AgreementCheck>((r) => (give = r))];
      return (c: AgreementCheck) => act(async () => give(c));
    };

    it.each([
      ["Terms & Conditions", () => <TermsScreen />],
      ["Privacy Policy", () => <PrivacyScreen />],
    ])("%s with no copy kept: the line says what holds there from the start", async (_, page) => {
      const answer = held();
      await show(page());
      expect(screen.getByRole("progressbar")).toBeTruthy();
      expect(new Set(lines())).toEqual(new Set([en("account.offline")]));
      expect(saidWords()).toEqual([]);
      await answer(offline);
      await pass(1000);
      expect(screen.queryByRole("progressbar")).toBeNull();
      expect(new Set(lines())).toEqual(new Set([en("account.offline")]));
      // The page's own sentence, once; nothing of the line.
      expect(saidWords()).toEqual([en("terms.needsInternet")]);
    });

    it("with a copy in another language only: the line says saved copies are shown, as they will be", async () => {
      const answer = held();
      mockKept.copy = { doc: SPANISH, locale: "es" };
      await show(<TermsScreen />);
      expect(screen.getByRole("progressbar")).toBeTruthy();
      expect(screen.queryByText("Las condiciones.")).toBeNull();
      expect(new Set(lines())).toEqual(new Set([en("offline.line")]));
      await answer(offline);
      expect(screen.getByText("Las condiciones.")).toBeTruthy();
      expect(new Set(lines())).toEqual(new Set([en("offline.line")]));
    });

    it.each([
      ["this language's copy", { doc: DOC, locale: "en" }, en("offline.line")],
      ["no copy", null, en("account.offline")],
    ] as const)(
      "before this device's storage has been read, the app's own line; read, with %s, what holds",
      async (_, copy, then) => {
        held();
        let found: (c: SavedAgreement | null) => void = () => undefined;
        mockKept.copy = new Promise<SavedAgreement | null>((r) => (found = r));
        await show(<TermsScreen />);
        expect(mockCheck).not.toHaveBeenCalled();
        expect(new Set(lines())).toEqual(new Set([en("offline.line")]));
        await act(async () => found(copy));
        // Its own copy is the text at once; with none, the server is still being asked.
        expect(screen.queryAllByText("The terms.")).toHaveLength(copy ? 1 : 0);
        expect(screen.queryAllByRole("progressbar")).toHaveLength(copy ? 0 : 1);
        expect(mockCheck).toHaveBeenCalledTimes(1);
        expect(new Set(lines())).toEqual(new Set([then]));
        expect(saidWords()).toEqual([]);
      },
    );
  });
});
