/**
 * Milestones › Add personal milestone (1.4, design D5): the title and the description on a page
 * of their own. Saved, the page closes and the milestone is in the list, also without internet
 * (milestone-waits.test.tsx has more of that); whatever goes wrong on the way is said and shown,
 * every word stays, and one milestone is recorded however often it is sent. Words not saved yet
 * are there the next time, and leave the phone with the account.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import { AccessibilityInfo, Dimensions, Keyboard, Platform, StyleSheet } from "react-native";

import { signOut } from "@/account";
import { resetAgreementPrompt } from "@/account/agreementPrompt";
import type { ApiError } from "@/api/errors";
import { SUPPORTED_LOCALES, translate, type MessageKey } from "@/i18n";
import { resetMilestonesForTests } from "@/milestones/actions";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetMilestones, NEW_MILESTONE, useMilestones } from "@/store/milestones";
import { useSettings } from "@/store/settings";
import { syncNow } from "@/sync/account";
import { BROKEN, MilestonesServer, OFFLINE, OLDER, TOO_MANY } from "./milestonesServer";
import { stands } from "./support/reader";
import { SAVED_NO_ANSWER } from "./support/waits";

let mockServer: MilestonesServer;
jest.mock("@/api/index", () => jest.requireActual("./milestonesServer").apiOf(() => mockServer));

const APP = path.join(__dirname, "..", "app");
/** The signed-in member of signedInForTests(). */
const ME = "test-member";

/** Where the screen reader is put (by test id) and what is said, in order. */
let heard: string[] = [];
const said = () => heard.filter((h) => h.startsWith("said:")).map((h) => h.slice(5));
const usual = Dimensions.get("window");

jest.setTimeout(30_000);

beforeEach(async () => {
  mockServer = new MilestonesServer();
  heard = [];
  const phone = { width: 402, height: 874, scale: 3, fontScale: 1 };
  Dimensions.set({ window: phone, screen: phone });
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
    const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
    if (type === "focus" && id) heard.push(`focus:${id}`);
  });
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation((text) => void heard.push(`said:${text}`));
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
    Dimensions.set({ window: usual, screen: usual });
    forgetMilestones();
    useSettings.setState({ locale: null });
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
});

/** Lets the clock run (renderRouter's is fake): focus moves and what is said after them. */
const settle = (ms = 1000) => act(async () => jest.advanceTimersByTime(ms));
type App = Awaited<ReturnType<typeof renderRouter>>;
const at = (r: App, pathname: string) =>
  waitFor(() =>
    expect((r as unknown as { getPathname: () => string }).getPathname()).toBe(pathname),
  );
const LIST = "/profile/milestones";
const FORM = "/profile/milestones/new";

/** Opens Milestones › Personal. */
async function openList(): Promise<App> {
  const r = await renderRouter(APP, { initialUrl: "/profile" });
  await fireEvent.press(await screen.findByTestId("profile-milestones"));
  await at(r, LIST);
  await fireEvent.press(screen.getByTestId("milestones-kind-personal"));
  await settle();
  return r;
}
async function openForm(r: App) {
  heard = [];
  await fireEvent.press(screen.getByTestId("milestone-add"));
  await at(r, FORM);
  await settle();
}
/** Opens the page from the list, as a member does. */
async function open(): Promise<App> {
  const r = await openList();
  await openForm(r);
  return r;
}
const form = () => screen.getByTestId("screen-milestone-new");
const goBack = () => fireEvent.press(within(form()).getByTestId("header-back"));

const field = (which: "title" | "description") => screen.getByTestId(`milestone-${which}`);
const type = async (title: string, description?: string) => {
  await fireEvent.changeText(field("title"), title);
  if (description !== undefined) await fireEvent.changeText(field("description"), description);
};
const pressSave = () => fireEvent.press(screen.getByTestId("milestone-save"));
const posts = () => mockServer.asked.filter((a) => a.startsWith("POST")).length;
/** What a new one's form has that was not saved. */
const draft = () => useMilestones.getState().drafts[NEW_MILESTONE] ?? null;
const waiting = () => useMilestones.getState().waiting;
/** The personal ones in the list, as they are spoken. */
const cards = () =>
  screen
    .queryAllByTestId(/^milestone-(m\d+|personal-[\w-]+)-open$/)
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

