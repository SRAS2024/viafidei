/**
 * 1.5 review (outage-missing-journal-goal-state-not-cleared), through the whole app and the
 * screen reader: a journal whose change waited as "no longer in your account" since the website
 * was down. Once the account lists it again, Saved › Journals sends the change by itself and its
 * row no longer says why it is not there; Save as a new journal without the internet keeps it as
 * it is and says once that it needs the internet.
 *
 * Polish lane data (save-as-new-5xx): pressed while the website refuses the look-up by its id
 * for a fault of its own or for too many at once, it keeps it as it is too, and says once what
 * stood in the way, in the words there are for those: not that it needs the internet. On the
 * iPhone (VoiceOver) and on Android (TalkBack, where Edit is in the app's own menu).
 *
 * Round 3: one that 1.4 kept so (without the account's time of what it was written over) is
 * never sent by itself over the entry the account lists, nor when Save as a new journal finds it
 * there: the page says once that this device can't tell whether it was changed there, never that
 * it was, nor that the account's version is newer, and offers the member's choice.
 *
 * Round 4: the same from its form (Edit): Save, and Save as a new journal there, ask for it by its
 * id first, as the page does; said once, and the member's words are never lost.
 */
import { router } from "expo-router";
import { act, renderRouter, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo, ActionSheetIOS, Platform } from "react-native";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import { refreshJournals } from "@/journal/actions";
import { findJournal, forgetJournals, journalsHere, useJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";
import { resetSync, startAccountSync } from "@/sync/account";

import { ApiError } from "@/api/errors";

import { AGREEMENT, listen, openAt, press, quiet, said, settle, type } from "./support/app";
import { GoalsServer, OFFLINE, TOO_MANY } from "./support/goals-server";
import { routesOn } from "./support/routes";
import { back } from "./support/waits";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
const mockSend = jest.fn();
const mockAgreement = () => AGREEMENT;
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new Err("offline", 0);
      },
      store: async () => undefined,
      send: (...a: unknown[]) => mockSend(...a),
    }),
    getAccountApi: () => ({
      agreement: async () => mockAgreement(),
      agreementCheck: async () => ({ doc: mockAgreement(), state: "live" }),
      acceptAgreement: async () => undefined,
      me: async () => null,
      logout: async () => undefined,
      settings: async () => null,
      patchSettings: async () => null,
      favorites: async () => [],
      savedReadings: async () => [],
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const NOT_THERE = "Not in your account. Open it to see why.";
/** The phone stays online in these tests: Via Fidei gives no answer (round 4, round 2). */
const NOTHING_CHANGED =
  "Via Fidei isn't answering right now, so nothing was changed. Please try again in a little while.";
const SOMETHING_WRONG = "Something went wrong. Please try again.";
const TOO_MANY_CHANGES =
  "That was too many changes in a short time. Wait a minute, then try again.";
const UNSURE =
  "This journal is in your account, but this device can't tell whether it was changed there after you wrote this. What you wrote is still here, and the version in your account has not been replaced.";
/** What its form says of it as it opens, while it waits as gone. */
const GONE =
  "This journal is no longer in your account. What you wrote is still here, and you can save it as a new journal.";
const ID = "caaaaaaaaaaaaaaaaaaaaaaaa";
const WAS_OS = Platform.OS;

const journals = () => useJournals.getState();
let server: GoalsServer;
let stopSync: () => void;
beforeEach(async () => {
  server = new GoalsServer();
  mockSend.mockReset().mockImplementation(server.send);
  resetAgreementPrompt();
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
    resetSync();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  stopSync();
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** The rows of Saved › Journals as they are spoken. */
const rows = () =>
  within(screen.getByTestId("screen-journals"))
    .getAllByTestId(/^journal-(?!new$)[a-z0-9]+$/)
    .map((c) => c.props.accessibilityLabel as string);

/**
 * Retreat, changed to Silent retreat while the website was down: 1.4 took the host's answers
 * for the account's, and the change waits as gone from the account. Then the website is back,
 * with the entry as it was; or (`offline`) the phone has no internet by then, or (an ApiError)
 * the website refuses everything so.
 */
async function changedDuringTheOutage(
  offline: boolean | ApiError = false,
  os: "ios" | "android" = "ios",
): Promise<void> {
  server.write({ id: ID, title: "Retreat", date: "2026-11-20", body: "Quiet days." });
  if (os === "ios") await openAt("/saved/journals");
  else {
    // Android: its own routes, and the journal's menu is the app's own sheet, not the system's.
    await renderRouter(routesOn("android"), { initialUrl: "/" });
    await settle();
    await act(async () => router.navigate("/saved/journals"));
    await settle();
  }
  await press(`journal-${ID}`);
  if (os === "ios") {
    const sheet = jest
      .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
      .mockImplementation(() => undefined);
    await press("journal-more");
    const [config, pick] = sheet.mock.lastCall!;
    await act(async () => pick((config.options as string[]).indexOf("Edit")));
  } else {
    await settle();
    await press("journal-more");
    await settle(500);
    await press("journal-menu-edit");
  }
  await settle();
  await type("journal-title", "Silent retreat");
  const kept = server.entries;
  server.entries = [];
  await press("journal-save");
  await settle();
  expect(findJournal(journals(), ID)).toMatchObject({ waits: { why: "missing" } });
  server.entries = kept;
  if (offline) server.down = offline === true ? OFFLINE : offline;
  await back();
}

/** As 1.4 kept it: without what this phone last had of the account (round 3). */
const keptBy14 = () =>
  act(async () =>
    useJournals.setState((s) => ({
      waiting: s.waiting.map(({ was: _was, seen: _seen, ...w }) => w),
    })),
  );

it("the account lists it again: the change goes by itself, and the row says nothing more", async () => {
  await changedDuringTheOutage();
  quiet();
  // Back on Saved › Journals, opened anew: its list is read.
  await back();
  await openAt("/saved/journals");
  await settle(3000);
  expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat", body: "Quiet days." }]);
  expect(server.asked("POST")).toEqual([]);
  expect(journals().waiting).toEqual([]);
  expect(rows()).toHaveLength(1);
  expect(rows()[0]).toContain("Silent retreat");
  expect(rows()[0]).not.toContain(NOT_THERE);
});

it("Save as a new journal without the internet: it stays, and says once that it needs it", async () => {
  await changedDuringTheOutage(true);
  await openAt("/saved/journals");
  await settle(3000);
  expect(rows()).toEqual([expect.stringContaining(NOT_THERE)]);
  await press(`journal-${journalsHere(journals())[0]!.id}`);
  quiet();
  await press("journal-as-new");
  await settle(3000);
  expect(said().filter((s) => s === NOTHING_CHANGED)).toHaveLength(1);
  expect(findJournal(journals(), ID)).toMatchObject({
    title: "Silent retreat",
    waits: { is: "new", why: "missing" },
  });
  expect(server.asked("POST")).toEqual([]);
  // Online again, pressed again: asked for by its id, and the words arrive.
  server.down = null;
  quiet();
  await press("journal-as-new");
  await settle(3000);
  expect(said()).toContain("Journal saved.");
  expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
  expect(server.asked("POST")).toEqual([]);
});

describe.each(["ios", "android"] as const)("on %s", (os) => {
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    // TalkBack's own call: heard as the same words.
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) =>
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
      );
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: WAS_OS, configurable: true });
  });

  it.each([
    ["a fault of the server", new ApiError("server_error", 500), SOMETHING_WRONG],
    ["too many at once", TOO_MANY, TOO_MANY_CHANGES],
  ] as const)(
    "Save as a new journal while the look-up is refused for %s: it stays, and says once why",
    async (_, refusal, words) => {
      // Back on the journal's page, in the same app (another would hear its own words too); the
      // website is in trouble by then, and the journal cannot be read by its id either.
      await changedDuringTheOutage(refusal, os);
      await settle(3000);
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(/no longer in your account/);
      quiet();
      await press("journal-as-new");
      await settle(3000);
      expect(said()).toEqual([words]);
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(/no longer in your account/);
      expect(findJournal(journals(), ID)).toMatchObject({
        title: "Silent retreat",
        waits: { is: "new", why: "missing" },
      });
      expect(server.asked("POST")).toEqual([]);
      // Answered again, pressed again: the words arrive.
      server.down = null;
      quiet();
      await press("journal-as-new");
      await settle(3000);
      expect(said()).toEqual(["Journal saved."]);
      expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
      expect(server.asked("POST")).toEqual([]);
    },
  );

  it("kept by 1.4, Save as a new journal finds it in the account: nothing is sent; the page says once only what is known (round 3)", async () => {
    await changedDuringTheOutage(false, os);
    await keptBy14();
    server.log = [];
    await settle(3000);
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(/no longer in your account/);
    quiet();
    await press("journal-as-new");
    await settle(3000);
    expect(said()).toEqual([UNSURE]);
    // The member chooses: the words say nothing of a change elsewhere, nor of a newer version.
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(
      `${UNSURE}Open my versionKeep my version as a new journalDiscard what I wrote`,
    );
    expect(screen.getByTestId("journal-waits")).not.toHaveTextContent(/changed elsewhere|newer/);
    // The account's words are shown meanwhile; nothing was written over them.
    expect(screen.getByRole("header", { name: "Retreat" })).toBeTruthy();
    expect(server.log).toEqual([`GET /me/journal/${ID}`]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Retreat", body: "Quiet days." }]);
    expect(findJournal(journals(), ID)).toMatchObject({ waits: { is: "change", why: "unsure" } });
    expect(journals().waiting).toMatchObject([{ fields: { title: "Silent retreat" } }]);
  });

  it("kept by 1.4 and in fact unchanged: listed again, nothing is sent, and its page says once only what is known (round 3)", async () => {
    await changedDuringTheOutage(false, os);
    await keptBy14();
    server.log = [];
    // Back on Saved › Journals, its list read again: the entry is there, as it was.
    await back();
    await act(async () => void (await refreshJournals()));
    await settle(3000);
    expect(server.asked("PATCH")).toEqual([]);
    expect(server.asked("POST")).toEqual([]);
    expect(rows()).toEqual([
      expect.stringMatching(
        /^Retreat\..*Your changes are not in your account\. Open it to see why\.$/,
      ),
    ]);
    quiet();
    await press(`journal-${ID}`);
    await settle();
    expect(said()).toEqual([UNSURE]);
    expect(screen.getByRole("header", { name: "Retreat" })).toBeTruthy();
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(
      `${UNSURE}Open my versionKeep my version as a new journalDiscard what I wrote`,
    );
    // Open my version: the form has the member's words, and the way back to the account's.
    quiet();
    await press("journal-open-mine");
    await settle();
    // The form says once why it waits, as it opens.
    expect(said()).toEqual([UNSURE]);
    expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Silent retreat");
    expect(screen.getByTestId("journal-waits")).toHaveTextContent(
      `${UNSURE}Keep my version as a new journalOpen the version in your account`,
    );
    await press("journal-open-account");
    await settle();
    expect(screen.getByRole("header", { name: "Retreat" })).toBeTruthy();
    expect(server.asked("PATCH")).toEqual([]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Retreat", body: "Quiet days." }]);
  });

  /** Edit, from the journal's page: the system's sheet on the iPhone, the app's menu on Android. */
  async function openEdit() {
    quiet();
    if (os === "ios") {
      const sheet = jest
        .spyOn(ActionSheetIOS, "showActionSheetWithOptions")
        .mockImplementation(() => undefined);
      await press("journal-more");
      const [config, pick] = sheet.mock.lastCall!;
      await act(async () => pick((config.options as string[]).indexOf("Edit")));
    } else {
      await settle();
      await press("journal-more");
      await settle(500);
      await press("journal-menu-edit");
    }
    // The form says once why it waits, as it opens: on Android once what was said before it has
    // been heard (src/a11y/heard.ts: TalkBack tells nothing of its end).
    for (let s = 0; s < 15 && !said().length; s++) await settle(1000);
    expect(said()).toEqual([GONE]);
  }

  it.each([
    ["Save as a new journal", "journal-as-new"],
    ["Save", "journal-save"],
  ])(
    "kept by 1.4, %s on its form finds it in the account: nothing is sent; the form says once only what is known (round 4)",
    async (_, button) => {
      await changedDuringTheOutage(false, os);
      await keptBy14();
      server.log = [];
      await settle(3000);
      await openEdit();
      expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Silent retreat");
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(
        /no longer in your account.*Save as a new journal$/,
      );
      quiet();
      await press(button);
      await settle(3000);
      expect(said()).toEqual([UNSURE]);
      // The form stays, with the member's words, and their choice.
      expect(screen.getByTestId("journal-title")).toHaveDisplayValue("Silent retreat");
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(
        `${UNSURE}Keep my version as a new journalOpen the version in your account`,
      );
      expect(server.log).toEqual([`GET /me/journal/${ID}`]);
      expect(server.entries).toMatchObject([{ id: ID, title: "Retreat", body: "Quiet days." }]);
      expect(journals().waiting).toMatchObject([
        { id: ID, fields: { title: "Silent retreat" }, why: "unsure" },
      ]);
    },
  );

  it.each([
    ["Save as a new journal", "journal-as-new"],
    ["Save", "journal-save"],
  ])(
    "%s on its form, the account has it: the form's words arrive as a change, and it is said once (round 4)",
    async (_, button) => {
      await changedDuringTheOutage(false, os);
      server.log = [];
      await settle(3000);
      await openEdit();
      await type("journal-body", "Quiet days, in silence.");
      quiet();
      await press(button);
      await settle(3000);
      expect(said()).toEqual(["Journal saved."]);
      expect(server.log[0]).toBe(`GET /me/journal/${ID}`);
      expect(server.asked("POST")).toEqual([]);
      expect(server.entries).toMatchObject([
        { id: ID, title: "Silent retreat", body: "Quiet days, in silence." },
      ]);
      expect(server.entries).toHaveLength(1);
      expect(journals().waiting).toEqual([]);
    },
  );

  it.each([
    ["Save as a new journal", "journal-as-new"],
    ["Save", "journal-save"],
  ])(
    "%s on its form without the internet: it still waits as gone, with the form's words, and says once that it needs the internet (round 4)",
    async (_, button) => {
      await changedDuringTheOutage(true, os);
      await settle(3000);
      await openEdit();
      await type("journal-body", "Quiet days, in silence.");
      quiet();
      await press(button);
      await settle(3000);
      expect(said()).toEqual([NOTHING_CHANGED]);
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(/no longer in your account/);
      expect(journals().waiting).toMatchObject([
        {
          ...{ id: ID, why: "missing", base: null },
          fields: { title: "Silent retreat", body: "Quiet days, in silence." },
        },
      ]);
      // Online again, the list is read: the words go, as a change; nothing is made anew.
      server.down = null;
      await act(async () => void (await refreshJournals()));
      await settle(3000);
      expect(server.entries).toMatchObject([
        { id: ID, title: "Silent retreat", body: "Quiet days, in silence." },
      ]);
      expect(server.asked("POST")).toEqual([]);
      expect(journals().waiting).toEqual([]);
    },
  );

  it.each([
    ["a fault of the server", new ApiError("server_error", 500), SOMETHING_WRONG],
    ["too many at once", TOO_MANY, TOO_MANY_CHANGES],
  ] as const)(
    "Save on its form while the look-up is refused for %s: it stays, and says once why, never that it goes by itself (round 4)",
    async (_, refusal, words) => {
      await changedDuringTheOutage(refusal, os);
      await settle(3000);
      await openEdit();
      quiet();
      await press("journal-save");
      await settle(3000);
      expect(said()).toEqual([words]);
      expect(screen.getByTestId("journal-waits")).toHaveTextContent(/no longer in your account/);
      expect(server.asked("POST")).toEqual([]);
      // Answered again, pressed again: the words arrive.
      server.down = null;
      quiet();
      await press("journal-save");
      await settle(3000);
      expect(said()).toEqual(["Journal saved."]);
      expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
      expect(server.asked("POST")).toEqual([]);
    },
  );
});
