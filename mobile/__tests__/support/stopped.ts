/**
 * The app may be closed at any moment: by the person, by the system, by a flat battery. Here it is
 * stopped before every single writing of what it is doing (./phones.ts), opened again without
 * internet, and then with it: see shelf-stopped-out.test.ts and shelf-stopped-in.test.ts.
 */
import {
  accountAtFirst,
  accountOf,
  accountWithAll,
  allOf,
  does,
  hasAccount,
  NOTHING,
  shows,
} from "./deeds";
import { pass, Phone, type App } from "./phones";
import { Website, type Member } from "./website";

/** `going`, and everything that follows it. */
export async function settled<T>(going: Promise<T>): Promise<T> {
  going.catch(() => undefined);
  await pass(20_000);
  return going;
}
export const logIn = (app: App, m: Member) => settled(app.account.signIn(m.email, m.password));
export const logOut = (app: App) => settled(app.account.signOut("account.signedOut"));

/** Two members, and one phone. */
export class World {
  readonly website = new Website();
  readonly emma = hasAccount(this.website.join("Emma"));
  readonly marcus = hasAccount(this.website.join("Marcus"));
  phone = new Phone(this.website);

  /** Somebody else is in: nothing of Emma's is there, or was sent in his name. */
  nothingOfHers(app: App): void {
    expect(app.who()).toBe(this.marcus.id);
    expect(app.memory()).not.toMatch(/emma/i);
    expect(this.marcus.heard.join("\n")).not.toMatch(/emma/i);
    expect(shows(app)).toEqual({ ...NOTHING, favorites: ["marcus-kept", "marcus-unwanted"] });
    expect(accountOf(this.marcus)).toEqual(accountAtFirst(this.marcus));
  }

  /** Everything of Emma's is there, and her account has it, once. */
  allHers(app: App): void {
    expect(app.who()).toBe(this.emma.id);
    expect(shows(app)).toEqual(allOf(this.emma));
    expect(accountOf(this.emma)).toEqual(accountWithAll(this.emma));
    expect(this.phone.storage.has(`viafidei-shelf.${this.emma.id}`)).toBe(false);
  }
}

/**
 * Stops the app before the first writing to the phone in the course of `what`, then, from the
 * same beginning, before the second, and so on until nothing stops it. Each time the app is
 * opened again without internet, which `offline` is told, and then with it, which `after` is.
 * `launch`: `what` opens the app itself.
 */
export async function stoppedAnywhere(
  before: Phone,
  /** The logins that the website has by then, oldest first. */
  logins: (world: World) => Member[],
  what: (app: App, world: World) => Promise<unknown>,
  offline: (app: App, world: World) => void,
  after: (app: App, world: World) => Promise<void>,
  launch = false,
): Promise<number> {
  for (let n = 1; ; n++) {
    const world = new World();
    world.phone = before.copy(world.website);
    for (const { email, password } of logins(world)) {
      await world.website.answer("POST", "/auth/login", { email, password }, null);
    }
    const app = launch ? null : await world.phone.open();
    world.phone.stopAt(n);
    const going = what(app!, world);
    going.catch(() => undefined);
    await pass(20_000);
    const stopped = !world.phone.app!.life.on;
    // Undisturbed, it does what it should.
    if (!stopped) await going;
    world.phone.stopAt(Infinity);
    try {
      for (const online of [false, true]) {
        world.phone.online = online;
        const again = await world.phone.open();
        await pass(5000);
        if (online) await after(again, world);
        else offline(again, world);
      }
    } catch (e) {
      if (stopped && e instanceof Error) e.message = `Before writing ${n}: ${e.message}`;
      throw e;
    }
    world.phone.close();
    if (!stopped) return n;
  }
}

/** Nobody is in, so no page of a member's is drawn; what is here of one's own says whose it is. */
function nobodyIsIn(app: App, { emma }: World): void {
  expect(app.who()).toBeNull();
  const { useJournals, useGoals, useMilestones, useSavedReadings, usePrayerDays } = app;
  for (const store of [useJournals, useGoals, useMilestones, useSavedReadings, usePrayerDays]) {
    expect([emma.id, null]).toContain(store.getState().owner);
  }
}

/** Without internet: either nobody is in, or she is, and has all of it. */
export function hersOrNobodys(app: App, world: World): void {
  if (app.who() === null) return nobodyIsIn(app, world);
  expect(app.who()).toBe(world.emma.id);
  expect(shows(app)).toEqual(allOf(world.emma));
}

/** Without internet: either nobody is in, or he is, and nothing of hers is there. */
export function hisOrNobodys(app: App, world: World): void {
  if (app.who() === null) return nobodyIsIn(app, world);
  expect(app.who()).toBe(world.marcus.id);
  expect(app.memory()).not.toMatch(/emma/i);
}

/** A phone as it is after `how`, its app closed. */
export async function phoneAfter(how: (app: App, world: World) => Promise<void>): Promise<Phone> {
  const world = new World();
  await how(await world.phone.open(), world);
  world.phone.close();
  return world.phone;
}

/** Emma has logged in, and without internet done what there is to do. */
export const emmaIn = async (app: App, { emma, phone }: World) => {
  await logIn(app, emma);
  await phone.internet(false);
  does(app, emma);
  await pass(5000);
};
/** And logged out. */
export const emmaLeft = async (app: App, world: World) => {
  await emmaIn(app, world);
  await logOut(app);
  await world.phone.internet(true);
};
