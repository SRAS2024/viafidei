/**
 * Profile › Milestones (1.4, design D5) through the screen reader's tree, in the whole app: the
 * toggle with the website's three kinds, the presets in the reader's language, recorded with one
 * press that leaves the cursor where it is, the recorded ones and Remove (which asks first),
 * what is said and where the cursor goes after each action, and the same page offline, on an
 * older server, with the Terms & Conditions waiting, with large text and on tablets. What is
 * recorded without internet is in milestone-waits.test.tsx.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import {
  AccessibilityInfo,
  Alert,
  AppState,
  Dimensions,
  Platform,
  StyleSheet,
  type AlertButton,
} from "react-native";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import type { ApiError } from "@/api/errors";
import { SUPPORTED_LOCALES, translate, type MessageKey } from "@/i18n";
import { refreshMilestones, resetMilestonesForTests } from "@/milestones/actions";
import { milestonesChanged } from "@/milestones/changed";
import { MILESTONE_PRESETS } from "@/milestones/model";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetMilestones, useMilestones } from "@/store/milestones";
import { useSettings } from "@/store/settings";
import { BROKEN, MilestonesServer, OFFLINE, OLDER, TOO_MANY } from "./milestonesServer";
import { choicesIn, stands } from "./support/reader";

let mockServer: MilestonesServer;
jest.mock("@/api/index", () => jest.requireActual("./milestonesServer").apiOf(() => mockServer));
/** The internet coming and going, as the phone tells it. */
const mockNetwork = new Set<(state: object) => void>();
jest.mock("expo-network", () => ({
  addNetworkStateListener: (fn: (state: object) => void) => {
    mockNetwork.add(fn);
    return { remove: () => mockNetwork.delete(fn) };
  },
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));

const APP = path.join(__dirname, "..", "app");
const NOT_THERE = translate("en", "waits.new");
const SACRAMENTS = MILESTONE_PRESETS.sacrament.map((p) => p.slug);
const SPIRITUAL = MILESTONE_PRESETS.spiritual.map((p) => p.slug);

/** Where the screen reader is put (by test id) and what is said, in order. */
let heard: string[] = [];
/** What has been said, with what waits a tick for a move that may come with it (voice.ts). */
const said = () => {
  jest.advanceTimersByTime(1);
  return heard.filter((h) => h.startsWith("said:")).map((h) => h.slice(5));
};
const landedOn = () =>
  heard
    .filter((h) => h.startsWith("focus:"))
    .at(-1)
    ?.slice(6);
let alert: jest.SpyInstance;

jest.setTimeout(30_000);

/** An iPhone 17 at the usual text size, unless a test says otherwise. */
const usual = { window: Dimensions.get("window"), os: Platform.OS };
const device = (os: string, width: number, height: number, fontScale: number) => {
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  const window = { width, height, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
};

beforeEach(async () => {
  mockServer = new MilestonesServer();
  heard = [];
  device("ios", 402, 874, 1);
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  resetAgreementPrompt();
  resetMilestonesForTests();
  await act(async () => {
    useSettings.setState({ locale: null, appearance: "light", church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetMilestones();
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => {
    Object.defineProperty(Platform, "OS", { value: usual.os, configurable: true });
    Dimensions.set({ window: usual.window, screen: usual.window });
    forgetMilestones();
    useSettings.setState({ locale: null });
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
});

/** Lets the clock run (renderRouter's is fake): focus moves and what is said after them. */
const settle = (ms = 1000) => act(async () => jest.advanceTimersByTime(ms));

/** Opens Milestones from its row on Profile, as a member does. */
async function open() {
  const r = await renderRouter(APP, { initialUrl: "/profile" });
  const way = await screen.findByTestId("profile-milestones");
  await settle();
  heard = [];
  await fireEvent.press(way);
  await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
  await settle();
  return r;
}
const choose = async (kind: "sacrament" | "spiritual" | "personal") =>
  fireEvent.press(screen.getByTestId(`milestones-kind-${kind}`));

/** The presets' rows, the first one first. */
const rows = () =>
  screen
    .queryAllByTestId(/^preset-[a-z-]+$/)
    .filter((n) => n.props.accessibilityRole === "button")
    .map((n) => (n.props.testID as string).slice("preset-".length));
const row = (slug: string) => screen.getByTestId(`preset-${slug}`);
/** The recorded ones' cards, the first one first, as they are spoken. */
const cards = () =>
  screen
    .queryAllByTestId(/^milestone-.+-open$/)
    .map((n) =>
      [n.props.accessibilityLabel, n.props.accessibilityValue?.text].filter(Boolean).join(", "),
    );

/** What a press on `el` runs, so two can land before the page draws again. */
function pressOf(el: unknown): () => void {
  type Fiber = { memoizedProps?: { onPress?: unknown } | null; return: Fiber | null };
  for (let f = (el as { unstable_fiber?: Fiber }).unstable_fiber ?? null; f; f = f.return) {
    const press = f.memoizedProps?.onPress;
    if (typeof press === "function") return press as () => void;
  }
  throw new Error("Nothing here answers a press.");
}

/** The server takes its time: `arrive()` lets the answers through. */
function slow(): () => Promise<void> {
  let arrive = () => {};
  const gate = new Promise<void>((resolve) => (arrive = resolve));
  mockServer.wait = () => gate;
  return () =>
    act(async () => {
      mockServer.wait = () => undefined;
      arrive();
    });
}
const goOffline = () => {
  mockServer.down = OFFLINE;
};
const comeOnline = () =>
  act(async () => {
    mockServer.down = null;
    for (const fn of [...mockNetwork]) fn({ isConnected: true, isInternetReachable: true });
  });

/** The question Remove asks: its title, its words and its buttons. */
function question() {
  const [title, body, buttons, options] = alert.mock.calls.at(-1)! as [
    string,
    string,
    AlertButton[],
    { cancelable?: boolean },
  ];
  return { title, body, buttons, options };
}
const answerRemove = () => act(async () => question().buttons[1]!.onPress!());

describe("the page", () => {
  it("has Back, its heading, the three kinds across its width, then the website's sacraments", async () => {
    await open();
    expect(landedOn()).toBe("screen-title");
    const page = screen.getByTestId("screen-milestones");
    const stops = within(page)
      .getAllByRole(/^(button|header|radio)$/)
      .map((n) => n.props.accessibilityLabel as string);
    expect(stops).toEqual([
      "Back",
      "Milestones",
      "Sacraments",
      "Spiritual",
      "Personal",
      "Record milestone",
      "Baptism",
      "Confirmation",
      "First Holy Communion",
      // 1.5: shown as First Confession (stored as First Reconciliation), and Holy Orders by its
      // order, as on the website.
      "First Confession",
      "Anointing of the Sick",
      "Holy Orders: Deacon",
      "Holy Orders: Priest",
      "Holy Orders: Bishop",
      "Matrimony",
      "Recorded milestones",
    ]);
    const toggle = within(page).getByTestId("milestones-kind");
    expect(toggle.props).toMatchObject({
      accessibilityRole: "radiogroup",
      accessibilityLabel: "Milestones to show",
    });
    expect(within(toggle).getByRole("button", { name: "Sacraments" })).toBeSelected();
    expect(StyleSheet.flatten(toggle.props.style).flexDirection).toBe("row");
    for (const radio of within(toggle).getAllByRole("button")) {
      expect(StyleSheet.flatten(radio.props.style)).toMatchObject({ flexGrow: 1, flexBasis: 0 });
      expect(StyleSheet.flatten(radio.props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(screen.getByTestId("milestones-none")).toHaveTextContent("None recorded yet.");
    // Every row is a full target and says what a press does.
    for (const slug of SACRAMENTS) {
      expect(row(slug).props.accessibilityHint).toBe("Records this milestone.");
      expect(StyleSheet.flatten(row(slug).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it("a switch stays on the toggle and says what it brought", async () => {
    mockServer.add("spiritual", "retreat", "Spiritual Retreat");
    await open();
    heard = [];
    await choose("spiritual");
    expect(screen.getByRole("button", { name: "Spiritual" })).toBeSelected();
    expect(rows()).toEqual(SPIRITUAL);
    await choose("personal");
    expect(rows()).toEqual([]);
    const add = screen.getByTestId("milestone-add");
    expect(add.props).toMatchObject({
      accessibilityLabel: "Add personal milestone",
      accessibilityHint: "Opens a page for its title and description.",
    });
    expect(screen.queryByRole("header", { name: "Record milestone" })).toBeNull();
    await choose("sacrament");
    // The chosen one again: nothing to say.
    await choose("sacrament");
    expect(rows()).toEqual(SACRAMENTS);
    await settle(2000);
    expect(heard).toEqual([
      "said:1 milestone recorded.",
      "said:None recorded yet.",
      "said:None recorded yet.",
    ]);
  });

  it("a switch made before the list is here is answered when it comes", async () => {
    mockServer.add("spiritual", "retreat", "Spiritual Retreat");
    const arrive = slow();
    await open();
    expect(screen.getByText(translate("en", "site:common.loading"))).toBeTruthy();
    // What is recorded is not known yet, so nothing is offered that may be recorded already.
    expect(rows()).toEqual([]);
    expect(screen.queryByTestId("milestones-none")).toBeNull();
    await choose("spiritual");
    expect(said()).toEqual([]);
    await arrive();
    expect(said()).toEqual(["1 milestone recorded."]);
    expect(rows()).toEqual(SPIRITUAL);
  });

  it("lists what is recorded by kind, the newest first, with what was written about it", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    mockServer.add("personal", "personal-1", "My wedding", {
      description: "At Saint Rita,\nin May.",
    });
    mockServer.add("personal", "goal-g1", "Pray the Rosary daily", { goalId: "g1" });
    await open();
    expect(cards()).toEqual(["Confirmation", "Baptism"]);
    await choose("personal");
    expect(cards()).toEqual(["Pray the Rosary daily", "My wedding, At Saint Rita,\nin May."]);
    // What the member wrote is never cut.
    expect(screen.getByText("At Saint Rita,\nin May.").props.numberOfLines).toBeUndefined();
  });

  it.each(SUPPORTED_LOCALES)("in %s every name and word is the reader's", async (locale) => {
    const t = (key: MessageKey, vars?: Record<string, string | number>) =>
      translate(locale, key, vars);
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("spiritual", "retreat", "Spiritual Retreat");
    await act(async () => useSettings.setState({ locale }));
    await open();
    for (const [kind, recorded] of [
      ["sacrament", "baptism"],
      ["spiritual", "retreat"],
    ] as const) {
      if (kind === "spiritual") await choose(kind);
      for (const preset of MILESTONE_PRESETS[kind]) {
        const name = t(preset.name);
        expect(row(preset.slug).props.accessibilityLabel).toBe(name);
        expect(within(row(preset.slug)).getByText(name)).toBeTruthy();
        // The website's own English title is drawn nowhere else.
        if (locale !== "en" && name !== preset.title) {
          expect(screen.queryByText(preset.title)).toBeNull();
        }
      }
      expect(row(recorded).props.accessibilityValue).toEqual({
        text: t("site:profile.milestones.alreadyRecorded"),
      });
      expect(cards()).toEqual([t(MILESTONE_PRESETS[kind].find((p) => p.slug === recorded)!.name)]);
    }
    expect(said().at(-1)).toBe(t("milestones.count.one", { count: 1 }));
  });
});

describe("recording with one press", () => {
  it("records it, says so, and the row stays in place as already recorded", async () => {
    await open();
    heard = [];
    const arrive = slow();
    await fireEvent.press(row("baptism"));
    // Under way: the row says so and takes no second press.
    expect(stands(row("baptism"))).toMatchObject({ busy: true });
    expect(row("baptism")).toBeDisabled();
    expect(screen.getByTestId("preset-baptism-busy", { includeHiddenElements: true })).toBeTruthy();
    expect(rows()).toEqual(SACRAMENTS);
    await arrive();
    expect(mockServer.asked.filter((a) => a.startsWith("POST"))).toHaveLength(1);
    expect(mockServer.items).toMatchObject([{ tier: "sacrament", slug: "baptism" }]);
    // The same row in the same place: only what it says has changed.
    expect(rows()).toEqual(SACRAMENTS);
    expect(row("baptism").props).toMatchObject({
      accessibilityLabel: "Baptism",
      accessibilityValue: { text: "Already recorded" },
      accessibilityState: { disabled: true },
    });
    expect(row("baptism").props.accessibilityHint).toBeUndefined();
    expect(
      within(screen.getByTestId("preset-baptism-recorded")).getByText("Already recorded"),
    ).toBeTruthy();
    expect(cards()).toEqual(["Baptism"]);
    // Pressed all the same, it asks for nothing.
    await fireEvent.press(row("baptism"));
    expect(mockServer.asked.filter((a) => a.startsWith("POST"))).toHaveLength(1);
    expect(screen.queryByTestId("milestones-none")).toBeNull();
    await settle(2000);
    // Said once; the cursor is not moved from the row.
    expect(heard).toEqual(["said:“Baptism” has been recorded."]);
  });

  it("is sent once however fast it is pressed twice", async () => {
    await open();
    const press = pressOf(row("matrimony"));
    await act(async () => {
      press();
      press();
    });
    expect(mockServer.asked.filter((a) => a.startsWith("POST"))).toHaveLength(1);
    expect(said()).toEqual(["“Matrimony” has been recorded."]);
  });

  it("each row answers for itself: two are recorded side by side", async () => {
    await open();
    const arrive = slow();
    await fireEvent.press(row("baptism"));
    await fireEvent.press(row("confirmation"));
    await arrive();
    expect(mockServer.items.map((m) => m.slug)).toEqual(["baptism", "confirmation"]);
    expect(said()).toEqual(["“Baptism” has been recorded.", "“Confirmation” has been recorded."]);
  });

  it.each([
    ["too many requests", TOO_MANY, translate("en", "waits.tooMany")],
    ["a server error", BROKEN, translate("en", "waits.server")],
  ] as [string, ApiError, string][])(
    "%s: it stands here, with why under its row, said once, and Try again records it",
    async (_what, down, words) => {
      await open();
      heard = [];
      mockServer.down = down;
      await fireEvent.press(row("baptism"));
      const notice = screen.getByTestId("preset-baptism-failure");
      expect(notice).toHaveTextContent(`${words}Try again`);
      // Drawn, not live: it is said for itself.
      expect(notice.props.accessibilityLiveRegion).toBeUndefined();
      await settle(2000);
      expect(heard).toEqual([`said:${words}`]);
      // The row and the card say where it is.
      expect(row("baptism").props.accessibilityValue).toEqual({ text: NOT_THERE });
      expect(row("baptism")).toBeDisabled();
      expect(cards()).toEqual([`Baptism, ${NOT_THERE}`]);
      mockServer.down = null;
      await fireEvent.press(screen.getByTestId("preset-baptism-retry"));
      await settle(2000);
      expect(screen.queryByTestId("preset-baptism-failure")).toBeNull();
      expect(row("baptism").props.accessibilityValue).toEqual({ text: "Already recorded" });
      expect(cards()).toEqual(["Baptism"]);
      expect(said().at(-1)).toBe("“Baptism” has been recorded.");
    },
  );

  it("Try again keeps its place while it does not work; once it does, the cursor is on the row", async () => {
    await open();
    mockServer.refusals = [BROKEN, TOO_MANY];
    await fireEvent.press(row("baptism"));
    await settle(2000);
    heard = [];
    let arrive = slow();
    await fireEvent.press(screen.getByTestId("preset-baptism-retry"));
    // Under way: the button is busy where it stands, and so is the row.
    expect(stands(screen.getByTestId("preset-baptism-retry"))).toMatchObject({ busy: true });
    expect(stands(row("baptism"))).toMatchObject({ busy: true });
    await arrive();
    await settle(2000);
    expect(heard).toEqual([`said:${translate("en", "waits.tooMany")}`]);
    expect(screen.getByTestId("preset-baptism-retry")).toBeEnabled();
    heard = [];
    arrive = slow();
    await fireEvent.press(screen.getByTestId("preset-baptism-retry"));
    await arrive();
    await settle(2000);
    // The notice has gone with its button.
    expect(screen.queryByTestId("preset-baptism-failure")).toBeNull();
    expect(heard).toEqual(["focus:preset-baptism", "said:“Baptism” has been recorded."]);
    expect(mockServer.items).toMatchObject([{ slug: "baptism" }]);
  });

  it("a server that has no milestones yet: the page says so calmly, from its heading", async () => {
    await open();
    heard = [];
    mockServer.down = OLDER;
    await fireEvent.press(row("baptism"));
    expect(screen.getByTestId("milestones-unavailable")).toBeTruthy();
    expect(rows()).toEqual([]);
    await settle(2000);
    expect(heard).toEqual(["focus:screen-title", "said:Milestones aren't available yet."]);
  });

  it("goes on when the reader looks at another kind, and is there when they are back", async () => {
    await open();
    const arrive = slow();
    await fireEvent.press(row("baptism"));
    await choose("spiritual");
    await settle();
    heard = [];
    await arrive();
    expect(said()).toEqual(["“Baptism” has been recorded."]);
    expect(heard).toHaveLength(1);
    expect(rows()).toEqual(SPIRITUAL);
    expect(cards()).toEqual([]);
    await choose("sacrament");
    expect(row("baptism").props.accessibilityValue).toEqual({ text: "Already recorded" });
  });

  it("is still said when the reader has gone back to Profile, and the cursor stays there", async () => {
    const r = await open();
    const arrive = slow();
    await fireEvent.press(row("baptism"));
    await fireEvent.press(
      within(screen.getByTestId("screen-milestones")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await settle();
    heard = [];
    await arrive();
    await settle(2000);
    expect(heard).toEqual(["said:“Baptism” has been recorded."]);
  });
});

describe("the Terms & Conditions waiting to be accepted (403 agreement_required)", () => {
  const HELD =
    "This milestone is not recorded yet. Accept the current Terms & Conditions, and it will be recorded.";
  const accept = async () => {
    await fireEvent.press(await screen.findByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("agreement-submit"));
  };
  /** What that page says as it closes. */
  const ACCEPTED = expect.stringMatching(/^said:(Agreement accepted|You agreed to the .+)\.$/);

  it("they open over the page; accepted, the milestone is recorded without another press", async () => {
    const r = await open();
    heard = [];
    mockServer.agreed = false;
    // However long the answer takes.
    const arrive = slow();
    await fireEvent.press(row("confirmation"));
    await settle(5000);
    await arrive();
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await settle();
    // Why they are here is said after their heading.
    expect([...new Set(heard)]).toEqual(["focus:screen-title", `said:${HELD}`]);
    heard = [];
    await accept();
    await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
    await waitFor(() => expect(mockServer.items).toHaveLength(1));
    // Accepted, then sent, then said.
    await settle(2000);
    await settle(2000);
    // Back on the row that was pressed, which says it is recorded now.
    expect(heard).toEqual([
      "focus:preset-confirmation",
      ACCEPTED,
      "said:“Confirmation” has been recorded.",
    ]);
    expect(row("confirmation").props.accessibilityValue).toEqual({ text: "Already recorded" });
    expect(mockServer.items).toMatchObject([{ slug: "confirmation" }]);
    expect(screen.queryByTestId("preset-confirmation-failure")).toBeNull();
  });

  it("closed without accepting, the row says what it waits for and has the way back to them", async () => {
    const r = await open();
    mockServer.agreed = false;
    await fireEvent.press(row("baptism"));
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await settle();
    heard = [];
    await fireEvent.press(
      within(await screen.findByTestId("screen-agreement")).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
    await settle(2000);
    expect(heard).toEqual(["focus:preset-baptism"]);
    expect(mockServer.items).toEqual([]);
    expect(mockServer.asked.filter((a) => a.startsWith("POST"))).toHaveLength(1);
    const notice = screen.getByTestId("preset-baptism-failure");
    expect(notice).toHaveTextContent(`${HELD}Terms & Conditions`);

    // By the notice's own button, and accepted this time.
    await fireEvent.press(within(notice).getByRole("button", { name: "Terms & Conditions" }));
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    heard = [];
    await accept();
    await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
    // Accepted, then sent, then said.
    await settle(2000);
    await settle(2000);
    expect(mockServer.items).toMatchObject([{ slug: "baptism" }]);
    // The notice is gone with its button: the cursor is on the row it stood under.
    expect(heard.filter((h) => h.startsWith("focus:"))).toContain("focus:preset-baptism");
    expect(landedOn()).toBe("preset-baptism");
    expect(said().at(-1)).toBe("“Baptism” has been recorded.");
  });

  it("the page left before the answer came: they open there, and accepted it is recorded", async () => {
    const r = await open();
    mockServer.agreed = false;
    const arrive = slow();
    await fireEvent.press(row("matrimony"));
    await fireEvent.press(
      within(screen.getByTestId("screen-milestones")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    expect(screen.queryByTestId("screen-milestones")).toBeNull();
    await settle(2000);
    heard = [];
    await arrive();
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await settle();
    expect(said()).toEqual([HELD]);
    heard = [];
    await accept();
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await settle(2000);
    await settle(2000);
    expect(heard.filter((h) => h.startsWith("said:"))).toEqual([
      ACCEPTED,
      "said:“Matrimony” has been recorded.",
    ]);
    expect(mockServer.items).toMatchObject([{ slug: "matrimony" }]);
  });

  it("accepted later and elsewhere, as the app said: recorded then, once each", async () => {
    const r = await open();
    mockServer.agreed = false;
    for (const slug of ["baptism", "confirmation", "baptism"]) {
      await fireEvent.press(row(slug));
      if (r.getPathname() === "/account/agreement") {
        await settle();
        await fireEvent.press(
          within(screen.getByTestId("screen-agreement")).getByRole("button", { name: "Close" }),
        );
        await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
      }
      await settle(2000);
    }
    expect(mockServer.items).toEqual([]);
    await fireEvent.press(screen.getByTestId("tab-explore"));
    await settle(2000);
    heard = [];
    // On the website, or by the app's own page: the account is free again.
    mockServer.agreed = true;
    const before = mockServer.asked.length;
    await act(async () => useAccount.getState().setAgreementRequired(false));
    await settle(2000);
    await settle(2000);
    expect(mockServer.asked.slice(before).filter((a) => a.startsWith("POST"))).toHaveLength(2);
    expect([...said()].sort()).toEqual([
      "“Baptism” has been recorded.",
      "“Confirmation” has been recorded.",
    ]);
    expect(mockServer.items.map((m) => m.slug).sort()).toEqual(["baptism", "confirmation"]);
  });

  it("signed out instead: nothing of it is recorded, not for whoever comes next either", async () => {
    const r = await open();
    mockServer.agreed = false;
    await fireEvent.press(row("baptism"));
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await settle();
    await act(async () => useAccount.getState().clear());
    await settle(5000);

    // Another member, who has them to accept too, and records something else.
    await act(async () =>
      signedInForTests({
        id: "another-member",
        email: "marcus.bryan@example.com",
        firstName: "Marcus",
        lastName: "Bryan",
        emailVerified: true,
      }),
    );
    await act(async () => router.navigate("/profile/milestones" as never));
    await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
    await settle();
    expect(mockServer.items).toEqual([]);
    await fireEvent.press(row("confirmation"));
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await settle();
    await accept();
    await waitFor(() => expect(r.getPathname()).toBe("/profile/milestones"));
    await settle(2000);
    expect(mockServer.items.map((m) => m.slug)).toEqual(["confirmation"]);
  });

  it("removing never waits for them", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await open();
    mockServer.agreed = false;
    await fireEvent.press(screen.getByTestId("milestone-m1-remove"));
    await answerRemove();
    expect(mockServer.items).toEqual([]);
  });
});

describe("Remove", () => {
  it("asks first, in the website's words; Cancel leaves it", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await open();
    const remove = screen.getByTestId("milestone-m1-remove");
    expect(remove.props.accessibilityLabel).toBe("Remove “Baptism” from your milestones");
    await fireEvent.press(remove);
    const { title, body, buttons, options } = question();
    expect(title).toBe("Remove milestone");
    expect(body).toBe(translate("en", "site:profile.milestones.deleteBody", { name: "Baptism" }));
    expect(body).toContain("Baptism");
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Remove", "destructive"],
    ]);
    // Android's Back closes the question.
    expect(options.cancelable).toBe(true);
    await act(async () => buttons[0]!.onPress!());
    expect(mockServer.asked.some((a) => a.startsWith("DELETE"))).toBe(false);
    expect(cards()).toEqual(["Baptism"]);
  });

  it("then the next one has the cursor, and it is said; after the last, the heading", async () => {
    for (const [slug, title] of [
      ["baptism", "Baptism"],
      ["confirmation", "Confirmation"],
      ["matrimony", "Matrimony"],
    ] as const) {
      mockServer.add("sacrament", slug, title);
    }
    await open();
    expect(cards()).toEqual(["Matrimony", "Confirmation", "Baptism"]);
    const remove = async (id: string) => {
      heard = [];
      await fireEvent.press(screen.getByTestId(`milestone-${id}-remove`));
      await answerRemove();
      await settle(2000);
    };
    await remove("m2");
    expect(cards()).toEqual(["Matrimony", "Baptism"]);
    expect(heard).toEqual([
      "focus:milestone-m1-open",
      "said:“Confirmation” has been removed from your milestones.",
    ]);
    // The last one of the list: the one before it.
    await remove("m1");
    expect(landedOn()).toBe("milestone-m3-open");
    await remove("m3");
    expect(heard).toEqual([
      "focus:anchor-recorded",
      "said:“Matrimony” has been removed from your milestones. None recorded yet.",
    ]);
    expect(screen.getByTestId("milestones-none")).toBeTruthy();
    // Its row can be pressed again.
    expect(row("matrimony")).toBeEnabled();
    expect(row("matrimony").props.accessibilityValue?.text).toBeUndefined();
    expect(row("matrimony").props.accessibilityHint).toBe("Records this milestone.");
    expect(mockServer.items).toEqual([]);
  });

  it("is also an action of the card for the screen reader, and runs once", async () => {
    mockServer.add("personal", "personal-1", "My wedding");
    await open();
    await choose("personal");
    const card = screen.getByTestId("milestone-m1-open");
    expect(card.props.accessibilityActions).toEqual([{ name: "remove", label: "Remove" }]);
    await act(async () =>
      card.props.onAccessibilityAction({ nativeEvent: { actionName: "remove" } }),
    );
    const arrive = slow();
    const confirm = question().buttons[1]!.onPress!;
    await act(async () => {
      confirm();
      confirm();
    });
    // Under way the card says so, and offers nothing to press.
    const going = screen.getByTestId("milestone-m1-open");
    expect(going.props.accessibilityValue).toEqual({ text: "Removing…" });
    expect(going.props.accessibilityActions).toBeUndefined();
    expect(screen.queryByTestId("milestone-m1-remove")).toBeNull();
    await arrive();
    expect(mockServer.asked.filter((a) => a.startsWith("DELETE"))).toEqual([
      "DELETE /me/milestones/m1",
    ]);
    expect(cards()).toEqual([]);
  });

  it("for one from a finished goal it says that the goal stays completed", async () => {
    mockServer.add("personal", "goal-g1", "Pray the Rosary daily", { goalId: "g1" });
    await open();
    await choose("personal");
    await fireEvent.press(screen.getByTestId("milestone-m1-remove"));
    expect(question().body).toMatch(/\n\nThe goal it came from stays completed\.$/);
    expect(question().body).toContain("Pray the Rosary daily");
  });

  it("that did not work is said and shown under its card, and works the next time", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await open();
    heard = [];
    mockServer.down = BROKEN;
    await fireEvent.press(screen.getByTestId("milestone-m1-remove"));
    await answerRemove();
    const words = "Could not remove that milestone. Please try again.";
    expect(screen.getByTestId("milestone-m1-failure")).toHaveTextContent(`${words}Try again`);
    expect(cards()).toEqual(["Baptism"]);
    await settle(2000);
    // After the question has closed; the cursor stays on the card.
    expect(heard).toEqual([`said:${words}`]);
    mockServer.down = null;
    await fireEvent.press(screen.getByTestId("milestone-m1-remove"));
    await answerRemove();
    expect(cards()).toEqual([]);
  });

  it("Try again under the card removes it, without asking a second time", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    await open();
    mockServer.down = OFFLINE;
    await fireEvent.press(screen.getByTestId("milestone-m1-remove"));
    await answerRemove();
    await settle(2000);
    // What the account has is removed with the internet only, and the page says so.
    expect(said().at(-1)).toBe(translate("en", "noAnswer.nothingChanged"));
    expect(cards()).toEqual(["Confirmation", "Baptism"]);
    mockServer.down = null;
    heard = [];
    const arrive = slow();
    await fireEvent.press(screen.getByTestId("milestone-m1-retry"));
    expect(stands(screen.getByTestId("milestone-m1-retry"))).toMatchObject({ busy: true });
    await arrive();
    await settle(2000);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(cards()).toEqual(["Confirmation"]);
    expect(heard).toEqual([
      "focus:milestone-m2-open",
      "said:“Baptism” has been removed from your milestones.",
    ]);
  });

  it("goes on when the reader looks at another kind: said, and the cursor is left alone", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    await open();
    const arrive = slow();
    await fireEvent.press(screen.getByTestId("milestone-m1-remove"));
    await answerRemove();
    await choose("spiritual");
    await settle();
    heard = [];
    await arrive();
    await settle(2000);
    expect(heard).toEqual(["said:“Baptism” has been removed from your milestones."]);
  });
});

/**
 * Round 4: here no answer comes while the phone tells of its network (expo-network above): Via
 * Fidei is not answering, never "You're offline".
 */
describe("offline, and when the server is in trouble", () => {
  it("reads what was last there, says so, and is brought up to date with the internet", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await act(async () => refreshMilestones());
    goOffline();
    await open();
    expect(cards()).toEqual(["Baptism"]);
    expect(rows()).toEqual(SACRAMENTS);
    const words = translate("en", "noAnswer.showingSaved");
    expect(screen.getByTestId("load-problem")).toHaveTextContent(`${words}Try again`);
    // After the heading, which would cut it off.
    expect(heard).toEqual(["focus:screen-title", `said:${words}`]);
    mockServer.add("sacrament", "confirmation", "Confirmation");
    heard = [];
    await comeOnline();
    expect(cards()).toEqual(["Confirmation", "Baptism"]);
    expect(screen.queryByTestId("load-problem")).toBeNull();
    // Nobody pressed, and the reader may be anywhere among the cards: told, and left there.
    await settle(2000);
    expect(heard).toEqual(["said:This page is up to date now."]);
  });

  it("with nothing saved, it comes by itself as the internet is back: the toggle, then how many", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    goOffline();
    await open();
    heard = [];
    await comeOnline();
    await settle(2000);
    expect(cards()).toEqual(["Baptism"]);
    expect(heard).toEqual(["focus:milestones-kind-sacrament", "said:1 milestone recorded."]);
  });

  it("with nothing saved says why, each time Try again does not work, then what came", async () => {
    goOffline();
    await open();
    const words = translate("en", "noAnswer.nothingSaved");
    expect(screen.getByTestId("load-problem")).toHaveTextContent(`${words}Try again`);
    expect(heard).toEqual(["focus:screen-title", `said:${words}`]);
    // They can be recorded all the same; what is recorded already is not known.
    expect(rows()).toEqual(SACRAMENTS);
    expect(screen.queryByTestId("milestones-none")).toBeNull();
    await fireEvent.press(screen.getByTestId("load-retry"));
    expect(said()).toEqual([words, words]);
    // Another kind is as unknown: the notice is the answer to the switch.
    heard = [];
    await choose("spiritual");
    await settle(2000);
    expect(heard).toEqual([`said:${words}`]);
    // The server answers again, but badly.
    heard = [];
    mockServer.down = BROKEN;
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle(2000);
    expect(heard).toEqual([`said:${translate("en", "error.notLoaded")}`]);
    heard = [];
    mockServer.down = null;
    mockServer.add("spiritual", "retreat", "Spiritual Retreat");
    await fireEvent.press(screen.getByTestId("load-retry"));
    expect(screen.queryByTestId("load-retry")).toBeNull();
    await settle(2000);
    // Try again is gone: on to the toggle, then how many there are.
    expect(heard).toEqual(["focus:milestones-kind-spiritual", "said:1 milestone recorded."]);
  });

  it("with a copy and a server in trouble keeps the copy, and Try again answers in words", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await act(async () => refreshMilestones());
    mockServer.down = BROKEN;
    await open();
    expect(cards()).toEqual(["Baptism"]);
    expect(screen.getByTestId("load-problem")).toHaveTextContent(
      /^This page could not be updated because of a problem on our side\./,
    );
    expect(said()).toEqual([translate("en", "error.notUpdated")]);
    // Offline by now: said once, and Try again stays under the cursor.
    heard = [];
    goOffline();
    await fireEvent.press(screen.getByTestId("load-retry"));
    await settle(2000);
    expect(heard).toEqual([`said:${translate("en", "noAnswer.showingSaved")}`]);
    expect(screen.getByTestId("load-retry")).toBeTruthy();
    await comeOnline();
    expect(screen.queryByTestId("load-problem")).toBeNull();
  });

  it("an older server: no toggle and nothing to press, and it asks again when shown again", async () => {
    mockServer.down = OLDER;
    const r = await open();
    const page = screen.getByTestId("screen-milestones");
    expect(
      within(page)
        .getAllByRole(/^(button|radio|header)$/)
        .map((n) => n.props.accessibilityLabel),
    ).toEqual(["Back", "Milestones"]);
    expect(within(page).getByText("Milestones aren't available yet.")).toBeTruthy();
    expect(heard).toEqual(["focus:screen-title", "said:Milestones aren't available yet."]);
    // Updated meanwhile: there the next time the page is shown.
    mockServer.down = null;
    await fireEvent.press(within(page).getByTestId("header-back"));
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await settle();
    await fireEvent.press(screen.getByTestId("profile-milestones"));
    await settle();
    expect(rows()).toEqual(SACRAMENTS);
  });

  it("asks again when the app comes back to the front, and not while it is away", async () => {
    const listen = jest.spyOn(AppState, "addEventListener");
    await open();
    const asked = () => mockServer.asked.length;
    const before = asked();
    const change = (state: string) =>
      act(async () => {
        for (const [event, fn] of listen.mock.calls) {
          if (event === "change") (fn as (s: string) => void)(state);
        }
      });
    await change("background");
    expect(asked()).toBe(before);
    await change("active");
    expect(asked()).toBeGreaterThan(before);
  });
});

describe("a finished goal's milestone", () => {
  it("is on the open page without a refresh, and there when the page opens", async () => {
    const r = await open();
    await choose("personal");
    expect(cards()).toEqual([]);
    mockServer.add("personal", "goal-g1", "Pray the Rosary daily", { goalId: "g1" });
    await act(async () => milestonesChanged());
    expect(cards()).toEqual(["Pray the Rosary daily"]);
    // Finished on the Goals page: kept at once, so the page has it as it opens.
    await fireEvent.press(
      within(screen.getByTestId("screen-milestones")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    mockServer.add("personal", "goal-g2", "Go to confession", { goalId: "g2" });
    await act(async () => milestonesChanged());
    expect(useMilestones.getState().items.map((m) => m.slug)).toEqual(["goal-g2", "goal-g1"]);
  });

  it("?kind=personal opens the personal ones", async () => {
    mockServer.add("personal", "goal-g1", "Pray the Rosary daily", { goalId: "g1" });
    await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.navigate("/profile/milestones?kind=personal" as never));
    expect(await screen.findByTestId("milestone-add")).toBeTruthy();
    expect(cards()).toEqual(["Pray the Rosary daily"]);
    await choose("sacrament");
    expect(rows()).toEqual(SACRAMENTS);
  });
});

describe("the phone's clock", () => {
  it("set back while the page is open, never keeps the page silent", async () => {
    await open();
    heard = [];
    jest.setSystemTime(Date.now() - 3 * 60 * 60 * 1000);
    await choose("spiritual");
    await settle();
    expect(said()).toEqual(["None recorded yet."]);
    await fireEvent.press(row("retreat"));
    await settle();
    expect(said().at(-1)).toBe("“Spiritual Retreat” has been recorded.");
  });
});

describe("large text, long words, tablets", () => {
  const direction = () =>
    StyleSheet.flatten(screen.getByTestId("milestones-kind").props.style).flexDirection;

  it("the three kinds stand one under another where a word would break", async () => {
    device("ios", 320, 693, 1.1);
    await act(async () => useSettings.setState({ locale: "fr" }));
    await open();
    const word = translate("fr", "milestones.personal");
    const choice = within(screen.getByTestId("milestones-kind-personal")).getByText(word);
    expect(direction()).toBe("row");
    const lines = (...texts: string[]) => ({
      nativeEvent: { lines: texts.map((text) => ({ text })) },
    });
    await fireEvent(choice, "textLayout", lines(word));
    expect(direction()).toBe("row");
    await fireEvent(choice, "textLayout", lines(word.slice(0, 9), word.slice(9)));
    expect(direction()).toBe("column");
    // Still the same three choices, the same one chosen.
    expect(choicesIn(screen)).toHaveLength(3);
    expect(screen.getByTestId("milestones-kind-sacrament")).toBeSelected();
  });

  it.each([
    ["an iPhone", "ios", 402, 874, 3.12, 402],
    ["an iPad", "ios", 1032, 1376, 3.12, 736],
    ["an Android tablet", "android", 1280, 800, 2, 736],
  ] as const)(
    "%s at the largest text: one centred column, whole words, nothing cut",
    async (_name, os, width, height, fontScale, column) => {
      device(os, width, height, fontScale);
      mockServer.add("sacrament", "baptism", "Baptism");
      mockServer.add("personal", "personal-1", "My wedding", { description: "At Saint Rita" });
      await open();
      const page = screen.getByTestId("screen-milestones");
      await act(async () => {
        page.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
      });
      type Node = { type?: unknown; props: Record<string, unknown>; children?: unknown[] };
      const all = (n: Node): Node[] => [
        n,
        ...(n.children ?? []).flatMap((c) => (typeof c === "object" && c ? all(c as Node) : [])),
      ];
      const scroller = all(page as unknown as Node).find((n) => n.type === "RCTScrollView")!;
      expect(StyleSheet.flatten(scroller.props.contentContainerStyle as never)).toMatchObject({
        width: column,
        marginLeft: (width - column) / 2,
      });
      expect(direction()).toBe("column");
      for (const kind of ["sacrament", "personal"] as const) {
        await choose(kind);
        for (const n of all(scroller)) {
          if (n.type !== "Text") continue;
          const words = (n.children ?? []).filter((c) => typeof c === "string").join("");
          expect([words, n.props.numberOfLines]).toEqual([words, undefined]);
        }
      }
      expect(within(scroller as never).getByText("At Saint Rita")).toBeTruthy();
    },
  );
});
