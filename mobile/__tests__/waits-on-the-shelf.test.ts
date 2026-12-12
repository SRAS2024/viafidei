/**
 * What a member saved without internet, and a login that ends before it has gone: it waits on
 * their shelf (src/account/shelf.ts), is shown to and sent for nobody else, and reaches their
 * account once when they are back, also where the app was stopped anywhere in between. Newer words
 * from elsewhere stand. Whole phones (support/phones.ts); shelf.test.ts has the same for what
 * follows a member's account by itself.
 */
import { hasAccount, TODAY } from "./support/deeds";
import { pass, Phone, PHONE_TIME, type App } from "./support/phones";
import { logIn, logOut, stoppedAnywhere, World } from "./support/stopped";
import { Website, type Member } from "./support/website";

// Each stop is a run of its own, with three openings of the app, and other runs share the machine.
jest.setTimeout(600_000);
beforeEach(() => void jest.useFakeTimers(PHONE_TIME));
afterEach(() => jest.useRealTimers());

/* eslint-disable @typescript-eslint/no-require-imports */
/** What the forms call, in the app that was opened last. */
const acts = () => ({
  ...(require("@/journal/actions") as typeof import("@/journal/actions")),
  ...(require("@/goals/actions") as typeof import("@/goals/actions")),
  ...(require("@/milestones/actions") as typeof import("@/milestones/actions")),
  ...(require("@/store/journals") as typeof import("@/store/journals")),
  ...(require("@/store/goals") as typeof import("@/store/goals")),
  ...(require("@/store/milestones") as typeof import("@/store/milestones")),
  ...(require("@/support/send") as typeof import("@/support/send")),
  ...(require("@/store/support") as typeof import("@/store/support")),
});
/* eslint-enable @typescript-eslint/no-require-imports */

const EMPTY = { title: "", body: "", date: TODAY };
const NO_GOAL = { title: "", description: "", dueDate: null };

/** The website of these tests records milestones too, each of them once. */
function takesMilestones({ words }: Member): void {
  const { send } = words;
  words.send = async (method, url, sent) => {
    if (method !== "POST" || url !== "/me/milestones") return send(method, url, sent);
    const { slug, title, description = null } = sent as Record<string, string | null>;
    let there = words.milestones.find((m) => m.slug === slug);
    if (!there) {
      there = { id: `m-${words.milestones.length}`, slug: slug!, title: title!, goalId: null };
      words.milestones.push(Object.assign(there, { tier: "personal", description }));
    }
    return { milestone: { ...there } };
  };
}

function journal(title: string, goalId: string | null = null): void {
  const { saveJournal, newDraftKey } = acts();
  const key = newDraftKey(goalId);
  void saveJournal({
    fields: { ...EMPTY, title },
    opened: EMPTY,
    entry: null,
    id: null,
    goalId,
    key,
  });
}

/** Without internet: a journal, a goal with a step and a journal of its own, and a milestone. */
function writes(app: App): void {
  const { saveGoal, writeStep, addStep, savePersonal } = acts();
  journal("Emma's retreat");
  const fields = { ...NO_GOAL, title: "Emma's fast" };
  void saveGoal({ fields, opened: NO_GOAL, goal: null, id: null, completed: false });
  const { id } = app.useGoals.getState().waiting.at(-1)!;
  writeStep(id, "Emma's bread");
  void addStep(id);
  journal("Emma's first day", id);
  void savePersonal({ fields: { title: "Emma's vows", description: "" }, id: null });
}
const WRITTEN = [
  "Emma's bread",
  "Emma's fast",
  "Emma's first day",
  "Emma's retreat",
  "Emma's vows",
];

/** Those of them that her lists show. */
function shown(app: App): string[] {
  const { journalsHere, goalsHere, milestonesHere } = acts();
  const goals = goalsHere(app.useGoals.getState()).current;
  return [
    ...journalsHere(app.useJournals.getState()).map((j) => j.title),
    ...goals.flatMap((g) => [g.title, ...g.checklist.map((s) => s.label)]),
    ...milestonesHere(app.useMilestones.getState()).map((m) => m.title),
  ].filter((title) => WRITTEN.includes(title));
}
/** Those that her account has, as often as it has them. */
const inAccount = ({ words }: Member): string[] =>
  [
    ...words.entries.map((e) => e.title),
    ...words.rows.flatMap((g) => [g.title, ...g.checklist.map((s) => s.label)]),
    ...words.milestones.map((m) => m.title),
  ].filter((title) => WRITTEN.includes(title));

