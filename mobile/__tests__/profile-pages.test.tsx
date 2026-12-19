/**
 * The pages under Profile (1.4, design D1, D2, D4 and its routes): each opens inside the tab,
 * slides in from the right (with Reduce Motion it cross-fades), draws its heading, where the
 * screen reader lands, keeps the tab bar, and goes back with the arrow at the top left, the
 * iPhone's edge swipe, VoiceOver's escape and Android's Back, the cursor on the row that was
 * pressed. What a page holds is tested with the page.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import type { ReactElement } from "react";
import {
  AccessibilityInfo,
  Alert,
  BackHandler,
  Dimensions,
  Linking,
  Platform,
  StyleSheet,
  type AlertButton,
} from "react-native";

import { clearAccountDataHere, signOut } from "@/account";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import { stands } from "./support/reader";

const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
  photoUrl: null,
};

/** The Agreement as the server sends it: an opening and three Parts. */
const DOC = {
  version: "2026-12-12",
  effectiveDate: "2026-12-12",
  sha256: "a".repeat(64),
  locale: "en",
  title: "Via Fidei Agreement",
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
    "The opening.",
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
};

const mockApi = {
  agreement: async () => DOC,
  agreementCheck: async () => ({ doc: DOC, state: "live" }),
  savedAgreement: async () => null,
  me: async () => null,
  logout: jest.fn(async () => undefined),
  changePassword: jest.fn(async () => undefined),
  updateName: jest.fn(async (firstName: string, lastName: string) => ({
    user: { ...EMMA, firstName, lastName },
  })),
};
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => mockApi,
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };
/** The pages in the Profile tab's stack. */
function profileStack(r: { getRouterState: () => unknown }): string[] {
  const find = (s: NavState | undefined): string[] | null => {
    for (const route of s?.routes ?? []) {
      if (route.name === "(profile)") return (route.state?.routes ?? []).map((x) => x.name);
      const hit = find(route.state);
      if (hit) return hit;
    }
    return null;
  };
  return find(r.getRouterState() as NavState) ?? [];
}
/** The pages in the root stack (the landing, the tabs, a page over them). */
function rootStack(r: { getRouterState: () => unknown }): string[] {
  const root = r.getRouterState() as NavState;
  return (root.routes[0]?.state?.routes ?? []).map((x) => x.name);
}

/** The native screens a page stands in, its own first, the root stack's last (a modal is its
 *  own kind of native screen on iOS). */
function nativeScreens(testID: string): Record<string, unknown>[] {
  type Node = { type: unknown; props: Record<string, unknown>; parent: Node | null };
  const screens: Record<string, unknown>[] = [];
  let node: Node | null = screen.getByTestId(testID) as unknown as Node;
  while (node) {
    if (node.type === "RNSScreen" || node.type === "RNSModalScreen") screens.push(node.props);
    node = node.parent;
  }
  return screens;
}
/** How a page arrives, and whether the edge swipe goes back. */
const nativeScreen = (testID: string) => nativeScreens(testID)[0]!;

/** Where the screen reader is put (by test id) and what is said, in order. */
let heard: string[] = [];
const landedOn = () => heard.filter((h) => h.startsWith("focus:")).at(-1);
/** Android's Back: the handlers registered last answer first, as BackHandler does. */
let backHandlers: (() => boolean | null | undefined)[] = [];
async function pressAndroidBack() {
  await act(async () => {
    for (let i = backHandlers.length - 1; i >= 0; i--) if (backHandlers[i]!()) return;
  });
}

// Whole journeys through the app: more than the default 5 s on a busy machine.
jest.setTimeout(30_000);

beforeEach(async () => {
  heard = [];
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
  backHandlers = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    const h = handler as () => boolean | null | undefined;
    backHandlers.push(h);
    return {
      remove: () => {
        backHandlers = backHandlers.filter((x) => x !== h);
      },
    };
  });
  await act(async () => {
    useSettings.setState({ locale: null, appearance: "light" });
    signedInForTests(EMMA);
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});

