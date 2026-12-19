/**
 * 1.3, J1: Saved › Journals through the screen reader's tree: the list (newest date first, a
 * card is title + faded date, "No Journals", the calm "not available yet"), "+" and the new
 * journal (Title required and focused, Date today and spoken in full, the six formatting buttons
 * with their words and what they announce, Save), the read view (marks drawn: headings, lists,
 * quotations), "⋯" with Edit and a red Delete that asks first, a refused save keeping the words
 * with Try again, and the phone forgetting everything when the account goes. What is written
 * without internet: journal-waits.test.tsx.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import {
  AccessibilityInfo,
  ActionSheetIOS,
  Alert,
  StyleSheet,
  type AlertButton,
} from "react-native";

import { ApiError } from "@/api/errors";
import { clearAccountDataHere, handOver, signOut } from "@/account";
import { refreshJournals, saveJournal } from "@/journal/actions";
import type { JournalEntry, JournalFields } from "@/journal/model";
import { signedInForTests } from "@/onboarding/gate";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { forgetJournals, NEW_DRAFT, useJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";

jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));
// On a phone every view has a native tag; the test renderer gives none. The ⋯ button's view
// gets one here, so the menu's anchor can be checked; every other view keeps none, as before.
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => {
  const actual = jest.requireActual("@react-native/jest-preset/jest/mocks/RendererProxy");
  return {
    ...actual,
    findNodeHandle: (instance: { props?: { testID?: string } } | null) =>
      instance?.props?.testID === "journal-more" ? 4242 : actual.findNodeHandle(instance),
  };
});
type Send = (method: string, path: string, body?: unknown) => Promise<unknown>;
const mockSend: jest.MockedFunction<Send> = jest.fn();
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  const get = async () => {
    throw new Err("not_found", 404);
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get,
      store: async () => undefined,
      send: (...a: [string, string, unknown]) => mockSend(...a),
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
      me: async () => null,
      logout: async () => undefined,
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

/** The signed-in member of signedInForTests(). */
const ME = "test-member";
const APP = path.join(__dirname, "..", "app");

const entry = (id: string, title: string, date: string, body = ""): JournalEntry => ({
  id,
  title,
  body,
  date,
  createdAt: `${date}T08:00:00.000Z`,
  updatedAt: `${date}T08:00:00.000Z`,
  isFavorite: false,
});
const ADVENT = entry(
  "j1",
  "Advent",
  "2026-12-06",
  [
    "## Waiting",
    "I am **waiting** and _hoping_.",
    "",
    "> Come, Lord Jesus",
    "",
    "- candles",
    "- prayer",
    "",
    "1. light one",
    "1. light two",
  ].join("\n"),
);
const RETREAT = entry("j2", "Retreat", "2026-11-20", "Quiet days.");

/** A small server for the journal routes. */
let server: JournalEntry[] = [];
let down: ApiError | null = null;
function serve() {
  mockSend.mockImplementation(async (method, p, body) => {
    if (down) throw down;
    const id = /\/me\/journal\/([^/?]+)/.exec(p)?.[1];
    if (method === "GET" && !id) {
      const page = { number: 1, size: 100, total: server.length, count: 1 };
      return { items: server, page };
    }
    if (method === "GET") {
      const found = server.find((e) => e.id === id);
      if (!found) throw new ApiError("not_found", 404);
      return { entry: found };
    }
    if (method === "POST") {
      const made = entry(`new-${server.length + 1}`, "", "2026-01-01");
      Object.assign(made, body);
      server = [...server, made];
      return { entry: made };
    }
    if (method === "PATCH") {
      const found = server.find((e) => e.id === id)!;
      const { baseUpdatedAt: _base, ...words } = body as Partial<JournalEntry> & {
        baseUpdatedAt?: string;
      };
      Object.assign(found, words);
      return { entry: found };
    }
    if (method === "DELETE") {
      server = server.filter((e) => e.id !== id);
      return null;
    }
    return null;
  });
}

