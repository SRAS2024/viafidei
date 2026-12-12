/**
 * What follows a member's account (src/sync/account.ts), with whole phones against a website
 * (support/phones.ts, support/website.ts): a setting changed at any moment stands and is sent
 * alone, a favorite removed elsewhere stays removed, a heart pressed on and off is off, and
 * however much waits, all of it goes while the app stays open.
 */
import { hasAccount } from "./support/deeds";
import { pass, Phone, PHONE_TIME, type App } from "./support/phones";
import { Website, type Member } from "./support/website";

const MINUTE = 60_000;

let website: Website;
let emma: Member;
let phone: Phone;

beforeEach(() => {
  jest.useFakeTimers(PHONE_TIME);
  website = new Website();
  emma = hasAccount(website.join("Emma"));
  phone = new Phone(website);
});
afterEach(() => {
  phone.close();
  jest.useRealTimers();
});

async function settled<T>(going: Promise<T>): Promise<T> {
  going.catch(() => undefined);
  await pass(20_000);
  return going;
}
const logIn = (app: App, m: Member) => settled(app.account.signIn(m.email, m.password));
const logOut = (app: App) => settled(app.account.signOut("account.signedOut"));
const heart = (app: App, slug: string) =>
  app.useFavorites.getState().toggle({ id: `i-prayer-${slug}`, type: "prayer", slug, title: slug });
const hearts = (app: App) => app.useFavorites.getState().items.map((f) => f.slug);
const PATCH = "PATCH /me/settings";
/** The changes of the settings that reached the website from `p`. */
const sent = (p: Phone) =>
  p.asked.filter((a) => a.call === PATCH && a.status !== "offline").map((a) => a.body);

describe("a setting that is changed stands, whatever the account has not said yet", () => {
  it("in the first seconds of a launch, while the website takes its time", async () => {
    await logIn(await phone.open(), emma);
    phone.close();
    phone.asked = [];
    const answers = phone.hold(/GET \/me$/);
    const app = await phone.open();
    app.useSettings.getState().setAppearance("dark");
    app.useSettings.getState().setVoice("male");
    await pass(10_000);
    expect(sent(phone)).toEqual([]);
    answers();
    await pass(5000);
    expect(app.useSettings.getState()).toMatchObject({ appearance: "dark", voice: "male" });
    expect(emma.settings).toMatchObject({ theme: "dark", audioVoice: "male" });
    expect(sent(phone)).toEqual([{ theme: "dark", audioVoice: "male" }]);
  });

  it("before the first answer about the settings after Log in", async () => {
    emma.settings = { ...emma.settings, theme: "light", audioVoice: "male", church: "coptic" };
    const answers = phone.hold(/GET \/me\/settings/);
    const app = await phone.open();
    await logIn(app, emma);
    app.useSettings.getState().setRate(1.5);
    app.useSettings.getState().setAppearance("dark");
    await pass(5000);
    answers();
    await pass(5000);
    // What was chosen here stands; the rest is the account's.
    expect(app.useSettings.getState()).toMatchObject({
      ...{ appearance: "dark", rate: 1.5, voice: "male", church: "coptic" },
    });
    expect(sent(phone)).toEqual([{ theme: "dark", audioRate: 1.5 }]);
  });

  it("when that answer failed, and comes later", async () => {
    emma.settings = { ...emma.settings, theme: "light" };
    phone.answer(/GET \/me\/settings/, { status: 500, body: {} }, 4);
    const app = await phone.open();
    await logIn(app, emma);
    app.useSettings.getState().setAppearance("dark");
    app.useSettings.getState().setPrayerLanguage("la");
    app.useSettings.getState().setChurch("maronite");
    await pass(5 * MINUTE);
    expect(app.useSettings.getState()).toMatchObject({
      ...{ appearance: "dark", prayerLanguage: "la", church: "maronite" },
    });
    expect(emma.settings).toMatchObject({
      ...{ theme: "dark", prayerLanguage: "la", church: "maronite" },
    });
  });

  it("while the Terms wait to be accepted, accepted later", async () => {
    website.terms.unshift({
      ...{ version: "2026-12-11", effectiveDate: "2026-12-11", material: true },
      changeSummary: "How long entries are kept is now named.",
    });
    emma.settings = { ...emma.settings, theme: "light" };
    const app = await phone.open();
    expect(await logIn(app, emma)).toEqual({ agreement: true });
    app.useSettings.getState().setAppearance("dark");
    await pass(MINUTE);
    expect(emma.settings.theme).toBe("light");
    const doc = { version: "2026-12-11", sha256: "sha-2026-12-11", locale: "en" };
    await settled(app.account.acceptAgreement(doc as never));
    expect(app.useSettings.getState().appearance).toBe("dark");
    expect(emma.settings.theme).toBe("dark");
  });

  it("two phones: what is changed on one leaves alone what was changed on the other", async () => {
    const other = new Phone(website);
    let here = await phone.open();
    await logIn(here, emma);
    // Without internet, the voice on this one.
    await phone.internet(false);
    here.useSettings.getState().setVoice("male");
    await pass(5000);
    phone.close();
    // Meanwhile the look and a Church on the other.
    const there = await other.open();
    await logIn(there, emma);
    there.useSettings.getState().setAppearance("dark");
    there.useSettings.getState().setChurch("coptic");
    await pass(5000);
    other.close();
    phone.online = true;
    here = await phone.open();
    await pass(5000);
    expect(sent(phone)).toEqual([{ audioVoice: "male" }]);
    expect(emma.settings).toMatchObject({ theme: "dark", audioVoice: "male", church: "coptic" });
    // And each has the other's once it looks again.
    here.heard.state("active");
    await pass(5000);
    expect(here.useSettings.getState()).toMatchObject({
      ...{ appearance: "dark", voice: "male", church: "coptic" },
    });
  });
});

