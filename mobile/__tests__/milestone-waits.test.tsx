/**
 * Milestones recorded without internet, and those that the account did not take (1.4), through
 * the screen reader's tree: a preset stays in its row and a personal one closes its page, both
 * stand in the list with a word, can be changed and removed there, and go to the account once, by
 * themselves; what the account refused says why, also when the page is opened again.
 */
import { act, screen, within } from "expo-router/testing-library";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { refreshMilestones, resetMilestonesForTests } from "@/milestones/actions";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetMilestones, milestonesHere, useMilestones } from "@/store/milestones";
import { useSettings } from "@/store/settings";
import { resetSync, startAccountSync } from "@/sync/account";
import { BROKEN, MilestonesServer, OFFLINE, OLDER, TOO_MANY } from "./milestonesServer";
import {
  answer,
  comeBack,
  landedOn,
  listen,
  openAt,
  press,
  question,
  quiet,
  said,
  settle,
  stayedInTheApp,
  type,
} from "./support/app";
import { internet } from "./support/network";
import { back, onFullPhone, SAVED_NO_ANSWER as SAVED } from "./support/waits";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
let mockServer: MilestonesServer;
jest.mock("@/api/index", () => jest.requireActual("./milestonesServer").apiOf(() => mockServer));

jest.setTimeout(60_000);

const NOT_THERE = "Not in your account yet";
const NOT_YET = "Milestones aren't available yet.";
/** The phone stays online in these tests: Via Fidei gives no answer (round 4, round 2). */
const NOT_KEPT =
  "This is not in your account yet, and this device cannot keep it right now. Its storage may be full. Leave the app open until Via Fidei answers again, or free some space.";
const NOTHING_CHANGED =
  "Via Fidei isn't answering right now, so nothing was changed. Please try again in a little while.";
const BY_US =
  "This is not in your account yet because of a problem on our side. It is kept on this device and sent again by itself.";

const store = () => useMilestones.getState();
const waiting = () => store().waiting.map((w) => w.title);