let say: jest.SpyInstance;
beforeEach(async () => {
  server = [];
  down = null;
  mockSend.mockReset();
  serve();
  say = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockImplementation(() => undefined);
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetJournals();
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => {
    forgetJournals();
    useAccount.setState({ user: null, previous: null });
  });
});

/** What has been said, with what waits a tick for a move that may come with it (voice.ts). */
const said = () => {
  jest.advanceTimersByTime(1);
  return say.mock.calls.map((c) => c[0] as string);
};

/**
 * What a press on `el` runs, found as fireEvent finds it (the components that drew it). Called
 * directly, two presses can land before the page draws again, which fireEvent cannot do.
 */
function pressOf(el: unknown): () => void {
  type Fiber = { memoizedProps?: { onPress?: unknown } | null; return: Fiber | null };
  for (let f = (el as { unstable_fiber?: Fiber }).unstable_fiber ?? null; f; f = f.return) {
    const press = f.memoizedProps?.onPress;
    if (typeof press === "function") return press as () => void;
  }
  throw new Error("Nothing here answers a press.");
}

/** The page, once it has been named. */
async function open(url = "/saved/journals") {
  const app = await renderRouter(APP, { initialUrl: "/" });
  await act(async () => router.navigate(url));
  await act(async () => jest.advanceTimersByTimeAsync(800));
  return app;
}