/** Her account has each of them once, the journal with its goal, and nothing waits any more. */
function arrived(app: App, emma: Member): void {
  expect(app.who()).toBe(emma.id);
  expect(inAccount(emma).sort()).toEqual(WRITTEN);
  const goal = emma.words.rows.find((g) => g.title === "Emma's fast")!;
  const ofIt = emma.words.entries.find((e) => e.title === "Emma's first day")!;
  expect(ofIt.goalId).toBe(goal.id);
  for (const store of [app.useJournals, app.useGoals, app.useMilestones]) {
    expect(store.getState().waiting).toEqual([]);
  }
  expect(app.useGoals.getState().waitingSteps).toEqual([]);
}

describe("what was saved without internet, when the login ends", () => {
  let website: Website;
  let [emma, marcus]: Member[] = [];
  let phone: Phone;
  let app: App;
  beforeEach(async () => {
    website = new Website();
    emma = hasAccount(website.join("Emma"));
    marcus = hasAccount(website.join("Marcus"));
    for (const m of [emma, marcus]) takesMilestones(m);
    phone = new Phone(website);
    app = await phone.open();
    await logIn(app, emma);
  });
  afterEach(() => phone.close());

  it("waits for its member, is nobody else's, and goes once when they are back", async () => {
    await phone.internet(false);
    writes(app);
    await pass(5000);
    expect(shown(app).sort()).toEqual(WRITTEN);
    await logOut(app);
    for (const store of [app.useJournals, app.useGoals, app.useMilestones]) {
      expect(JSON.stringify(store.getState())).not.toMatch(/emma/i);
    }
    await phone.internet(true);
    await logIn(app, marcus!);
    expect(app.memory()).not.toMatch(/emma/i);
    expect(marcus!.heard.join("\n")).not.toMatch(/emma/i);
    await logOut(app);
    expect(inAccount(emma!)).toEqual([]);

    await logIn(app, emma!);
    arrived(app, emma!);
    expect(shown(app).sort()).toEqual(WRITTEN);
    expect(phone.storage.has(`viafidei-shelf.${emma!.id}`)).toBe(false);
  });

  it("is there once, where the account had taken it and no answer came before the end", async () => {
    const answers = phone.hold(/^POST \/me\/(journal|goals|milestones)/, "after");
    writes(app);
    await pass(2000);
    await logOut(app);
    expect(app.who()).toBeNull();
    // Her account has the first of each kind, and this phone never heard of it.
    expect(inAccount(emma!)).toEqual(["Emma's retreat", "Emma's fast", "Emma's vows"]);
    answers();
    await pass(1000);
    await logIn(app, emma!);
    arrived(app, emma!);
  });

  it("a change, while newer words came from elsewhere: both stay, and she chooses", async () => {
    const { refreshJournals, findJournal, saveJournal } = acts();
    emma!.words.write({ id: "journalofemma00000000001", title: "Advent", body: "One." });
    await refreshJournals();
    const entry = findJournal(app.useJournals.getState(), "journalofemma00000000001")!;
    const opened = { title: entry.title, body: entry.body, date: entry.date };
    await phone.internet(false);
    const { id, goalId = null } = entry;
    void saveJournal({
      fields: { ...opened, body: "One. Two." },
      opened,
      entry,
      id,
      goalId,
      key: id,
    });
    await pass(5000);
    await logOut(app);
    emma!.words.revise(id, { body: "One. Three pages." });
    await phone.internet(true);
    await logIn(app, emma!);
    expect(emma!.words.entries.find((e) => e.id === id)).toMatchObject({
      body: "One. Three pages.",
    });
    expect(app.useJournals.getState().waiting).toMatchObject([
      { id, fields: { body: "One. Two." }, why: "changed" },
    ]);
  });
});