describe("the page", () => {
  it("is named, and has a title, a description and Save", async () => {
    await open();
    expect(heard).toEqual(["focus:screen-title"]);
    expect(within(form()).getByRole("header", { name: "Add personal milestone" })).toBeTruthy();
    expect(field("title").props.accessibilityLabel).toBe("Title");
    expect(field("description").props).toMatchObject({
      accessibilityLabel: "Description (optional)",
      multiline: true,
    });
    const controls = within(form()).getAllByRole("button");
    expect(controls.map((c) => c.props.accessibilityLabel)).toEqual(["Back", "Save"]);
    expect(StyleSheet.flatten(controls[1]!.props.style).minHeight).toBeGreaterThanOrEqual(44);
    // Next goes on to the description, with the keyboard up.
    expect(field("title").props).toMatchObject({
      returnKeyType: "next",
      submitBehavior: "submit",
    });
    // Nothing is refused while it is typed: a long paste is kept, and said when it is saved.
    expect(field("title").props.maxLength).toBeUndefined();
    expect(field("description").props.maxLength).toBeUndefined();
  });

  it.each(SUPPORTED_LOCALES)("in %s its words are the reader's", async (locale) => {
    const t = (key: MessageKey, vars?: Record<string, string | number>) =>
      translate(locale, key, vars);
    await act(async () => useSettings.setState({ locale }));
    await open();
    expect(
      within(form()).getByRole("header", { name: t("site:profile.milestones.addCustom") }),
    ).toBeTruthy();
    expect(field("title").props.accessibilityLabel).toBe(t("site:profile.milestones.customTitle"));
    expect(field("description").props.accessibilityLabel).toBe(
      t("site:profile.milestones.customDesc"),
    );
    expect(screen.getByTestId("milestone-save").props.accessibilityLabel).toBe(
      t("site:common.save"),
    );
    await pressSave();
    expect(field("title").props.accessibilityLabel).toBe(
      `${t("site:profile.milestones.customTitle")}, ${t("milestones.titleRequired")}`,
    );
    // A press a moment later is another one.
    await settle();
    await type("Emma");
    await pressSave();
    await settle(2000);
    await settle(2000);
    expect(said()[0]).toBe(t("milestones.said.recorded", { name: "Emma" }));
  });
});