describe("the list", () => {
  it("says No Journals, faded in the page, with + at the top right", async () => {
    await open();
    expect(await screen.findByText("No Journals")).toBeTruthy();
    // In the middle of the page, as the other Saved pages say they are empty (one stop).
    const empty = screen.getByTestId("journals-empty");
    expect(StyleSheet.flatten(empty.props.style)).toMatchObject({
      justifyContent: "center",
      alignItems: "center",
    });
    expect(StyleSheet.flatten(empty.props.style).minHeight).toBeGreaterThan(200);
    expect(within(empty).getByLabelText("No Journals")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Journals" })).toBeTruthy();
    const plus = screen.getByTestId("journal-new");
    expect(plus.props.accessibilityRole).toBe("button");
    expect(plus.props.accessibilityLabel).toBe("New entry");
    expect(plus.props.accessibilityHint).toBe("Opens a blank journal to write in.");
  });

  it("lists journals newest date first, each a card of its title and its date", async () => {
    server = [RETREAT, ADVENT];
    await open();
    const first = await screen.findByTestId("journal-j1");
    const second = screen.getByTestId("journal-j2");
    expect(first.props.accessibilityLabel).toBe("Advent. December 6, 2026");
    expect(first.props.accessibilityHint).toBe("Opens this journal.");
    expect(second.props.accessibilityLabel).toBe("Retreat. November 20, 2026");
    const cards = screen.getAllByTestId(/^journal-j\d$/).map((n) => n.props.testID);
    expect(cards).toEqual(["journal-j1", "journal-j2"]);
    expect(screen.queryByText("No Journals")).toBeNull();
  });

  it("says calmly that journals are not available yet when the route is not there", async () => {
    mockSend.mockImplementation(async () => {
      throw new ApiError("not_found", 404);
    });
    await open();
    expect(await screen.findByText("Journals aren't available yet.")).toBeTruthy();
    const calm = screen.getByTestId("journals-unavailable");
    expect(StyleSheet.flatten(calm.props.style)).toMatchObject({ justifyContent: "center" });
    expect(screen.queryByTestId("journal-new")).toBeNull();
  });

  // Round 4: the phone tells of its network, so no answer is Via Fidei not answering.
  it("reads from the phone's copy when no answer comes", async () => {
    await act(async () => {
      useJournals.getState().claim(ME);
      useJournals.getState().setList([ADVENT]);
    });
    down = new ApiError("offline", 0);
    await open();
    expect(await screen.findByTestId("journal-j1")).toBeTruthy();
    expect(
      await screen.findByText(/Via Fidei isn't answering right now\. Showing what was saved/),
    ).toBeTruthy();
  });

  it.each([
    ["with journals", [ADVENT], "journal-j1"],
    ["with none", [], "journals-empty"],
  ])("a busy server is said on the phone's copy, %s; Try again", async (_, kept, shown) => {
    await act(async () => {
      useJournals.getState().claim(ME);
      useJournals.getState().setList(kept);
    });
    down = new ApiError("rate_limited", 429);
    say.mockClear();
    await open();
    expect(await screen.findByTestId(shown)).toBeTruthy();
    const busy = /^Too many requests\. Please wait a moment/;
    expect(await screen.findByTestId("load-problem")).toHaveTextContent(busy);
    await act(async () => jest.advanceTimersByTime(1000));
    expect(said().filter((s) => busy.test(s))).toHaveLength(1);
    server = [RETREAT, ADVENT];
    down = null;
    await fireEvent.press(screen.getByTestId("load-retry"));
    expect(await screen.findByTestId("journal-j2")).toBeTruthy();
    expect(screen.queryByTestId("load-problem")).toBeNull();
  });

  it("a card opens its journal", async () => {
    server = [ADVENT];
    await open();
    await fireEvent.press(await screen.findByTestId("journal-j1"));
    expect(await screen.findByTestId("journal-more")).toBeTruthy();
  });

  it.each([
    ["a card", "journal-j1", "/saved/journals/j1"],
    ["+", "journal-new", "/saved/journals/new"],
  ])("a double press on %s opens one page: Back is the list", async (_, testID, page) => {
    server = [ADVENT];
    const app = await open();
    const run = pressOf(await screen.findByTestId(testID));
    // Both before the page draws again.
    await act(async () => {
      run();
      run();
    });
    await waitFor(() => expect(app.getPathname()).toBe(page));
    await act(async () => router.back());
    await waitFor(() => expect(app.getPathname()).toBe("/saved/journals"));
  });
});

describe("reading a journal", () => {
  it("draws the title, the date under it and the marks: headings, quotation, lists", async () => {
    server = [ADVENT];
    await open("/saved/journals/j1");
    expect(await screen.findByRole("header", { name: "Advent" })).toBeTruthy();
    expect(screen.getByTestId("journal-date").props.children).toBe("Sunday, December 6, 2026");
    expect(screen.getByRole("header", { name: "Waiting" })).toBeTruthy();
    expect(screen.getByLabelText("I am waiting and hoping.")).toBeTruthy();
    expect(screen.getByLabelText("Quote. Come, Lord Jesus")).toBeTruthy();
    const lists = screen.getAllByTestId("journal-list");
    expect(lists.map((l) => l.props.role)).toEqual(["list", "list"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByLabelText("• candles")).toBeTruthy();
    expect(screen.getByLabelText("• prayer")).toBeTruthy();
    expect(screen.getByLabelText("1. light one")).toBeTruthy();
    expect(screen.getByLabelText("2. light two")).toBeTruthy();
  });

  it("⋯ offers Edit and a destructive Delete, which asks first, then removes it", async () => {
    server = [ADVENT];
    await open("/saved/journals/j1");
    const more = await screen.findByTestId("journal-more");
    expect(more.props.accessibilityLabel).toBe("More");
    expect(more.props.accessibilityHint).toBe("Edit or delete this journal.");

    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await fireEvent.press(more);
    const [config, choose] = sheet.mock.calls[0]!;
    expect(config.options).toEqual(["Edit", "Delete", "Cancel"]);
    expect(config.destructiveButtonIndex).toBe(1);
    expect(config.cancelButtonIndex).toBe(2);
    // An iPad draws it as a popover pointing at ⋯ (the button's own view), not in mid-screen.
    expect(config.anchor).toBe(4242);

    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => {
      choose(1);
    });
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
    expect(title).toBe("Delete “Advent”?");
    expect(message).toBe("This cannot be undone.");
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Delete", "destructive"],
    ]);
    await act(async () => {
      buttons[1]!.onPress!();
    });
    await waitFor(() => expect(server).toHaveLength(0));
    expect(mockSend).toHaveBeenCalledWith("DELETE", "/me/journal/j1", undefined, {
      auth: true,
    });
    expect(useJournals.getState().entries).toHaveLength(0);
    // Back to where it was opened from (the delete's own going back has finished).
    await waitFor(() => expect(screen.queryByTestId("screen-journal")).toBeNull());
    await act(async () => jest.advanceTimersByTime(1000));
    // Said once it is gone, and nothing on the way out says something went wrong.
    expect(said()).toContain("Journal deleted.");
    expect(said().filter((s) => /problem on our side/.test(s))).toEqual([]);
  });

  it("Cancel leaves the journal alone", async () => {
    server = [ADVENT];
    await open("/saved/journals/j1");
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await fireEvent.press(await screen.findByTestId("journal-more"));
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => {
      sheet.mock.calls[0]![1](1);
    });
    expect(alert).toHaveBeenCalled();
    expect(server).toHaveLength(1);
    expect(mockSend).not.toHaveBeenCalledWith("DELETE", expect.anything(), undefined, {
      auth: true,
    });
  });

  it("Edit opens the editor with its words", async () => {
    server = [RETREAT];
    await open("/saved/journals/j2");
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await fireEvent.press(await screen.findByTestId("journal-more"));
    await act(async () => {
      sheet.mock.calls[0]![1](0);
    });
    const title = await screen.findByTestId("journal-title");
    expect(screen.getByDisplayValue("Retreat")).toBe(title);
    expect(screen.getByDisplayValue("Quiet days.")).toBe(screen.getByTestId("journal-body"));
  });

  it("says when the journal is gone", async () => {
    await open("/saved/journals/nope");
    expect(await screen.findByText("This journal is no longer here.")).toBeTruthy();
  });
});