let stopSync: () => void;
beforeEach(async () => {
  mockServer = new MilestonesServer();
  resetAgreementPrompt();
  resetMilestonesForTests();
  listen();
  await act(async () => {
    useSettings.setState({ locale: null, appearance: "light", church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetMilestones();
    resetSync();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  stopSync();
  await act(async () => {
    forgetMilestones();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** Profile › Milestones, on one of its three kinds. */
async function open(kind: "sacrament" | "spiritual" | "personal" = "sacrament") {
  const app = await openAt(`/profile/milestones?kind=${kind}`);
  quiet();
  return app;
}
const recordedHere = (slug: string) => screen.getByTestId(`preset-${slug}`).props;
/** The recorded ones as they are spoken, the first one first. */
const cards = () =>
  within(screen.getByTestId("screen-milestones"))
    .queryAllByTestId(/^milestone-.+-open$/)
    .map((c) =>
      [c.props.accessibilityLabel, c.props.accessibilityValue?.text].filter(Boolean).join(", "),
    );
/** The test id of the card that says `title`. */
const cardOf = (title: string) =>
  `milestone-${milestonesHere(store()).find((m) => m.title === title)!.id}`;
/** Writes a personal one and saves it. */
async function write(title: string, description = "") {
  await press("milestone-add");
  await settle();
  await type("milestone-title", title);
  if (description) await type("milestone-description", description);
  quiet();
  await press("milestone-save");
  await settle();
}
/** Opens the one that waits here as `title`, to change it. */
async function edit(title: string) {
  await press(`${cardOf(title)}-edit`);
  await settle();
}
const online = async () => {
  mockServer.down = null;
  await internet(true);
  await settle();
};
/** The next change is made, but its answer is lost, and nothing is reached from then on. */
const answerLost = () => {
  mockServer.loseAnswers = 1;
  mockServer.wait = (method) => {
    if (method === "POST" && mockServer.loseAnswers) mockServer.down = OFFLINE;
  };
};
const posts = () => mockServer.asked.filter((a) => a.startsWith("POST")).length;

describe("recorded without internet", () => {
  it("a preset stays where it is, says where it is now, and goes once, by itself", async () => {
    await open();
    mockServer.down = OFFLINE;
    await press("preset-baptism");
    await settle();
    expect(said()).toEqual([`Baptism. ${SAVED}`]);
    // The cursor is left on the row, which says the same as its card in the list.
    expect(landedOn()).toBeUndefined();
    expect(recordedHere("baptism")).toMatchObject({
      accessibilityLabel: "Baptism",
      accessibilityValue: { text: NOT_THERE },
      accessibilityState: { disabled: true },
    });
    // For the eye too, not by a sign alone.
    expect(within(screen.getByTestId("preset-baptism-waits")).getByText(NOT_THERE)).toBeTruthy();
    expect(cards()).toEqual([`Baptism, ${NOT_THERE}`]);
    // The internet is all that is missing: that is no failure.
    expect(screen.queryByTestId("preset-baptism-failure")).toBeNull();
    await press("preset-baptism");
    expect(waiting()).toEqual(["Baptism"]);
    quiet();
    await online();
    expect(mockServer.items).toMatchObject([{ tier: "sacrament", slug: "baptism" }]);
    expect(recordedHere("baptism").accessibilityValue).toEqual({ text: "Already recorded" });
    expect(cards()).toEqual(["Baptism"]);
    expect(waiting()).toEqual([]);
    const sent = posts();
    await comeBack();
    await settle();
    expect(posts()).toBe(sent);
    // It went by itself: nothing is said, and the cursor is where it was.
    expect(said()).toEqual([]);
    expect(landedOn()).toBeUndefined();
    stayedInTheApp();
  });

  it("one whose answer was lost is recorded once, and goes on waiting only until that is known", async () => {
    await open();
    answerLost();
    await press("preset-baptism");
    await settle();
    expect(said()).toEqual([`Baptism. ${SAVED}`]);
    expect(cards()).toEqual([`Baptism, ${NOT_THERE}`]);
    await online();
    expect(mockServer.items).toHaveLength(1);
    expect(cards()).toEqual(["Baptism"]);
    expect(waiting()).toEqual([]);
  });

  it("any number of personal ones: each in the list at once, the newest first, then sent in their order", async () => {
    mockServer.add("personal", "personal-0", "Our wedding", {
      createdAt: "2026-11-30T08:00:00.000Z",
    });
    const app = await open("personal");
    mockServer.down = OFFLINE;
    for (let i = 1; i <= 5; i++) {
      await write(`Day ${i}`, `At Saint Rita ${i}`);
      expect(app.getPathname()).toBe("/profile/milestones");
      expect(said()[0]).toBe(`Day ${i}. ${SAVED}`);
    }
    expect(cards()).toEqual([
      ...[5, 4, 3, 2, 1].map((i) => `Day ${i}, ${NOT_THERE}. At Saint Rita ${i}`),
      "Our wedding",
    ]);
    // The toggle counts them too.
    await press("milestones-kind-sacrament");
    await press("milestones-kind-personal");
    expect(said().at(-1)).toBe("6 milestones recorded.");
    mockServer.asked = [];
    await online();
    expect(mockServer.items.map((m) => m.title)).toEqual([
      "Our wedding",
      "Day 1",
      "Day 2",
      "Day 3",
      "Day 4",
      "Day 5",
    ]);
    expect(posts()).toBe(5);
    expect(cards().filter((c) => c.includes(NOT_THERE))).toEqual([]);
    expect(cards()).toHaveLength(6);
  });

  it("they also go on the return to the app, and after a pause while it stays open", async () => {
    await open("personal");
    mockServer.down = OFFLINE;
    await write("Day 1");
    mockServer.down = null;
    await comeBack();
    await settle();
    expect(mockServer.items).toHaveLength(1);
    mockServer.down = OFFLINE;
    await write("Day 2");
    mockServer.down = null;
    await settle(31_000);
    expect(mockServer.items).toHaveLength(2);
  });

  it("one can be changed here, and goes with the words of now", async () => {
    await open("personal");
    mockServer.down = OFFLINE;
    await write("My wedding", "In May");
    await edit("My wedding");
    const page = screen.getByTestId("screen-milestone-new");
    expect(within(page).getByRole("header", { name: "Edit milestone" })).toBeTruthy();
    expect(screen.getByTestId("milestone-title").props.value).toBe("My wedding");
    expect(screen.getByTestId("milestone-description").props.value).toBe("In May");
    // Nothing is wrong with it: only the internet is missing.
    expect(screen.queryByTestId("milestone-failure")).toBeNull();
    await type("milestone-title", "Our wedding");
    quiet();
    await press("milestone-save");
    await settle();
    expect(said()[0]).toBe(`Our wedding. ${SAVED}`);
    expect(cards()).toEqual([`Our wedding, ${NOT_THERE}. In May`]);
    mockServer.asked = [];
    await online();
    expect(mockServer.items).toMatchObject([{ title: "Our wedding", description: "In May" }]);
    expect(posts()).toBe(1);
    // In the account it is only removed, as on the website.
    expect(screen.queryByTestId(`${cardOf("Our wedding")}-edit`)).toBeNull();
  });

  it("one can be removed here, asked first as any other, and never reaches the account", async () => {
    await open("personal");
    mockServer.down = OFFLINE;
    await write("My wedding");
    await write("My jubilee");
    quiet();
    await press(`${cardOf("My wedding")}-remove`);
    expect(question().title).toBe("Remove milestone");
    const next = cardOf("My jubilee");
    await answer("Remove");
    await settle(1100);
    expect(said()).toEqual(["“My wedding” has been removed from your milestones."]);
    expect(landedOn()).toBe(`${next}-open`);
    expect(cards()).toEqual([`My jubilee, ${NOT_THERE}`]);
    await online();
    expect(mockServer.items.map((m) => m.title)).toEqual(["My jubilee"]);
  });

  it("one that had arrived without this phone's knowing, and is removed here, leaves the account too", async () => {
    await open("personal");
    answerLost();
    await write("My wedding");
    expect(mockServer.items).toHaveLength(1);
    expect(cards()).toEqual([`My wedding, ${NOT_THERE}`]);
    await press(`${cardOf("My wedding")}-remove`);
    await answer("Remove");
    await settle();
    expect(cards()).toEqual([]);
    await online();
    expect(mockServer.items).toEqual([]);
    expect(store().gone).toEqual([]);
    expect(cards()).toEqual([]);
  });

  it("removing what the account has needs the internet, and says so", async () => {
    mockServer.add("personal", "personal-1", "My wedding");
    await open("personal");
    mockServer.down = OFFLINE;
    await press("milestone-m1-remove");
    await answer("Remove");
    await settle();
    expect(said()).toEqual([NOTHING_CHANGED]);
    expect(screen.getByTestId("milestone-m1-failure")).toHaveTextContent(
      `${NOTHING_CHANGED}Try again`,
    );
    expect(cards()).toEqual(["My wedding"]);
  });
});

describe("what the account does not take", () => {
  it("a fault of the server: why stands in the form, then under the card, also when opened again", async () => {
    const app = await open("personal");
    mockServer.refusals = [BROKEN];
    await write("My wedding", "In May");
    expect(app.getPathname()).toBe("/profile/milestones/new");
    expect(said()).toEqual([BY_US]);
    expect(screen.getByTestId("milestone-failure")).toHaveTextContent(`${BY_US}Try again`);
    mockServer.down = OFFLINE;
    await back();
    expect(cards()).toEqual([`My wedding, ${NOT_THERE}. In May`]);
    expect(screen.getByTestId(`${cardOf("My wedding")}-failure`)).toHaveTextContent(
      `${BY_US}Try again`,
    );
    // The form of the next one is empty.
    await press("milestone-add");
    await settle();
    expect(screen.getByTestId("milestone-title").props.value).toBe("");
    await back();
    quiet();
    await edit("My wedding");
    // Why is said as the form opens, after its heading.
    expect(said()).toEqual([BY_US]);
    expect(screen.getByTestId("milestone-failure")).toHaveTextContent(`${BY_US}Try again`);
    mockServer.down = null;
    await press("milestone-retry");
    await settle();
    expect(app.getPathname()).toBe("/profile/milestones");
    expect(mockServer.items).toMatchObject([{ title: "My wedding", description: "In May" }]);
    expect(cards()).toEqual(["My wedding, In May"]);
  });

  it("Try again under a card sends it, and the cursor goes to the card as the button goes", async () => {
    await open("personal");
    mockServer.refusals = [TOO_MANY];
    await write("My wedding");
    mockServer.down = TOO_MANY;
    await back();
    const card = cardOf("My wedding");
    mockServer.down = null;
    quiet();
    await press(`${card}-retry`);
    await settle();
    expect(said()).toEqual(["“My wedding” has been recorded."]);
    expect(landedOn()).toBe(`${cardOf("My wedding")}-open`);
    expect(screen.queryByTestId(/^milestone-.+-failure$/)).toBeNull();
    expect(cards()).toEqual(["My wedding"]);
    expect(mockServer.items).toHaveLength(1);
  });

  it("a server without milestones: only what waits is shown, and it goes once they are there", async () => {
    await open("personal");
    mockServer.down = OLDER;
    await write("My wedding");
    await back();
    expect(screen.getByTestId("milestones-unavailable")).toHaveTextContent(NOT_YET);
    expect(screen.queryByTestId("milestones-kind")).toBeNull();
    expect(cards()).toEqual([`My wedding, ${NOT_THERE}`]);
    mockServer.down = null;
    await comeBack();
    await settle();
    expect(mockServer.items).toMatchObject([{ title: "My wedding" }]);
    expect(screen.getByTestId("milestones-kind")).toBeTruthy();
  });
});

describe("a phone that cannot keep it", () => {
  it("says so, and that it goes to the account as long as the app stays open", async () => {
    await open("personal");
    mockServer.down = OFFLINE;
    await onFullPhone(async () => {
      await press("milestone-add");
      await settle();
      await type("milestone-title", "My wedding");
      quiet();
      await press("milestone-save");
      await settle(4000);
      await settle();
      expect(said()).toEqual([NOT_KEPT]);
      expect(screen.getByTestId("draft-not-kept")).toHaveTextContent(NOT_KEPT);
      expect(screen.getByTestId("milestone-title").props.value).toBe("My wedding");
      // The list under the form has it, and says the same.
      await back();
      expect(cards()).toEqual([`My wedding, ${NOT_THERE}`]);
      expect(screen.getByTestId("draft-not-kept")).toHaveTextContent(NOT_KEPT);
      await online();
      expect(mockServer.items).toMatchObject([{ title: "My wedding" }]);
      expect(screen.queryByTestId("draft-not-kept")).toBeNull();
    });
  });
});

describe("the list", () => {
  it("an older answer never takes what waits off it", async () => {
    await open("personal");
    let arrive = () => {};
    mockServer.wait = (method) =>
      method === "GET" ? new Promise<void>((resolve) => (arrive = resolve)) : undefined;
    const asked = act(async () => void refreshMilestones());
    await asked;
    mockServer.down = OFFLINE;
    await write("My wedding");
    await act(async () => arrive());
    await settle();
    expect(cards()).toEqual([`My wedding, ${NOT_THERE}`]);
  });
});