describe("Save", () => {
  it("records it and goes back to the list, the cursor where it left, then says so", async () => {
    const r = await open();
    const hide = jest.spyOn(Keyboard, "dismiss");
    heard = [];
    await type(" My wedding ", "At Saint Rita,\nin May.");
    await pressSave();
    await at(r, LIST);
    expect(hide).toHaveBeenCalled();
    await settle(2000);
    expect(heard).toEqual(["focus:milestone-add", "said:“My wedding” has been recorded."]);
    // Still on Personal, with the new one there.
    expect(screen.getByTestId("milestones-kind-personal")).toBeSelected();
    expect(cards()).toEqual(["My wedding, At Saint Rita,\nin May."]);
    expect(mockServer.items).toMatchObject([
      { tier: "personal", title: "My wedding", description: "At Saint Rita,\nin May." },
    ]);
    expect(posts()).toBe(1);
    expect(draft()).toBeNull();
    // The next one starts empty, and is another milestone.
    await openForm(r);
    expect(field("title").props.value).toBe("");
    await type("My wedding");
    await pressSave();
    await at(r, LIST);
    expect(mockServer.items).toHaveLength(2);
  });

  it("needs a title: the field says why and takes the cursor, and nothing is sent", async () => {
    await open();
    heard = [];
    await type("  ", "At Saint Rita");
    await pressSave();
    const words = "Add a title to save this milestone.";
    expect(
      screen.getByTestId("milestone-title-error", { includeHiddenElements: true }),
    ).toHaveTextContent(words);
    expect(field("title").props.accessibilityLabel).toBe(`Title, ${words}`);
    expect(field("title").props["aria-invalid"]).toBe(true);
    await settle();
    // The field says it, so nothing else does.
    expect(heard).toEqual(["focus:milestone-title"]);
    expect(posts()).toBe(0);
    await type("M");
    expect(field("title").props.accessibilityLabel).toBe("Title");
    expect(field("description").props.value).toBe("At Saint Rita");
  });

  it("says how much too long the words are, and keeps them all", async () => {
    await open();
    heard = [];
    await type("x".repeat(201), "y".repeat(4003));
    await pressSave();
    expect(field("title").props.accessibilityLabel).toMatch(/201.*200/);
    expect(field("description").props.accessibilityLabel).toMatch(/4,003.*4,000/);
    expect(field("description").props.value).toHaveLength(4003);
    await settle();
    expect(heard).toEqual(["focus:milestone-title"]);
    await type("x".repeat(200));
    heard = [];
    await pressSave();
    await settle();
    expect(heard).toEqual(["focus:milestone-description"]);
    expect(posts()).toBe(0);
  });

  it.each([
    ["too many requests", TOO_MANY, translate("en", "waits.tooMany")],
    ["a server error", BROKEN, translate("en", "waits.server")],
  ] as [string, ApiError, string][])(
    "%s: said once and shown with Try again, the words stay, and it is recorded once",
    async (_what, down, words) => {
      const r = await open();
      heard = [];
      await type("My wedding", "In May");
      mockServer.down = down;
      await pressSave();
      const notice = screen.getByTestId("milestone-failure");
      expect(notice).toHaveTextContent(`${words}Try again`);
      expect(notice.props.accessibilityLiveRegion).toBeUndefined();
      await settle(2000);
      expect(heard).toEqual([`said:${words}`]);
      expect(field("title").props).toMatchObject({ value: "My wedding", editable: true });
      expect(field("description").props.value).toBe("In May");
      expect(screen.getByTestId("milestone-save")).toBeEnabled();
      // The same again is said again, and the button keeps its place.
      heard = [];
      await fireEvent.press(screen.getByTestId("milestone-retry"));
      await settle(2000);
      expect(heard).toEqual([`said:${words}`]);
      mockServer.down = null;
      await fireEvent.press(screen.getByTestId("milestone-retry"));
      await at(r, LIST);
      expect(mockServer.items).toMatchObject([{ title: "My wedding", description: "In May" }]);
    },
  );

  it("is sent once however fast it is pressed twice, and holds the words while it is", async () => {
    const r = await open();
    await type("My wedding");
    const arrive = slow();
    const press = pressOf(screen.getByTestId("milestone-save"));
    await act(async () => {
      press();
      press();
    });
    expect(posts()).toBe(1);
    expect(stands(screen.getByTestId("milestone-save"))).toMatchObject({ busy: true });
    expect(field("title").props.editable).toBe(false);
    expect(field("description").props.editable).toBe(false);
    await arrive();
    await at(r, LIST);
    expect(mockServer.items).toHaveLength(1);
  });

  it("no answer: it is saved here, and the page closes and says so, as after any save", async () => {
    const r = await open();
    await type("My wedding", "In May");
    mockServer.down = OFFLINE;
    heard = [];
    await pressSave();
    await at(r, LIST);
    await settle(2000);
    expect(heard.slice(0, 2)).toEqual([
      "focus:milestone-add",
      `said:My wedding. ${SAVED_NO_ANSWER}`,
    ]);
    expect(cards()).toEqual(["My wedding, Not in your account yet. In May"]);
    expect(draft()).toBeNull();
    // The next one starts empty.
    await openForm(r);
    expect(field("title").props.value).toBe("");
    expect(screen.queryByTestId("milestone-draft")).toBeNull();
  });

  it("an answer lost on the way: saved again with other words, it is recorded once, in those", async () => {
    const r = await open();
    await type("My wedding");
    mockServer.loseAnswers = 1;
    const arrive = slow();
    await pressSave();
    mockServer.down = OFFLINE;
    await arrive();
    await at(r, LIST);
    await settle();
    expect(mockServer.items).toMatchObject([{ title: "My wedding" }]);
    const [mine] = waiting();
    await fireEvent.press(screen.getByTestId(`milestone-${mine!.id}-edit`));
    await at(r, FORM);
    expect(field("title").props.value).toBe("My wedding");
    await type("Our wedding", "In May");
    mockServer.down = null;
    await pressSave();
    await at(r, LIST);
    await settle(2000);
    expect(mockServer.items).toMatchObject([{ title: "Our wedding", description: "In May" }]);
    expect(cards()).toEqual(["Our wedding, In May"]);
    expect(waiting()).toEqual([]);
  });

  it("an older server: said calmly, and the words wait on the phone for a newer one", async () => {
    const r = await open();
    await type("My wedding");
    mockServer.down = OLDER;
    await pressSave();
    expect(screen.getByTestId("milestone-failure")).toHaveTextContent(
      "Milestones aren't available yet.",
    );
    await goBack();
    await at(r, LIST);
    expect(screen.getByTestId("milestones-unavailable")).toBeTruthy();
    expect(waiting()).toMatchObject([{ title: "My wedding", why: "unavailable" }]);
    expect(cards()).toEqual(["My wedding, Not in your account yet"]);
  });

  it("opened from anywhere else, it closes on the personal milestones too", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.navigate(FORM as never));
    await at(r, FORM);
    await type("My wedding");
    await pressSave();
    await at(r, LIST);
    expect(screen.getByTestId("milestones-kind-personal")).toBeSelected();
    expect(cards()).toEqual(["My wedding"]);
    expect(screen.queryByTestId("screen-milestone-new")).toBeNull();
    // Back from there is Profile, as always.
    await fireEvent.press(
      within(screen.getByTestId("screen-milestones")).getByTestId("header-back"),
    );
    await at(r, "/profile");
  });
});