describe("an answer that comes after the login ended", () => {
  let website: Website;
  let [emma, marcus]: Member[] = [];
  let phone: Phone;
  let app: App;
  beforeEach(async () => {
    website = new Website();
    emma = hasAccount(website.join("Emma"));
    marcus = hasAccount(website.join("Marcus"));
    for (const m of [emma, marcus]) takesMilestones(m);
    phone = new Phone(website);
    app = await phone.open();
    await logIn(app, emma);
  });
  afterEach(() => phone.close());
  /** Within the time that a request has for its answer. */
  const leaves = () => Promise.all([app.account.signOut("account.signedOut"), pass(2000)]);
  const enters = (m: Member) => Promise.all([app.account.signIn(m.email, m.password), pass(2000)]);

  it("of another member's round: what she had waiting here goes by itself", async () => {
    await phone.internet(false);
    writes(app);
    await pass(5000);
    await logOut(app);
    await phone.internet(true);
    await logIn(app, marcus!);
    const answers = phone.hold(/^POST \/me\/(journal|goals|milestones)/, "after");
    const { saveGoal, savePersonal } = acts();
    journal("Marcus's retreat");
    void saveGoal({
      fields: { ...NO_GOAL, title: "Marcus's fast" },
      opened: NO_GOAL,
      goal: null,
      id: null,
      completed: false,
    });
    void savePersonal({ fields: { title: "Marcus's vows", description: "" }, id: null });
    await pass(1000);
    await leaves();
    await enters(emma!);
    expect(inAccount(emma!)).toEqual([]);
    answers();
    // The app is just left open.
    await pass(60_000);
    arrived(app, emma!);
    expect(emma!.heard.join("\n")).not.toMatch(/marcus/i);
  });

  const REQUEST = { name: "", email: "", subject: "The bells", message: "They ring at night." };
  /** Her request is filed, and its answer is on the way until what this gives is called. */
  const asks = async () => {
    const { sendSupport, keepSupportWords } = acts();
    const { subject, message } = REQUEST;
    phone.answer(/^POST \/support/, {
      status: 201,
      body: { ok: true, outcome: "filed", number: 41 },
    });
    const answers = phone.hold(/^POST \/support/, "after");
    keepSupportWords(emma!.id, { subject, message });
    const outcome = sendSupport(emma!.id, REQUEST);
    await pass(1000);
    return async () => {
      answers();
      await pass(1000);
      expect(await outcome).toEqual({ kind: "filed", number: 41 });
    };
  };
  const onShelf = () => phone.storage.get(`viafidei-shelf.${emma!.id}`) ?? "";

  it.each([
    ["she logged out", leaves],
    [
      "it was ended from elsewhere",
      async () => {
        website.endLogins(emma!);
        await acts().refreshJournals();
        await pass(1000);
      },
    ],
  ])(
    "of her request to the support desk, %s: it does not come back as a draft",
    async (_, ends) => {
      const answer = await asks();
      await ends();
      expect(app.who()).toBeNull();
      expect(onShelf()).toContain("The bells");
      await answer();
      expect(onShelf()).not.toMatch(/bells|"support"/);
      // Also when the app is closed in between.
      app = await phone.open();
      await enters(emma!);
      expect(acts().useSupport.getState()).toMatchObject({ sent: null, typed: { message: "" } });
    },
  );

  it("of her request, with more written since and a goal that waits: both are still there", async () => {
    const answer = await asks();
    acts().keepSupportWords(emma!.id, { message: "They ring at night, and at noon." });
    phone.lose(/^POST \/me\/goals/, Infinity);
    const fields = { ...NO_GOAL, title: "Emma's fast" };
    void acts().saveGoal({ fields, opened: NO_GOAL, goal: null, id: null, completed: false });
    await pass(1000);
    await leaves();
    await answer();
    expect(onShelf()).toContain("Emma's fast");
    await enters(emma!);
    expect(acts().useSupport.getState()).toMatchObject({
      sent: null,
      typed: { message: "They ring at night, and at noon." },
    });
    expect(shown(app)).toEqual(["Emma's fast"]);
  });

  it("of her request, when she is back already: the form is empty", async () => {
    const answer = await asks();
    await leaves();
    await enters(emma!);
    expect(acts().useSupport.getState().typed.message).toBe(REQUEST.message);
    await answer();
    expect(acts().useSupport.getState()).toMatchObject({ sent: null, typed: { message: "" } });
  });
});

describe("with the app stopped anywhere", () => {
  /** A phone on which she has written, offline. */
  async function written(world: World, out: boolean): Promise<Phone> {
    takesMilestones(world.emma);
    const app = await world.phone.open();
    await logIn(app, world.emma);
    await world.phone.internet(false);
    writes(app);
    await pass(5000);
    if (out) await logOut(app);
    world.phone.close();
    return world.phone;
  }
  const once = async (app: App, { emma }: World) => {
    if (app.who() === null) await logIn(app, emma);
    await pass(5000);
    arrived(app, emma);
  };
  /** Offline: each of them stands in her lists, or her account has it. */
  const nothingLost = (app: App, { emma }: World) => {
    if (app.who() === null) return;
    const there = new Set([...shown(app), ...inAccount(emma)]);
    expect([...there].sort()).toEqual(WRITTEN);
  };

  it("as she logs out: each of them goes once", async () => {
    const stops = await stoppedAnywhere(
      await written(new World(), false),
      ({ emma }) => {
        takesMilestones(emma);
        return [emma];
      },
      (app) => app.account.signOut("account.signedOut"),
      nothingLost,
      once,
    );
    expect(stops).toBeGreaterThan(5);
  });

  it("as she logs in again: each of them goes once", async () => {
    const before = await written(new World(), true);
    before.online = true;
    const stops = await stoppedAnywhere(
      before,
      ({ emma }) => {
        takesMilestones(emma);
        return [];
      },
      (app, { emma }) => app.account.signIn(emma.email, emma.password),
      nothingLost,
      once,
    );
    expect(stops).toBeGreaterThan(12);
  });
});