/** Lets a page's focus move happen (450 ms after it appears; renderRouter's clock is fake). */
const settle = (ms = 520) => act(async () => jest.advanceTimersByTime(ms));

async function openProfile() {
  const r = await renderRouter(APP, { initialUrl: "/profile" });
  await screen.findByTestId("profile-name");
  await settle();
  return r;
}

type Page = {
  /** The rows pressed from Profile to get there, by test id. */
  rows: string[];
  path: string;
  testID: string;
  heading: string;
  /** Its stack, Profile first. */
  stack: string[];
  /** What the member must be for the row to open it. */
  member?: Partial<typeof EMMA>;
};
const PAGES: Page[] = [
  {
    rows: ["profile-goals"],
    path: "/profile/goals",
    testID: "screen-goals",
    heading: "Goals",
    stack: ["profile", "profile/goals/index"],
  },
  {
    rows: ["profile-milestones"],
    path: "/profile/milestones",
    testID: "screen-milestones",
    heading: "Milestones",
    stack: ["profile", "profile/milestones/index"],
  },
  {
    rows: ["profile-settings"],
    path: "/profile/settings",
    testID: "screen-profile-settings",
    heading: "Profile settings",
    stack: ["profile", "profile/settings/index"],
  },
  {
    rows: ["profile-account"],
    path: "/profile/account",
    testID: "screen-profile-account",
    heading: "Account management",
    stack: ["profile", "profile/account/index"],
  },
  {
    rows: ["profile-settings", "name-row"],
    path: "/profile/settings/name",
    testID: "screen-name",
    heading: "Name",
    stack: ["profile", "profile/settings/index", "profile/settings/name"],
  },
  {
    rows: ["profile-settings", "password-row"],
    path: "/profile/settings/password",
    testID: "screen-password",
    heading: "Change password",
    stack: ["profile", "profile/settings/index", "profile/settings/password"],
  },
  {
    rows: ["profile-account", "account-privacy"],
    path: "/profile/account/privacy",
    testID: "screen-privacy",
    heading: "Privacy Policy",
    stack: ["profile", "profile/account/index", "profile/account/privacy"],
  },
  {
    rows: ["profile-account", "account-terms"],
    path: "/profile/account/terms",
    testID: "screen-terms",
    heading: "Terms & Conditions",
    stack: ["profile", "profile/account/index", "profile/account/terms"],
  },
  {
    rows: ["profile-settings", "email-row"],
    path: "/profile/settings/email",
    testID: "screen-verify-email",
    heading: "Verify email",
    stack: ["profile", "profile/settings/index", "profile/settings/email"],
    member: { emailVerified: false },
  },
  {
    // 1.5: the website's sources, as Explore opens them, in the Profile tab's own stack.
    rows: ["profile-sources"],
    path: "/sources",
    testID: "screen-sources",
    heading: "Sources",
    stack: ["profile", "sources/index"],
  },
];

/** Presses the rows that lead to a page, as a member does, one page at a time. */
async function openPage(r: { getPathname: () => string }, page: Page) {
  if (page.member) {
    await act(async () => useAccount.getState().setUser({ ...EMMA, ...page.member }));
  }
  for (const row of page.rows) {
    await fireEvent.press(await screen.findByTestId(row));
    await settle();
  }
  await waitFor(() => expect(r.getPathname()).toBe(page.path));
  return screen.findByTestId(page.testID);
}
/** The page under it, and the test id of the row that was pressed there. */
const under = (page: Page) => ({
  // Profile itself, under a page of another section that it opens (/sources).
  path: page.path.split("/").slice(0, -1).join("/") || "/profile",
  row: `focus:${page.rows.at(-1)}`,
});