describe("left while it is being saved", () => {
  it("back on the list: the result is said and the milestone is there; nothing else moves", async () => {
    const r = await open();
    await type("My wedding");
    const arrive = slow();
    await pressSave();
    await goBack();
    await at(r, LIST);
    await settle(2000);
    heard = [];
    await arrive();
    await settle(2000);
    expect(heard).toEqual(["said:“My wedding” has been recorded."]);
    await at(r, LIST);
    expect(cards()).toEqual(["My wedding"]);
    // Nothing is left to save.
    expect(draft()).toBeNull();
    await openForm(r);
    expect(screen.queryByTestId("milestone-draft")).toBeNull();
  });

  it("back on Profile: the result is said there, and the reader stays", async () => {
    const r = await open();
    await type("My wedding");
    const arrive = slow();
    await pressSave();
    await goBack();
    await at(r, LIST);
    await fireEvent.press(
      within(screen.getByTestId("screen-milestones")).getByTestId("header-back"),
    );
    await at(r, "/profile");
    await settle(2000);
    heard = [];
    await arrive();
    await settle(2000);
    expect(heard).toEqual(["said:“My wedding” has been recorded."]);
    await at(r, "/profile");
    expect(screen.queryByTestId("screen-milestones")).toBeNull();
    expect(mockServer.items).toHaveLength(1);
  });

  it("in another tab: the result is said there, and the page has closed when the reader is back", async () => {
    const r = await open();
    await type("My wedding");
    const arrive = slow();
    await pressSave();
    await fireEvent.press(screen.getByTestId("tab-explore"));
    await settle(2000);
    heard = [];
    await arrive();
    await settle(2000);
    expect(heard).toEqual(["said:“My wedding” has been recorded."]);
    expect(screen.getByTestId("tab-explore")).toBeSelected();
    await fireEvent.press(screen.getByTestId("tab-profile"));
    await at(r, LIST);
    await settle(2000);
    expect(screen.queryByTestId("screen-milestone-new")).toBeNull();
    expect(cards()).toEqual(["My wedding"]);
    expect(posts()).toBe(1);
  });

  it("a failure is said, and the words are in the list, with why and both ways on", async () => {
    const r = await open();
    await type("My wedding", "In May");
    const arrive = slow();
    mockServer.refusals = [BROKEN];
    await pressSave();
    await goBack();
    await at(r, LIST);
    await settle(2000);
    heard = [];
    await arrive();
    await settle(2000);
    const why = translate("en", "waits.server");
    expect(heard).toEqual([`said:${why}`]);
    expect(mockServer.items).toEqual([]);
    expect(cards()).toEqual(["My wedding, Not in your account yet. In May"]);
    const { id } = waiting()[0]!;
    expect(screen.getByTestId(`milestone-${id}-failure`)).toHaveTextContent(`${why}Try again`);
    await fireEvent.press(screen.getByTestId(`milestone-${id}-edit`));
    await at(r, FORM);
    await settle();
    expect(field("title").props.value).toBe("My wedding");
    expect(field("description").props.value).toBe("In May");
    expect(screen.getByTestId("milestone-failure")).toHaveTextContent(`${why}Try again`);
  });

  it("recorded after all, though its answer was lost: the list has it, and nothing is left to save", async () => {
    const r = await open();
    await type("My wedding", "In May");
    mockServer.loseAnswers = 1;
    await pressSave();
    await at(r, LIST);
    await settle();
    expect(waiting()).toEqual([]);
    expect(cards()).toEqual(["My wedding, In May"]);
    await openForm(r);
    expect(screen.queryByTestId("milestone-draft")).toBeNull();
    expect(field("title").props.value).toBe("");
  });
});

