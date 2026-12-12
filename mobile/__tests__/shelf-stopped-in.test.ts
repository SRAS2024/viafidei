/**
 * A login's beginning, stopped anywhere (support/stopped.ts). Wherever that was, the one who comes
 * finds nothing of the other, and whoever comes back finds all of their own, once
 * (src/account/door.ts, shelf.ts). See shelf.test.ts for the same without a stop.
 */
import {
  accountOf,
  accountWithAll,
  allOf,
  clears,
  does,
  shows,
  typedBy,
  types,
} from "./support/deeds";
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

// Each stop is a run of its own, with three openings of the app, and other runs share the machine.
jest.setTimeout(600_000);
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

  it("the same member, who wrote anew before her shelf answered: all her words, each once", async () => {
    const SECOND = "second ";
    const stops = await stoppedAnywhere(
      await phoneAfter(emmaLeft),
      () => [],
      async (app, { emma, phone }) => {
        // Longer than a login waits for it.
        setTimeout(phone.silent(), 10_000);
        await app.account.signIn(emma.email, emma.password);
        types(app, emma, SECOND);
      },
      (app, { emma }) => {
        if (app.who() === null) return;
        expect(app.who()).toBe(emma.id);
        // In each form one of the two.
        expect(shows(app).typed).toHaveLength(typedBy(emma).length);
      },
      async (app, { emma, phone }) => {
        if (app.who() === null) await logIn(app, emma);
        const words: string[] = [];
        for (let left = shows(app).typed; left.length; left = shows(app).typed) {
          words.push(...left);
          clears(app, emma);
          await pass(1000);
          app.heard.state("active");
          await pass(5000);
        }
        const anew = words.filter((w) => w.includes(SECOND));
        expect(words.filter((w) => !anew.includes(w)).sort()).toEqual(typedBy(emma));
        // As many of these as the phone had by then: they were typed a moment ago.
        expect(typedBy(emma, SECOND)).toEqual(expect.arrayContaining(anew));
        expect(new Set(anew).size).toBe(anew.length);
        expect(shows(app)).toEqual({ ...allOf(emma), typed: [] });
        expect(accountOf(emma)).toEqual(accountWithAll(emma));
        expect(phone.storage.has(`viafidei-shelf.${emma.id}`)).toBe(false);
      },
    );
    expect(stops).toBeGreaterThan(12);
  });

  it("just before the shelf is emptied: what she has taken away since does not come back", async () => {
    const { emma, website } = new World();
    const phone = (await phoneAfter(emmaLeft)).copy(website);
    const shelf = `viafidei-shelf.${emma.id}`;
    // The phone takes its time with what it keeps; the website does not.
    phone.slow = 3000;
    let app = await phone.open();
    void app.account.signIn(emma.email, emma.password);
    await pass(1000);
    expect(shows(app)).toEqual(allOf(emma));
    expect(accountOf(emma)).toEqual(accountWithAll(emma));
    app.useJournals.getState().setDraft("new", null);
    // Closed as soon as the phone has noted that all of it was given back.
    const noted = () => /"returned":\["/.test(phone.storage.get("viafidei-account") ?? "");
    for (let s = 0; s < 60 && !noted(); s++) await pass(500);
    expect([noted(), phone.storage.has(shelf)]).toEqual([true, true]);
    phone.close();
    // On another device she takes away what this one had sent.
    emma.favorites = emma.favorites.filter((f) => f.slug !== "emma-new");
    emma.readings = [];
    phone.slow = 0;
    app = await phone.open();
    await pass(5000);
    const { typed, ...rest } = allOf(emma);
    const left = { favorites: ["emma-kept"], readings: [] };
    expect(shows(app)).toEqual({
      ...{ ...rest, ...left },
      typed: typed.filter((t) => t !== "Emma's journal"),
    });
    expect(accountOf(emma)).toEqual({ ...accountWithAll(emma), ...left });
    expect(phone.storage.has(shelf)).toBe(false);
    phone.close();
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