describe("every page a row opens", () => {
  it.each(PAGES.map((p) => [p.path, p] as const))(
    "%s slides in inside the tab, names itself, and Back returns to the row",
    async (_path, page) => {
      const browser = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
      const r = await openProfile();
      heard = [];
      const opened = await openPage(r, page);
      // In the Profile tab's own stack, over the page it was opened from; nothing over the tabs.
      expect(profileStack(r)).toEqual(page.stack);
      expect(rootStack(r)).toEqual(["(tabs)"]);
      // A pushed page: from the right, across the whole width, and the edge swipe goes back.
      expect(nativeScreen(page.testID)).toMatchObject({
        stackAnimation: "slide_from_right",
        stackPresentation: "push",
        gestureEnabled: true,
      });
      // The tab bar stays.
      expect(screen.getByTestId("native-tabs").props.tabBarHidden).toBe(false);
      // Named by its heading, where the screen reader lands.
      expect(within(opened).getByTestId("screen-title").props).toMatchObject({
        accessibilityRole: "header",
        accessibilityLabel: page.heading,
      });
      expect(landedOn()).toBe("focus:screen-title");
      // Back at the top left, the first control of the page; never Close.
      const controls = within(opened).getAllByRole("button");
      expect(controls[0]!.props).toMatchObject({
        testID: "header-back",
        accessibilityLabel: "Back",
      });
      expect(within(opened).queryByRole("button", { name: "Close" })).toBeNull();
      // The app's own page, never the website's.
      expect(browser).not.toHaveBeenCalled();

      heard = [];
      await fireEvent.press(within(opened).getByTestId("header-back"));
      await waitFor(() => expect(r.getPathname()).toBe(under(page).path));
      await settle();
      expect(landedOn()).toBe(under(page).row);
      expect(profileStack(r)).toEqual(page.stack.slice(0, -1));
    },
  );

  it.each(PAGES.map((p) => [p.path, p] as const))(
    "%s: VoiceOver's escape and Android's Back do the same",
    async (_path, page) => {
      const r = await openProfile();
      const opened = await openPage(r, page);
      heard = [];
      const escape = opened.props.onAccessibilityEscape as () => void;
      await act(async () => escape());
      await waitFor(() => expect(r.getPathname()).toBe(under(page).path));
      await settle();
      expect(landedOn()).toBe(under(page).row);
      // In again by its own row, and out with Android's Back.
      await fireEvent.press(screen.getByTestId(page.rows.at(-1)!));
      await waitFor(() => expect(r.getPathname()).toBe(page.path));
      await settle();
      heard = [];
      await pressAndroidBack();
      await waitFor(() => expect(r.getPathname()).toBe(under(page).path));
      await settle();
      expect(landedOn()).toBe(under(page).row);
    },
  );

  it("with Reduce Motion nothing slides: each page cross-fades, and goes back the same way", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const r = await openProfile();
    for (const page of PAGES) {
      await openPage(r, page);
      expect(nativeScreen(page.testID).stackAnimation).toBe("fade");
      // Back out, one page at a time.
      while (r.getPathname() !== "/profile") {
        await fireEvent.press(
          within(screen.getByTestId(currentPage(r))).getByTestId("header-back"),
        );
        await settle();
      }
      expect(landedOn()).toBe(`focus:${page.rows[0]}`);
    }
  });
});

/** The test id of the page in front. */
function currentPage(r: { getPathname: () => string }): string {
  return PAGES.find((p) => p.path === r.getPathname())!.testID;
}