describe("the Terms & Conditions waiting to be accepted (403 agreement_required)", () => {
  const HELD = translate("en", "agreement.notSaved");
  const TERMS = "/account/agreement";
  const accept = async () => {
    await fireEvent.press(await screen.findByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("agreement-submit"));
  };
  /** What that page says as it closes. */
  const ACCEPTED = expect.stringMatching(/^said:(Agreement accepted|You agreed to the .+)\.$/);
  const close = async () =>
    fireEvent.press(
      within(await screen.findByTestId("screen-agreement")).getByRole("button", { name: "Close" }),
    );

  it("they open over the form; accepted, it is saved without another press", async () => {
    const r = await open();
    mockServer.agreed = false;
    await type("My wedding", "In May");
    heard = [];
    // However long the answer takes.
    const arrive = slow();
    await pressSave();
    await settle(5000);
    await arrive();
    await at(r, TERMS);
    await settle();
    expect([...new Set(heard)]).toEqual(["focus:screen-title", `said:${HELD}`]);
    heard = [];
    await accept();
    await at(r, LIST);
    await settle(2000);
    expect(heard).toEqual([
      "focus:milestone-add",
      ACCEPTED,
      "said:“My wedding” has been recorded.",
    ]);
    expect(mockServer.items).toMatchObject([{ title: "My wedding", description: "In May" }]);
    expect(cards()).toEqual(["My wedding, In May"]);
  });

  it("accepted, and Save pressed while the page saves it: one save, and one answer", async () => {
    const r = await open();
    mockServer.agreed = false;
    await type("My wedding");
    await pressSave();
    await at(r, TERMS);
    await settle();
    heard = [];
    const arrive = slow();
    await accept();
    await at(r, FORM);
    await settle(2000);
    expect(heard).toEqual(["focus:milestone-save", ACCEPTED]);
    expect(stands(screen.getByTestId("milestone-save"))).toMatchObject({ busy: true });
    const before = posts();
    await pressSave();
    await arrive();
    await at(r, LIST);
    await settle(2000);
    expect(posts()).toBe(before);
    expect(mockServer.items).toHaveLength(1);
    expect(said().slice(1)).toEqual(["“My wedding” has been recorded."]);
  });

  it("closed without accepting, every word is there with the way back to them", async () => {
    const r = await open();
    mockServer.agreed = false;
    await type("My wedding", "In May");
    await pressSave();
    await at(r, TERMS);
    await settle();
    heard = [];
    await close();
    await at(r, FORM);
    await settle(3000);
    expect(heard).toEqual(["focus:milestone-save"]);
    expect(posts()).toBe(1);
    expect(field("title").props.value).toBe("My wedding");
    const notice = screen.getByTestId("milestone-failure");
    expect(notice).toHaveTextContent(`${HELD}Terms & Conditions`);
    await fireEvent.press(within(notice).getByRole("button", { name: "Terms & Conditions" }));
    await at(r, TERMS);
    await accept();
    await settle(2000);
    await at(r, LIST);
    expect(mockServer.items).toMatchObject([{ title: "My wedding" }]);
  });

  it("the form left before the answer came: they open there, and accepted it is saved", async () => {
    const r = await open();
    mockServer.agreed = false;
    await type("My wedding", "In May");
    const arrive = slow();
    await pressSave();
    await goBack();
    await at(r, LIST);
    await settle(2000);
    heard = [];
    await arrive();
    await at(r, TERMS);
    await settle();
    expect(said()).toEqual([HELD]);
    heard = [];
    await accept();
    await at(r, LIST);
    // Accepted, then sent, then said.
    await settle(2000);
    await settle(2000);
    expect(heard.filter((h) => h.startsWith("said:"))).toEqual([
      ACCEPTED,
      "said:“My wedding” has been recorded.",
    ]);
    await at(r, LIST);
    expect(cards()).toEqual(["My wedding, In May"]);
    expect(draft()).toBeNull();
  });

  /** Held, and back on the form without accepting. */
  const heldThere = async () => {
    const r = await open();
    mockServer.agreed = false;
    await type("My wedding", "In May");
    await pressSave();
    await at(r, TERMS);
    await settle();
    await close();
    await at(r, FORM);
    await settle(2000);
    return r;
  };
  /** Accepted on the website, or by the app's own page another time. */
  const acceptedElsewhere = async () => {
    const before = posts();
    heard = [];
    mockServer.agreed = true;
    await act(async () => {
      useAccount.getState().setAgreementRequired(false);
      syncNow();
    });
    await settle(2000);
    await settle(2000);
    return posts() - before;
  };

  it("left as it was pressed: it is in the list, with why, and goes once they are accepted", async () => {
    const r = await heldThere();
    await goBack();
    await at(r, LIST);
    expect(cards()).toEqual(["My wedding, Not in your account yet. In May"]);
    const { id } = waiting()[0]!;
    expect(screen.getByTestId(`milestone-${id}-failure`)).toHaveTextContent(
      `${HELD}Terms & Conditions`,
    );
    expect(await acceptedElsewhere()).toBe(1);
    expect(cards()).toEqual(["My wedding, In May"]);
    expect(waiting()).toEqual([]);
    expect(draft()).toBeNull();
  });

  it("left with other words: what was saved goes, and they are there to be saved too", async () => {
    const r = await heldThere();
    await type("Our wedding");
    await goBack();
    await at(r, LIST);
    expect(await acceptedElsewhere()).toBe(1);
    expect(cards()).toEqual(["My wedding, In May"]);
    await settle();
    await fireEvent.press(screen.getByTestId("milestone-m1-edit"));
    await at(r, FORM);
    expect(field("title").props.value).toBe("Our wedding");
    expect(screen.getByTestId("milestone-draft")).toBeTruthy();
    await settle();
    await pressSave();
    await at(r, LIST);
    await settle();
    expect(mockServer.items).toMatchObject([{ title: "Our wedding", description: "In May" }]);
    expect(cards()).toEqual(["Our wedding, In May"]);
    // Recorded, and nothing unsaved of it: it can be removed, as the others.
    expect(screen.queryByTestId("milestone-m2-edit")).toBeNull();
  });

  it("opened again with Edit, it goes meanwhile, and Save closes the form", async () => {
    const r = await heldThere();
    await goBack();
    await at(r, LIST);
    await settle();
    await fireEvent.press(screen.getByTestId(`milestone-${waiting()[0]!.id}-edit`));
    await at(r, FORM);
    await settle();
    expect(field("title").props.value).toBe("My wedding");
    expect(screen.getByTestId("milestone-failure")).toHaveTextContent(`${HELD}Terms & Conditions`);
    expect(await acceptedElsewhere()).toBe(1);
    expect(field("title").props.value).toBe("My wedding");
    expect(screen.queryByTestId("milestone-failure")).toBeNull();
    await pressSave();
    await at(r, LIST);
    expect(mockServer.items).toMatchObject([{ title: "My wedding", description: "In May" }]);
    expect(posts()).toBe(2);
  });
});

