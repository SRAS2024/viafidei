/**
 * A login's end and a deletion, stopped anywhere (support/stopped.ts). Wherever that was, nothing
 * she made is lost or doubled, nothing of hers is ever another's, and nothing is left once the
 * account is deleted (src/account/door.ts, shelf.ts). See shelf.test.ts for the same without a
 * stop.
 */
import { allOf, NOTHING, shows } from "./support/deeds";
import { pass, PHONE_TIME, type App } from "./support/phones";
import {
  emmaIn,
  emmaLeft,
  hersOrNobodys,
  logIn,
  logOut,
  phoneAfter,
  stoppedAnywhere,
  type World,
} from "./support/stopped";

// Each stop is a run of its own, with three openings of the app, and other runs share the machine.
jest.setTimeout(600_000);
beforeEach(() => void jest.useFakeTimers(PHONE_TIME));
afterEach(() => jest.useRealTimers());

/** More than the phone takes in one value (src/store/phone.ts PIECE_MAX). */
const LONG = "A long journal. ".repeat(30_000);
const writesALot = (app: App) => {
  const { drafts, setDraft } = app.useJournals.getState();
  setDraft("new", { ...drafts.new!, body: LONG });
};

describe("Log out, stopped anywhere", () => {
  it.each([
    ["without internet", emmaIn],
    [
      "with more words than one value of the phone's storage takes",
      async (app: App, world: World) => {
        await emmaIn(app, world);
        writesALot(app);
        await pass(5000);
      },
    ],
  ])("%s: the same member finds everything again", async (_name, before) => {
    const start = await phoneAfter(before);
    const long = start.kept().includes(LONG.slice(0, 200));
    const stops = await stoppedAnywhere(
      start,
      ({ emma }) => [emma],
      (app) => app.account.signOut("account.signedOut"),
      hersOrNobodys,
      async (app, world) => {
        if (app.who() === null) await logIn(app, world.emma);
        world.allHers(app);
        expect(app.useJournals.getState().drafts.new!.body).toBe(long ? LONG : "");
      },
    );
    expect(stops).toBeGreaterThan(8);
  });

  it("and then another member: nothing of hers is his, and it is all there for her", async () => {
    const stops = await stoppedAnywhere(
      await phoneAfter(emmaIn),
      ({ emma }) => [emma],
      (app) => app.account.signOut("account.signedOut"),
      hersOrNobodys,
      async (app, world) => {
        if (app.who() !== null) await logOut(app);
        await logIn(app, world.marcus);
        world.nothingOfHers(app);
        await logOut(app);
        await logIn(app, world.emma);
        world.allHers(app);
      },
    );
    expect(stops).toBeGreaterThan(8);
  });

  it("the website had ended the login, and the launch that finds that is stopped", async () => {
    const stops = await stoppedAnywhere(
      await phoneAfter(emmaIn),
      () => [],
      async (_app, { phone }) => {
        // The launch itself, from its first moment.
        phone.online = true;
        const app = await phone.open();
        await pass(5000);
        expect(app.who()).toBeNull();
      },
      hersOrNobodys,
      async (app, world) => {
        expect(app.who()).toBeNull();
        await logIn(app, world.marcus);
        world.nothingOfHers(app);
        await logOut(app);
        await logIn(app, world.emma);
        world.allHers(app);
      },
      true,
    );
    expect(stops).toBeGreaterThan(8);
  });
});

it("Delete account, stopped anywhere: once the website has done it, nothing is left", async () => {
  let deleted = 0;
  const stops = await stoppedAnywhere(
    await phoneAfter(async (app, world) => {
      await emmaLeft(app, world);
      await logIn(app, world.emma);
    }),
    ({ emma }) => [emma, emma],
    (app, { emma }) => app.account.deleteAccount(emma.password),
    // As long as nobody has heard what became of it, what she has here is hers.
    (app, { emma }) => {
      if (app.who() === null) return;
      expect(app.who()).toBe(emma.id);
      expect(shows(app).typed).toEqual(allOf(emma).typed);
    },
    async (app, { website, emma, phone }) => {
      if (website.members.includes(emma)) {
        // It had not been asked yet.
        expect(app.who()).toBe(emma.id);
        expect(shows(app)).toMatchObject({
          typed: allOf(emma).typed,
          reminders: allOf(emma).reminders,
        });
        return;
      }
      deleted += 1;
      expect(app.who()).toBeNull();
      expect(shows(app)).toEqual(NOTHING);
      expect(phone.kept()).not.toMatch(/emma/i);
      expect(phone.kept()).not.toContain(emma.id);
      expect(phone.scheduled.size).toBe(0);
    },
  );
  expect(stops).toBeGreaterThan(8);
  expect(deleted).toBeGreaterThan(6);
});