describe("writing a journal", () => {
  it("+ opens a new journal: Title, Date today and spoken in full, the text, Save", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId("journal-new"));
    expect(await screen.findByRole("header", { name: "New entry" })).toBeTruthy();
    expect(screen.getByLabelText("Title")).toBeTruthy();
    const date = screen.getByTestId("journal-date");
    expect(date.props.accessibilityRole).toBe("button");
    expect(date.props.accessibilityLabel).toBe("Date");
    expect(date.props.accessibilityHint).toBe("Opens a calendar to choose the date.");
    const today = new Date();
    expect(date.props.accessibilityValue.text).toBe(
      new Intl.DateTimeFormat("en", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(today),
    );
    expect(screen.getByLabelText("Body")).toBeTruthy();
    const save = screen.getByTestId("journal-save");
    expect(save.props.accessibilityLabel).toBe("Save");
  });

  it("the date opens the calendar sheet and a day chosen there is the entry's date", async () => {
    await open("/saved/journals/new");
    await fireEvent.press(await screen.findByTestId("journal-date"));
    expect(await screen.findByTestId("date-picker")).toBeTruthy();
    const now = new Date();
    const full = new Intl.DateTimeFormat("en", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(new Date(now.getFullYear(), now.getMonth(), 1, 12));
    await fireEvent.press(await screen.findByLabelText(new RegExp(`^${full}`)));
    await waitFor(() =>
      expect(screen.getByTestId("journal-date").props.accessibilityValue.text).toBe(full),
    );
  });

  it("a title is required: Save says so and moves to the field", async () => {
    await open("/saved/journals/new");
    await fireEvent.changeText(await screen.findByTestId("journal-body"), "Some words");
    await fireEvent.press(screen.getByTestId("journal-save"));
    const title = await screen.findByTestId("journal-title");
    await waitFor(() =>
      expect(title.props.accessibilityLabel).toBe("Title, Add a title to save this journal."),
    );
    expect(mockSend).not.toHaveBeenCalledWith("POST", expect.anything(), expect.anything(), {
      auth: true,
    });
  });

  it("a refused Save takes the screen reader to the field, which speaks its error", async () => {
    await open("/saved/journals/new");
    await fireEvent.changeText(await screen.findByTestId("journal-body"), "Some words");
    const moved: string[] = [];
    jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, type) => {
      const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
      if (type === "focus" && id) moved.push(id);
    });
    await fireEvent.press(screen.getByTestId("journal-save"));
    await act(async () => jest.advanceTimersByTime(200));
    // Nothing is announced (the error is not a live region): the field says it with its name.
    expect(moved).toContain("journal-title");
    expect(said()).not.toContain("Add a title to save this journal.");
  });

  it("the six buttons are named and write the website's marks at the cursor, saying so", async () => {
    await open("/saved/journals/new");
    const body = await screen.findByTestId("journal-body");
    const bar = screen.getByTestId("journal-format-bar");
    expect(bar.props.accessibilityLabel).toBe("Formatting");
    const names = [
      ["bold", "Bold"],
      ["italic", "Italic"],
      ["heading", "Heading"],
      ["quote", "Quote"],
      ["bullet", "Bulleted list"],
      ["numbered", "Numbered list"],
    ] as const;
    for (const [id, name] of names) {
      const b = screen.getByTestId(`journal-format-${id}`);
      expect(b.props.accessibilityRole).toBe("button");
      expect(b.props.accessibilityLabel).toBe(name);
      expect(b.props.accessibilityHint).toBe("Adds this mark to your writing at the cursor.");
    }
    await fireEvent.changeText(body, "faith");
    await fireEvent(body, "selectionChange", { nativeEvent: { selection: { start: 0, end: 5 } } });
    await fireEvent.press(screen.getByTestId("journal-format-bold"));
    expect(screen.getByDisplayValue("**faith**")).toBe(screen.getByTestId("journal-body"));
    expect(said()).toContain("Bold added.");
    await fireEvent(body, "selectionChange", { nativeEvent: { selection: { start: 9, end: 9 } } });
    await fireEvent.press(screen.getByTestId("journal-format-bullet"));
    expect(screen.getByDisplayValue("**faith**\n- ")).toBe(screen.getByTestId("journal-body"));
    expect(said()).toContain("Bulleted list added.");
  });

  it("Save sends the title, the text and the date, then goes back to the list", async () => {
    await open();
    await fireEvent.press(await screen.findByTestId("journal-new"));
    await fireEvent.changeText(await screen.findByTestId("journal-title"), "  Gratitude ");
    await fireEvent.changeText(screen.getByTestId("journal-body"), "Thank you, Lord.");
    await fireEvent.press(screen.getByTestId("journal-save"));
    await waitFor(() =>
      expect(mockSend).toHaveBeenCalledWith(
        "POST",
        "/me/journal",
        {
          // Made by the app, so sending it again never writes it twice (1.4).
          id: expect.stringMatching(/^[a-z][a-z0-9]{19,39}$/),
          title: "Gratitude",
          body: "Thank you, Lord.",
          date: todayHere(),
        },
        { auth: true },
      ),
    );
    await waitFor(() => expect(screen.queryByTestId("journal-save")).toBeNull());
    expect(useJournals.getState().drafts).toEqual({});
    expect(useJournals.getState().entries.map((e) => e.title)).toEqual(["Gratitude"]);
    await waitFor(() => expect(said()).toContain("Journal saved."), { timeout: 3000 });
  });

  it("Save pressed twice before the page draws again makes one journal, not two", async () => {
    await open("/saved/journals/new");
    await fireEvent.changeText(await screen.findByTestId("journal-title"), "Gratitude");
    const press = pressOf(screen.getByTestId("journal-save"));
    // Both presses land before React draws the page again, as a quick double tap or a key
    // pressed twice can (an Android tablet sent two at the same moment).
    await act(async () => {
      press();
      press();
    });
    await waitFor(() => expect(screen.queryByTestId("journal-save")).toBeNull());
    expect(mockSend.mock.calls.filter(([method]) => method === "POST")).toHaveLength(1);
    expect(server.map((e) => e.title)).toEqual(["Gratitude"]);
    expect(useJournals.getState().entries.map((e) => e.title)).toEqual(["Gratitude"]);
  });

  it("a save that is refused keeps every word, says why, and Try again sends it", async () => {
    await open("/saved/journals/new");
    await fireEvent.changeText(await screen.findByTestId("journal-title"), "Gratitude");
    await fireEvent.changeText(screen.getByTestId("journal-body"), "Thank you.");
    down = new ApiError("server_error", 500);
    await fireEvent.press(screen.getByTestId("journal-save"));
    expect(await screen.findByTestId("journal-failure")).toHaveTextContent(
      /^This is not in your account yet because of a problem on our side\./,
    );
    expect(screen.getByDisplayValue("Gratitude")).toBe(screen.getByTestId("journal-title"));
    // It is kept as what it is: saved here, and not in the account yet.
    expect(useJournals.getState()).toMatchObject({
      drafts: {},
      waiting: [{ fields: { title: "Gratitude", body: "Thank you." }, base: null, why: "server" }],
    });
    const retry = screen.getByTestId("journal-retry");
    expect(retry.props.accessibilityLabel).toBe("Try again");
    down = null;
    // Sooner, it would be the second half of a double press on Save.
    await act(async () => jest.advanceTimersByTime(1000));
    await act(async () => await fireEvent.press(retry));
    await waitFor(() => expect(server.map((e) => e.title)).toEqual(["Gratitude"]));
    expect(useJournals.getState()).toMatchObject({ drafts: {}, waiting: [] });
  });

  it("the draft is back when the page is opened again, and Discard clears it", async () => {
    await act(async () => {
      useJournals.getState().claim(ME);
      useJournals.getState().setDraft("new", {
        title: "Half",
        body: "Written",
        date: "2026-12-01",
        opened: null,
      });
    });
    await open("/saved/journals/new");
    expect(await screen.findByDisplayValue("Half")).toBe(screen.getByTestId("journal-title"));
    expect(screen.getByText(/Your unsaved writing is back/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("journal-discard"));
    await waitFor(() => expect(screen.getByTestId("journal-title")).toHaveDisplayValue(""));
    expect(useJournals.getState().drafts).toEqual({});
    await waitFor(() => expect(said()).toContain("Draft discarded."));
  });

  it("a title over the website's limit is named, with its count", async () => {
    await open("/saved/journals/new");
    await fireEvent.changeText(await screen.findByTestId("journal-title"), "x".repeat(201));
    await fireEvent.press(screen.getByTestId("journal-save"));
    expect(
      await screen.findByLabelText(
        /^Title, This title is 201 characters long and the limit is 200/,
      ),
    ).toBeTruthy();
    expect(mockSend).not.toHaveBeenCalledWith("POST", expect.anything(), expect.anything(), {
      auth: true,
    });
  });

  it("changing a journal sends only what was changed, and returns to reading it", async () => {
    server = [RETREAT];
    await open("/saved/journals/j2");
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await fireEvent.press(await screen.findByTestId("journal-more"));
    await act(async () => {
      sheet.mock.calls[0]![1](0);
    });
    await fireEvent.changeText(await screen.findByTestId("journal-title"), "Silent retreat");
    await fireEvent.press(screen.getByTestId("journal-save"));
    await waitFor(() =>
      expect(mockSend).toHaveBeenCalledWith(
        "PATCH",
        "/me/journal/j2",
        // With the version that was changed: a newer one is never written over.
        { title: "Silent retreat", baseUpdatedAt: "2026-11-20T08:00:00.000Z" },
        { auth: true },
      ),
    );
    expect(await screen.findByRole("header", { name: "Silent retreat" })).toBeTruthy();
  });
});