describe("words that are not saved yet", () => {
  it("are back the next time, said after the heading, with Discard", async () => {
    const r = await open();
    await type("My wedding", "In May");
    await goBack();
    await at(r, LIST);
    expect(draft()).toMatchObject({ title: "My wedding", description: "In May" });
    await openForm(r);
    const words = translate("en", "site:profile.journal.draftBack");
    expect(heard).toEqual(["focus:screen-title", `said:${words}`]);
    expect(field("title").props.value).toBe("My wedding");
    expect(field("description").props.value).toBe("In May");
    expect(screen.getByTestId("milestone-draft")).toHaveTextContent(/Discard/);

    heard = [];
    await fireEvent.press(screen.getByTestId("milestone-discard"));
    expect(screen.queryByTestId("milestone-draft")).toBeNull();
    expect(field("title").props.value).toBe("");
    expect(field("description").props.value).toBe("");
    await settle(2000);
    // Discard is gone: the heading, then what happened.
    expect(heard).toEqual(["focus:screen-title", `said:${translate("en", "journals.discarded")}`]);
    expect(draft()).toBeNull();
    await type("My jubilee");
    await settle();
    expect(draft()).toEqual({ title: "My jubilee", description: "" });
  });

  it("cannot be discarded while they are being saved", async () => {
    const r = await open();
    await type("My wedding");
    await goBack();
    await at(r, LIST);
    await openForm(r);
    const arrive = slow();
    await pressSave();
    const discard = screen.getByTestId("milestone-discard");
    expect(discard).toBeDisabled();
    await fireEvent.press(discard);
    expect(field("title").props.value).toBe("My wedding");
    heard = [];
    await arrive();
    await at(r, LIST);
    await settle(2000);
    expect(said()).toEqual(["“My wedding” has been recorded."]);
    expect(cards()).toEqual(["My wedding"]);
  });

  it("are kept once typing rests, whatever happens to the app then", async () => {
    await open();
    await type("My wedding");
    expect(draft()).toBeNull();
    await settle(700);
    expect(draft()).toMatchObject({ title: "My wedding", description: "" });
    // Emptied again: nothing to keep.
    await type(" ");
    await settle(700);
    expect(draft()).toBeNull();
  });

  it("leave the phone when the account signs out with the page open", async () => {
    const r = await open();
    await type("My wedding", "In May");
    await act(async () => signOut());
    await at(r, "/landing");
    await settle();
    expect(screen.queryByTestId("screen-milestone-new")).toBeNull();
    expect(useMilestones.getState()).toMatchObject({ owner: null, items: [], drafts: {} });
  });

  it("are never shown to another member", async () => {
    await act(async () => {
      useMilestones.getState().claim("marcus");
      useMilestones
        .getState()
        .setDraft(NEW_MILESTONE, { title: "Marcus's jubilee", description: "" });
    });
    await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.navigate(FORM as never));
    expect((await screen.findByTestId("milestone-title")).props.value).toBe("");
    expect(screen.queryByTestId("milestone-draft")).toBeNull();
    await type("Mine");
    await settle();
    expect(useMilestones.getState()).toMatchObject({
      owner: ME,
      drafts: { [NEW_MILESTONE]: { title: "Mine" } },
    });
  });
});