describe("favorites", () => {
  it("one that was removed elsewhere while this phone was logged out stays removed", async () => {
    const marcus = hasAccount(website.join("Marcus"));
    const app = await phone.open();
    await logIn(app, emma);
    heart(app, "emma-new");
    await pass(5000);
    await logOut(app);
    emma.favorites = emma.favorites.filter((f) => f.slug !== "emma-kept");
    await logIn(app, emma);
    expect(hearts(app)).toEqual(["emma-new", "emma-unwanted"]);
    expect(emma.hearts()).toEqual(["emma-new", "emma-unwanted"]);
    // The same with another member in between, and one pressed here while nobody was in.
    await logOut(app);
    emma.favorites = emma.favorites.filter((f) => f.slug !== "emma-unwanted");
    await logIn(app, marcus);
    await logOut(app);
    heart(app, "marcus-kept");
    heart(app, "found-since");
    await logIn(app, emma);
    expect(hearts(app).sort()).toEqual(["emma-new", "found-since"]);
    expect(emma.hearts().sort()).toEqual(["emma-new", "found-since"]);
    expect(marcus.hearts()).toEqual(["marcus-kept", "marcus-unwanted"]);
  });

  it("a heart pressed on and at once off is off in the account too", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    phone.asked = [];
    // Off again while it is on its way there.
    const arrives = phone.hold(/PUT \/me\/favorites/);
    heart(app, "saint-dismas");
    await pass(1000);
    expect(phone.calls()).toEqual(["PUT /me/favorites/prayer/saint-dismas"]);
    heart(app, "saint-dismas");
    await pass(1000);
    arrives();
    await pass(4000);
    expect(emma.hearts()).not.toContain("saint-dismas");
    expect(app.useFavorites.getState()).toMatchObject({ pending: [] });
    // Off again before it went at all.
    heart(app, "saint-dismas");
    heart(app, "saint-dismas");
    await pass(4000);
    expect(emma.hearts()).not.toContain("saint-dismas");
    // And one that was there before: off and on again.
    heart(app, "emma-kept");
    heart(app, "emma-kept");
    await pass(4000);
    expect(emma.hearts()).toContain("emma-kept");
    expect(hearts(app)).toContain("emma-kept");
  });
});

describe("however much waits", () => {
  it("more than the website takes in a minute: the rest follows while the app stays open", async () => {
    website.limits.savedItem = 60;
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    for (let i = 0; i < 80; i++) heart(app, `prayer-${i}`);
    const days = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2026, 8, 1 + i)));
    for (const day of days) {
      const date = day.toISOString().slice(0, 10);
      app.useSavedReadings
        .getState()
        .save({ date, church: "roman", mass: null, variant: null, title: date }, emma.id);
    }
    await pass(5000);
    phone.asked = [];
    await phone.internet(true);
    await pass(5 * MINUTE);
    expect(emma.hearts()).toHaveLength(82);
    expect(emma.readings.map((r) => r.title).sort()).toEqual(
      days.map((d) => d.toISOString().slice(0, 10)),
    );
    expect(app.useFavorites.getState().pending).toEqual([]);
    expect(app.useSavedReadings.getState().pending).toEqual([]);
    // It waits as long as the website says: each thing goes once, and few requests are refused.
    const refused = phone.asked.filter((a) => a.status === 429).length;
    expect(refused).toBeLessThan(10);
    expect(phone.asked.filter((a) => a.status === 200 && /^PUT/.test(a.call))).toHaveLength(160);
  });

  it("the website in trouble for a while: it is asked again by itself", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    phone.answer(/PUT \/me\/favorites/, { status: 503, body: {} }, 5);
    heart(app, "saint-dismas");
    await pass(MINUTE / 2);
    expect(emma.hearts()).not.toContain("saint-dismas");
    await pass(6 * MINUTE);
    expect(emma.hearts()).toContain("saint-dismas");
  });

  it("1,200 favorites: all kept, all sent, and none of them another member's", async () => {
    const marcus = website.join("Marcus");
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    for (let i = 0; i < 1200; i++) heart(app, `emma-prayer-${i}`);
    await pass(5000);
    app = await phone.open();
    expect(hearts(app)).toHaveLength(1202);
    await phone.internet(true);
    await pass(MINUTE);
    expect(emma.hearts()).toHaveLength(1202);
    expect(app.useFavorites.getState().synced).toHaveLength(1202);
    await logOut(app);
    app = await phone.open();
    await logIn(app, marcus);
    expect(hearts(app)).toEqual([]);
    expect(marcus.hearts()).toEqual([]);
    expect(app.memory()).not.toMatch(/emma/i);
    await logOut(app);
    // On a phone each of these is a question to the system, and slow: times need no such thing.
    const compared = jest.spyOn(String.prototype, "localeCompare");
    await logIn(app, emma);
    const questions = compared.mock.calls.length;
    compared.mockRestore();
    expect(questions).toBe(0);
    expect(hearts(app)).toHaveLength(1202);
    expect(emma.hearts()).toHaveLength(1202);
    const times = app.useFavorites.getState().items.map((f) => f.savedAt);
    expect(times).toEqual([...times].sort().reverse());
  });
});

it("Log in asks the website that first, and nothing about the Terms that is not needed", async () => {
  const app = await phone.open();
  phone.asked = [];
  phone.hold(/GET \/agreement/);
  expect(await logIn(app, emma)).toEqual({ agreement: false });
  expect(phone.calls()[0]).toBe("POST /auth/login");
  expect(phone.calls(/agreement/)).toEqual([]);
  expect(app.who()).toBe(emma.id);
});