describe("the pages the goals and milestones lists will open", () => {
  it.each([
    ["/profile/goals/new", "screen-goal-new", "New goal", "profile/goals/new"],
    ["/profile/goals/g1", "screen-goal", "Goals", "profile/goals/[id]/index"],
    ["/profile/goals/g1/edit", "screen-goal-edit", "Edit goal", "profile/goals/[id]/edit"],
    [
      "/profile/milestones/new",
      "screen-milestone-new",
      "Add personal milestone",
      "profile/milestones/new",
    ],
  ])("%s is a page of the tab with a heading and Back", async (url, testID, heading, name) => {
    const r = await openProfile();
    await act(async () => router.push(url as never));
    await waitFor(() => expect(r.getPathname()).toBe(url));
    await settle();
    const page = await screen.findByTestId(testID);
    expect(profileStack(r)).toEqual(["profile", name]);
    expect(within(page).getByRole("header", { name: heading })).toBeTruthy();
    expect(landedOn()).toBe("focus:screen-title");
    await fireEvent.press(within(page).getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
  });
});

describe("Account management (D4)", () => {
  it("three centred rows in the owner's order: Delete account in red, Privacy Policy, Terms & Conditions", async () => {
    const r = await openProfile();
    const page = await openPage(r, PAGES[3]!);
    const rows = ["account-delete", "account-privacy", "account-terms"].map((id) =>
      within(page).getByTestId(id),
    );
    expect(rows.map((row) => [row.props.accessibilityRole, row.props.accessibilityLabel])).toEqual([
      ["button", "Delete account"],
      ["link", "Privacy Policy"],
      ["link", "Terms & Conditions"],
    ]);
    // Nothing else on the page but its heading and Back, and in that order.
    const drawn = within(page)
      .getAllByRole(/^(button|link|header)$/)
      .map((e) => e.props.accessibilityLabel as string);
    expect(drawn).toEqual([
      "Back",
      "Account management",
      "Delete account",
      "Privacy Policy",
      "Terms & Conditions",
    ]);
    const colorOf = (i: number, word: string) =>
      StyleSheet.flatten(within(rows[i]!).getByText(word).props.style).color;
    expect(colorOf(0, "Delete account")).not.toBe(colorOf(1, "Privacy Policy"));
    expect(colorOf(1, "Privacy Policy")).toBe(colorOf(2, "Terms & Conditions"));
  });

  it("Delete account asks first; its page opens in the tab, and Back or Keep my account returns to the row, however long the question stood", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const r = await openProfile();
    await openPage(r, PAGES[3]!);
    for (const leave of ["header-back", "delete-keep"]) {
      alert.mockClear();
      await fireEvent.press(screen.getByTestId("account-delete"));
      expect(alert.mock.calls[0]![0]).toBe("Delete your account?");
      const [cancel, confirm] = alert.mock.calls[0]![2] as AlertButton[];
      // Pressed twice, it is asked once.
      await fireEvent.press(screen.getByTestId("account-delete"));
      expect(alert).toHaveBeenCalledTimes(1);
      // Cancel: nothing happens, and it can be asked again.
      expect(cancel!.style).toBe("cancel");
      await act(async () => cancel!.onPress?.());
      expect(r.getPathname()).toBe("/profile/account");
      await fireEvent.press(screen.getByTestId("account-delete"));
      expect(alert).toHaveBeenCalledTimes(2);
      // Read slowly, then Delete.
      await settle(20_000);
      heard = [];
      await act(async () => confirm!.onPress?.());
      await waitFor(() => expect(r.getPathname()).toBe("/profile/account/delete"));
      const page = await screen.findByTestId("screen-delete-account");
      expect(profileStack(r)).toEqual([
        "profile",
        "profile/account/index",
        "profile/account/delete",
      ]);
      expect(nativeScreen("screen-delete-account")).toMatchObject({
        stackAnimation: "slide_from_right",
        stackPresentation: "push",
        gestureEnabled: true,
      });
      expect(within(page).queryByRole("button", { name: "Close" })).toBeNull();
      await settle();
      // It opens in the password field (its heading is the next thing above).
      expect(landedOn()).toBe("focus:delete-password");
      heard = [];
      await fireEvent.press(within(page).getByTestId(leave));
      await waitFor(() => expect(r.getPathname()).toBe("/profile/account"));
      await settle();
      expect(landedOn()).toBe("focus:account-delete");
    }
  });

  it("Privacy Policy is Part 2 alone; Terms & Conditions is the opening and the other Parts, Giving folded", async () => {
    const r = await openProfile();
    const privacy = await openPage(r, PAGES[6]!);
    expect(await within(privacy).findByText("What is kept.")).toBeTruthy();
    expect(within(privacy).queryByText("The opening.")).toBeNull();
    expect(within(privacy).queryByText("The terms.")).toBeNull();
    expect(within(privacy).queryByTestId("agreement-part-giving")).toBeNull();
    await fireEvent.press(within(privacy).getByTestId("header-back"));
    await waitFor(() => expect(r.getPathname()).toBe("/profile/account"));
    await settle();
    await fireEvent.press(screen.getByTestId("account-terms"));
    const terms = await screen.findByTestId("screen-terms");
    expect(await within(terms).findByText("The opening.")).toBeTruthy();
    expect(within(terms).getByText("The terms.")).toBeTruthy();
    expect(within(terms).queryByText("What is kept.")).toBeNull();
    expect(stands(within(terms).getByTestId("agreement-part-giving"))).toEqual({ expanded: false });
    expect(within(terms).queryByText("A gift is a voluntary payment.")).toBeNull();
  });
});