describe("the phone forgets the journals with the account", () => {
  const fill = () => {
    useJournals.getState().claim(ME);
    useJournals.getState().setList([ADVENT]);
    const words = { title: "t", body: "b", date: "2026-12-01" };
    useJournals.getState().setDraft("new", { ...words, opened: null });
    useJournals.getState().wait({ id: "w1", fields: words, base: null, goalId: null });
    useJournals.setState({ gone: ["w2"] });
  };
  /** Nothing of anybody is here. */
  const EMPTY = { owner: null, entries: [], drafts: {}, waiting: [], gone: [] };
  const write = (fields: JournalFields) =>
    saveJournal({
      ...{ fields, entry: null, id: null, goalId: null, key: NEW_DRAFT },
      opened: { title: "", body: "", date: "" },
    });

  it("on sign-out", async () => {
    await act(async () => fill());
    await act(async () => signOut());
    expect(useJournals.getState()).toMatchObject(EMPTY);
  });

  it("when the account is deleted", async () => {
    await act(async () => fill());
    await act(async () => clearAccountDataHere());
    expect(useJournals.getState()).toMatchObject(EMPTY);
  });

  it("when a different account takes the phone's place", async () => {
    await act(async () => fill());
    await act(async () =>
      useAccount.getState().setPrevious({ id: ME, favorites: [], parishId: null }),
    );
    await act(async () => handOver("u2"));
    expect(useJournals.getState()).toMatchObject(EMPTY);
  });

  it("another account's cached journals are never shown to this one", async () => {
    await act(async () => fill());
    await act(async () => useJournals.getState().claim("u2"));
    expect(useJournals.getState()).toMatchObject({ ...EMPTY, owner: "u2" });
  });

  // The account can go while a request is on its way: its answer is not this phone's to keep.
  it("a list that comes back after the account signed out is not kept", async () => {
    let answer!: (v: unknown) => void;
    mockSend.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const asked = refreshJournals();
    await act(async () => signOut());
    await act(async () => {
      answer({ items: [ADVENT], page: { number: 1, size: 100, total: 1, count: 1 } });
      await asked;
    });
    expect(useJournals.getState().entries).toEqual([]);
    expect(useJournals.getState().fetched).toBe(false);
  });

  it("a save answered after the account signed out leaves nothing on the phone", async () => {
    let fail!: (e: unknown) => void;
    mockSend.mockImplementation(() => new Promise((_, reject) => (fail = reject)));
    const saving = write({ title: "Private", body: "Words", date: "2026-12-06" });
    // Log out gives what is on its way a moment, and no more.
    const leaving = signOut();
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    await leaving;
    await act(async () => {
      fail(new ApiError("offline", 0));
      expect(await saving).toEqual({ ok: false, failure: "signed_out" });
    });
    expect(useJournals.getState()).toMatchObject(EMPTY);
  });

  it("an editor left open keeps nothing on the phone when the account signs out", async () => {
    await open("/saved/journals/new");
    await fireEvent.changeText(await screen.findByTestId("journal-title"), "Private");
    await fireEvent.changeText(screen.getByTestId("journal-body"), "My own words.");
    // Signing out brings the landing back: the tabs, and the editor with them, close (its
    // resting timer goes with it; what it writes as it closes is all there is to check).
    await act(async () => signOut());
    await waitFor(() => expect(screen.queryByTestId("journal-title")).toBeNull());
    expect(useJournals.getState().drafts).toEqual({});
    expect(useJournals.getState().owner).toBeNull();
  });

  it("words left with no account are never handed to the next one", async () => {
    await act(async () => {
      forgetJournals();
      useJournals.setState({ entries: [ADVENT], fetched: true });
    });
    await act(async () => useJournals.getState().claim("u2"));
    expect(useJournals.getState().entries).toEqual([]);
    expect(useJournals.getState().fetched).toBe(false);
    expect(useJournals.getState().owner).toBe("u2");
  });
});
