/**
 * A login's beginning, stopped anywhere (support/stopped.ts). Wherever that was, the one who comes
 * finds nothing of the other, and whoever comes back finds all of their own, once
 * (src/account/door.ts, shelf.ts). See shelf.test.ts for the same without a stop.
 */
import { does } from "./support/deeds";
import { pass, PHONE_TIME } from "./support/phones";
import {
  emmaIn,
  emmaLeft,
  hersOrNobodys,
  hisOrNobodys,
  logIn,
  logOut,
  phoneAfter,
  stoppedAnywhere,
  World,
} from "./support/stopped";

// Each stop is a run of its own, with three openings of the app.
jest.setTimeout(180_000);
beforeEach(() => void jest.useFakeTimers(PHONE_TIME));
afterEach(() => jest.useRealTimers());

describe("Log in, stopped anywhere", () => {
  it("another member: he finds nothing of hers, and she all of it", async () => {
    const stops = await stoppedAnywhere(
      await phoneAfter(emmaLeft),
      () => [],
      (app, { marcus }) => app.account.signIn(marcus.email, marcus.password),
      hisOrNobodys,
      async (app, world) => {
        if (app.who() === null) await logIn(app, world.marcus);
        world.nothingOfHers(app);
        await logOut(app);
        await logIn(app, world.emma);
        world.allHers(app);
      },
    );
    expect(stops).toBeGreaterThan(12);
  });

  it("the same member: everything once, and it is sent", async () => {
    const stops = await stoppedAnywhere(
      await phoneAfter(emmaLeft),
      () => [],
      (app, { emma }) => app.account.signIn(emma.email, emma.password),
      hersOrNobodys,
      async (app, world) => {
        if (app.who() === null) await logIn(app, world.emma);
        world.allHers(app);
      },
    );
    expect(stops).toBeGreaterThan(12);
  });

  it("the same member, whose login has ended by the next launch, and another one comes first", async () => {
    const stops = await stoppedAnywhere(
      await phoneAfter(emmaLeft),
      () => [],
      (app, { emma }) => app.account.signIn(emma.email, emma.password),
      (app, world) => {
        hersOrNobodys(app, world);
        world.website.endLogins(world.emma);
      },
      async (app, world) => {
        expect(app.who()).toBeNull();
        await logIn(app, world.marcus);
        expect(app.memory()).not.toMatch(/emma/i);
        expect(world.marcus.heard.join("\n")).not.toMatch(/emma/i);
        await logOut(app);
        await logIn(app, world.emma);
        world.allHers(app);
      },
    );
    expect(stops).toBeGreaterThan(12);
  });

  it("a launch that finds another one's login than the member saved here", async () => {
    const stops = await stoppedAnywhere(
      await phoneAfter(async (app, world) => {
        await emmaIn(app, world);
        // The storage is full as she leaves and he comes in; the Keychain is not.
        world.phone.full = true;
        await logOut(app);
        await world.phone.internet(true);
        await logIn(app, world.marcus);
      }),
      ({ emma, marcus }) => [emma, marcus],
      async (_app, { phone }) => {
        const app = await phone.open();
        await pass(5000);
        expect(app.who()).not.toBeNull();
      },
      hisOrNobodys,
      async (app, world) => {
        world.nothingOfHers(app);
        await logOut(app);
        await logIn(app, world.emma);
        world.allHers(app);
      },
      true,
    );
    expect(stops).toBeGreaterThan(12);
  });

  it("after a phone that was full took only a part of who came and went", async () => {
    // It has her things. Then it is full while she leaves and he comes and does as much.
    const start = await phoneAfter(async (app, world) => {
      await emmaIn(app, world);
      world.phone.full = true;
      await logOut(app);
      await world.phone.internet(true);
      await logIn(app, world.marcus);
    });
    // As many writings as his coming in takes.
    for (let n = 1; n < 36; n++) {
      const world = new World();
      const { website, emma, marcus } = world;
      const phone = (world.phone = start.copy(website));
      for (const { email, password } of [emma, marcus]) {
        await website.answer("POST", "/auth/login", { email, password }, null);
      }
      // There is room for some of it, and then none again, while he leaves and she comes back.
      phone.stopAt(n);
      await phone.open();
      does(phone.app!, marcus);
      await pass(20_000);
      expect(phone.app!.life.on).toBe(false);
      phone.stopAt(Infinity);
      phone.full = true;
      const full = await phone.open();
      await pass(5000);
      if (full.who() !== null) await logOut(full);
      await logIn(full, emma);
      expect(full.who()).toBe(emma.id);
      expect(full.memory()).not.toMatch(/marcus/i);
      phone.close();
      // Whatever the phone has by now, hers is hers alone, and so is his.
      phone.full = false;
      const app = await phone.open();
      await pass(5000);
      expect(app.who()).toBe(emma.id);
      expect(app.memory()).not.toMatch(/marcus/i);
      expect(emma.heard.join("\n")).not.toMatch(/marcus/i);
      await logOut(app);
      await logIn(app, marcus);
      expect(app.memory()).not.toMatch(/emma/i);
      expect(marcus.heard.join("\n")).not.toMatch(/emma/i);
      phone.close();
    }
  });
});