describe("Name and Change password in the tab (D3)", () => {
  it("a saved name goes back to Profile settings, the cursor on the row, which says the new name; then Saved is said", async () => {
    const r = await openProfile();
    const page = await openPage(r, PAGES[4]!);
    heard = [];
    await fireEvent.changeText(within(page).getByTestId("name-first"), "Anna");
    await act(async () => fireEvent.press(within(page).getByTestId("name-save")));
    expect(mockApi.updateName).toHaveBeenCalledWith("Anna", "Dawson");
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    expect(screen.getByTestId("name-row").props.accessibilityLabel).toBe("Name, Anna Dawson");
    await settle(900);
    expect(heard.slice(-2)).toEqual(["focus:name-row", "said:Saved"]);
    // And Profile itself is named by it.
    await fireEvent.press(
      within(screen.getByTestId("screen-profile-settings")).getByTestId("header-back"),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    expect(screen.getByTestId("profile-name").props.accessibilityLabel).toBe("Anna Dawson");
  });

  it("a changed password goes back to its row, and is said", async () => {
    const r = await openProfile();
    const page = await openPage(r, PAGES[5]!);
    heard = [];
    for (const [id, text] of [
      ["password-current", "Aa1!aaaaaaaa"],
      ["password-new", "Bb2!bbbbbbbb"],
      ["password-again", "Bb2!bbbbbbbb"],
    ] as const) {
      await fireEvent.changeText(within(page).getByTestId(id), text);
    }
    await act(async () => fireEvent.press(within(page).getByTestId("password-submit")));
    expect(mockApi.changePassword).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    await settle(900);
    expect(heard.at(-2)).toBe("focus:password-row");
    expect(heard.at(-1)).toMatch(/^said:/);
  });

  it("Delete account as the Agreement's page opens it stands over the tabs, with Close", async () => {
    const r = await openProfile();
    await act(async () => router.push("/account/delete"));
    await waitFor(() => expect(r.getPathname()).toBe("/account/delete"));
    const page = await screen.findByTestId("screen-delete-account");
    // The account group's own stack is one modal over the tabs.
    expect(nativeScreens("screen-delete-account").at(-1)!.stackPresentation).toBe("modal");
    await fireEvent.press(within(page).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    expect(profileStack(r)).toEqual(["profile"]);
  });
});

describe("signed out while one of these pages is open", () => {
  it.each(PAGES.map((p) => [p.path, p] as const))(
    "%s: the landing takes over, and nothing of it is left",
    async (_path, page) => {
      const r = await openProfile();
      await openPage(r, page);
      // The server ends the session, or Log out of every device on another phone.
      await act(async () => {
        await signOut();
      });
      await waitFor(() => expect(r.getPathname()).toBe("/landing"));
      expect(rootStack(r)).toEqual(["landing"]);
      expect(screen.queryByTestId(page.testID)).toBeNull();
      expect(useAccount.getState().user).toBeNull();
    },
  );

  /**
   * What a page draws, part by part. Drawn here without the sign-in wall, a page stays after
   * the login has ended: this is what the eye and the screen reader meet in the moment before
   * the landing has taken over.
   */
  const DRAWN = [
    "profile",
    // The Profile tab's own pages (Sources is Explore's too, and asks the website for all it has).
    ...PAGES.filter((p) => p.path.startsWith("/profile/")).map((p) => p.stack.at(-1)!),
    "profile/account/delete",
  ];
  type Drawn = { type: string; props: Record<string, unknown>; children: unknown[] | null };
  const parts = (node: unknown): string[] => {
    if (Array.isArray(node)) return node.flatMap(parts);
    if (typeof node === "string") return [node];
    if (!node) return [];
    const { type, props, children } = node as Drawn;
    const { testID, accessibilityRole, accessibilityLabel, accessibilityState, value } = props;
    return [
      `${type} ${JSON.stringify({ testID, accessibilityRole, accessibilityLabel, accessibilityState, value })}`,
      ...parts(children),
    ];
  };
  const drawn = () => parts(screen.toJSON());
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const routes = require("expo-router/build/testing-library/require-context-ponyfill").default(
    APP,
  ) as (key: string) => { default: () => ReactElement };

  it.each(
    DRAWN.flatMap((page) => [
      [page, "Log out, or the server ended the login", () => signOut()] as const,
      [page, "the account was deleted", () => clearAccountDataHere()] as const,
    ]),
  )("%s, when %s: nothing on it changes before the landing is there", async (file, _how, leave) => {
    await act(async () =>
      useAccount.setState({
        user: { ...EMMA, emailVerified: file !== "profile/settings/email" },
        agreementRequired: file === "profile/settings/index",
      }),
    );
    await renderRouter(
      { page: routes(`./(tabs)/(profile)/${file}.tsx`).default },
      { initialUrl: "/page" },
    );
    await settle(1000);
    const before = drawn();
    expect(before.length).toBeGreaterThan(10);
    await act(async () => {
      await leave();
    });
    expect(useAccount.getState().user).toBeNull();
    expect(drawn()).toEqual(before);
    await settle(1000);
    expect(drawn()).toEqual(before);
    await act(async () => useAccount.setState({ agreementRequired: false }));
  });
});

describe("tablets and large text", () => {
  it.each([
    ["an iPad", "ios", 1032, 3.12],
    ["an Android tablet", "android", 1280, 2],
  ] as const)(
    "%s at the largest text: Profile and Account management stay in the page's centred column, whole words",
    async (_name, os, width, fontScale) => {
      const was = Platform.OS;
      const before = Dimensions.get("window");
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      const window = { width, height: 1366, scale: 2, fontScale };
      Dimensions.set({ window, screen: window });
      type Node = { type?: unknown; props: Record<string, unknown>; children?: unknown[] };
      const scrollerIn = (n: Node): Node | null => {
        if (n.type === "RCTScrollView") return n;
        for (const c of n.children ?? []) {
          const hit = typeof c === "object" && c ? scrollerIn(c as Node) : null;
          if (hit) return hit;
        }
        return null;
      };
      const expectCentred = async (testID: string, rows: string[]) => {
        const page = screen.getByTestId(testID);
        await act(async () => {
          page.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 1366 } } });
        });
        // The website's 736 pt column, centred in the window.
        const column = StyleSheet.flatten(
          scrollerIn(page as unknown as Node)!.props.contentContainerStyle as never,
        ) as { width?: number; marginLeft?: number };
        expect(column.width).toBe(736);
        expect(column.marginLeft).toBe((width - 736) / 2);
        for (const id of rows) {
          const row = within(page).getByTestId(id);
          const word = within(row).getByText(row.props.accessibilityLabel as string);
          expect(StyleSheet.flatten(word.props.style).textAlign).toBe("center");
          expect(word.props.numberOfLines).toBeUndefined();
        }
      };
      try {
        const r = await openProfile();
        await expectCentred("screen-profile", [
          "profile-goals",
          "profile-milestones",
          "profile-settings",
          "profile-account",
          "profile-sources",
          "account-sign-out",
        ]);
        await openPage(r, PAGES[3]!);
        await expectCentred("screen-profile-account", [
          "account-delete",
          "account-privacy",
          "account-terms",
        ]);
      } finally {
        Object.defineProperty(Platform, "OS", { value: was, configurable: true });
        Dimensions.set({ window: before, screen: before });
      }
    },
  );
});