describe("large text and tablets", () => {
  it.each([
    ["an iPhone", "ios", 402, 874, 3.12, 402],
    ["an iPad", "ios", 1032, 1376, 3.12, 736],
    ["an Android tablet", "android", 1280, 800, 2, 736],
  ] as const)(
    "%s at the largest text: one centred column, nothing cut",
    async (_name, os, width, height, fontScale, column) => {
      jest.replaceProperty(Platform, "OS", os);
      const window = { width, height, scale: 3, fontScale };
      Dimensions.set({ window, screen: window });
      await open();
      const page = form();
      await act(async () => {
        page.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
      });
      mockServer.down = BROKEN;
      await type("", "x".repeat(4001));
      await pressSave();
      await settle();
      await type("My wedding", "At Saint Rita");
      await pressSave();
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
      const texts = all(scroller).filter((n) => n.type === "Text");
      const words = (n: Node) => (n.children ?? []).filter((c) => typeof c === "string").join("");
      expect(texts.map(words)).toEqual([
        "Add personal milestone",
        "Title",
        "Description (optional)",
        translate("en", "waits.server"),
        "Try again",
        "Save",
      ]);
      for (const n of texts)
        expect([words(n), n.props.numberOfLines]).toEqual([words(n), undefined]);
      // Both fields grow with the text and are never held at a size.
      for (const which of ["title", "description"] as const) {
        expect(field(which).props.allowFontScaling).not.toBe(false);
        expect(field(which).props.maxFontSizeMultiplier ?? 0).toBe(0);
        expect(StyleSheet.flatten(field(which).props.style).height).toBeUndefined();
      }
    },
  );
});
