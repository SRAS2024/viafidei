/**
 * The shelf (src/account/shelf.ts, door.ts): nothing a member wrote, pressed or chose is lost
 * because a login ended, and nothing of one member is shown to, sent for or counted for another.
 * Whole phones, with the app's real stores, storage, session, client and sync, against a website
 * of their own (support/phones.ts, support/website.ts). shelf-stopped-out.test.ts and
 * shelf-stopped-in.test.ts stop the app at every moment in between.
 */
import {
  accountAtFirst,
  accountOf,
  accountWithAll,
  allOf,
  changes,
  clears,
  does,
  hasAccount,
  lives,
  NOTHING,
  shows,
  typedBy,
  types,
} from "./support/deeds";
import { pass, Phone, PHONE_TIME, type App } from "./support/phones";
import { Website, type Member } from "./support/website";

const HOUR = 3_600_000;

let website: Website;
let emma: Member;
let marcus: Member;
let phone: Phone;

beforeEach(() => {
  jest.useFakeTimers(PHONE_TIME);
  website = new Website();
  emma = hasAccount(website.join("Emma"));
  marcus = hasAccount(website.join("Marcus"));
  phone = new Phone(website);
});
afterEach(() => {
  phone.close();
  jest.useRealTimers();
});

/** `going` and everything that follows it, at once where nothing is slow. */
async function settled<T>(going: Promise<T>, ms = 20_000): Promise<T> {
  // Not an error nobody looks at, until it is looked at below.
  going.catch(() => undefined);
  await pass(ms);
  return going;
}
const logIn = (app: App, m: Member) => settled(app.account.signIn(m.email, m.password));
const logOut = (app: App) => settled(app.account.signOut("account.signedOut"));

/** Nothing of `m` is in this app, or in what it sent in the name of anyone else. */
function nothingOf(app: App, m: Member) {
  expect(app.memory()).not.toMatch(new RegExp(m.firstName, "i"));
  for (const other of website.members.filter((x) => x !== m)) {
    expect(other.heard.join("\n")).not.toMatch(new RegExp(m.firstName, "i"));
  }
}

/** After a login has ended: her own pages are empty, and the landing says what stays. */
function gone(app: App, line: string) {
  expect(app.who()).toBeNull();
  expect(shows(app)).toMatchObject({ typed: [], readings: [], days: [] });
  expect(app.useFarewell.getState()).toMatchObject({ line, stays: true });
  // Nothing of it is in the stores on the phone either: it is on her shelf.
  for (const name of [
    "journals",
    "goals",
    "milestones",
    "saved-readings",
    "prayer-days",
    "support",
  ]) {
    expect(phone.storage.get(`viafidei-${name}`) ?? "").not.toMatch(/emma/i);
  }
  expect([...phone.storage.keys()]).toContain(`viafidei-shelf.${emma.id}`);
}

/** She is in again, or still: everything of hers is there, and her account has it, once. */
function allHers(app: App) {
  expect(app.who()).toBe(emma.id);
  expect(shows(app)).toEqual(allOf(emma));
  expect(accountOf(emma)).toEqual(accountWithAll(emma));
  expect(phone.storage.has(`viafidei-shelf.${emma.id}`)).toBe(false);
}

describe("a login ends, and the same member comes back", () => {
  /** How the login ends, and what the landing then says first. */
  const ENDS: Record<string, [line: string, end: (app: App) => Promise<unknown>]> = {
    "Log out without internet": [
      "account.signedOut",
      async (app) => {
        await phone.internet(false);
        does(app, emma);
        await logOut(app);
        await phone.internet(true);
      },
    ],
    "Log out while the website is in trouble": [
      "account.signedOut",
      async (app) => {
        phone.answer(/ \/me\//, { status: 500, body: {} }, Infinity);
        does(app, emma);
        await logOut(app);
        phone.made = [];
      },
    ],
    "Log out while the website does not answer": [
      "account.signedOut",
      async (app) => {
        const go = phone.hold(/./, "before");
        does(app, emma);
        await logOut(app);
        go();
      },
    ],
    "the website ended it (Log out of every device, on another one)": [
      "account.loginEnded",
      async (app) => {
        await phone.internet(false);
        does(app, emma);
        website.endLogins(emma);
        await phone.internet(true);
        await pass(5000);
      },
    ],
    "its renewal was lost on the way, and the website takes the old one for a copy": [
      "account.loginEnded",
      async (app) => {
        website.takesReplaced = false;
        await phone.internet(false);
        does(app, emma);
        await pass(2 * HOUR);
        phone.lose(/auth\/refresh/);
        await phone.internet(true);
        await pass(2 * 60_000);
      },
    ],
  };

  it.each(Object.entries(ENDS))("%s", async (_name, [line, end]) => {
    let app = await phone.open();
    await logIn(app, emma);
    await end(app);
    gone(app, line);
    expect(accountOf(emma)).toEqual(accountAtFirst(emma));
    // Days later, the app having been closed meanwhile.
    app = await phone.open();
    await pass(30 * HOUR);
    app = await phone.open();
    expect(app.who()).toBeNull();
    await logIn(app, emma);
    allHers(app);
    expect(app.useFarewell.getState()).toEqual({ line: null, said: false, stays: undefined });
    // And nothing comes back, or is sent, a second time.
    app.useFavorites.getState().remove("prayer", "emma-new");
    app.useJournals.getState().setDraft("new", null);
    await pass(2000);
    app = await phone.open();
    await pass(5000);
    expect(shows(app).favorites).toEqual(["emma-kept"]);
    expect(shows(app).typed).not.toContain("Emma's journal");
    expect(emma.hearts()).toEqual(["emma-kept"]);
  });

  it.each([
    ["Log out", (app: App) => logOut(app), "account.signedOut"],
    [
      "Log out of every device",
      (app: App) => settled(app.account.signOutEverywhere()),
      "account.everywhere.done",
    ],
  ])(
    "%s, with internet: what follows the account goes first, and only words wait",
    async (_n, leave, line) => {
      const app = await phone.open();
      await logIn(app, emma);
      // At once: nothing had gone by itself yet.
      does(app, emma);
      await leave(app);
      expect(accountOf(emma)).toEqual(accountWithAll(emma));
      gone(app, line);
      const shelf = phone.storage.get(`viafidei-shelf.${emma.id}`)!;
      expect(shelf).toMatch(/Emma's journal/);
      expect(shelf).not.toMatch(/"op"|Emma's reading/);
      await logIn(app, emma);
      allHers(app);
    },
  );

  it("with nothing that waits, nothing is said of it", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    changes(app, emma);
    await logOut(app);
    expect(accountOf(emma)).toEqual(accountWithAll(emma));
    const { line, stays } = app.useFarewell.getState();
    expect([line, Boolean(stays)]).toEqual(["account.signedOut", false]);
  });

  it("the words of a form that is open, typed a moment ago", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    const closed = app.lastWords.formOpened(() => types(app, emma));
    website.endLogins(emma);
    void app.account.refreshMe(Date.now() + HOUR);
    await pass(5000);
    closed();
    gone(app, "account.loginEnded");
    await logIn(app, emma);
    expect(shows(app).typed).toEqual(allOf(emma).typed);
  });

  it("Log out before the phone has said what it keeps", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(5000);
    phone.close();
    phone.online = true;
    const answers = phone.silent();
    app = await phone.open();
    await pass(20_000);
    // She is in, by the website's word, without what is kept for her: that stays as it is.
    expect(app.who()).toBe(emma.id);
    expect(shows(app).typed).toEqual([]);
    void app.account.signOut("account.signedOut");
    await pass(20_000);
    expect(app.who()).toBeNull();
    answers();
    await pass(5000);
    expect(shows(app)).toMatchObject({ typed: [], readings: [], days: [] });
    // The next launch finds her things, and nobody's login.
    app = await phone.open();
    await pass(5000);
    expect(app.who()).toBeNull();
    expect(shows(app)).toMatchObject({ typed: [], readings: [], days: [] });
    await logIn(app, emma);
    allHers(app);
  });

  it("a renewal whose answer was lost ends nothing where the website takes the old one", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(2 * HOUR);
    phone.lose(/auth\/refresh/);
    await phone.internet(true);
    // The longest pause before what found no answer goes again.
    await pass(5 * 60_000);
    allHers(app);
  });
});

describe("another member", () => {
  it("each finds their own again, and never the other's, both with things that wait", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    expect(app.memory()).toMatch(/Emma's search/);
    await logOut(app);
    await phone.internet(true);

    await logIn(app, marcus);
    nothingOf(app, emma);
    expect(shows(app)).toEqual({ ...NOTHING, favorites: ["marcus-kept", "marcus-unwanted"] });
    expect(accountOf(marcus)).toEqual(accountAtFirst(marcus));
    expect(phone.scheduled.size).toBe(0);

    await phone.internet(false);
    does(app, marcus, "coptic");
    await logOut(app);
    await phone.internet(true);
    await logIn(app, emma);
    nothingOf(app, marcus);
    allHers(app);
    expect(JSON.stringify([...phone.scheduled.values()])).toMatch(/emma-evening/);
    expect(accountOf(marcus)).toEqual(accountAtFirst(marcus));

    await logOut(app);
    await logIn(app, marcus);
    nothingOf(app, emma);
    expect(shows(app)).toEqual(allOf(marcus, "coptic"));
    expect(accountOf(marcus)).toEqual(accountWithAll(marcus, "coptic"));
    expect(accountOf(emma)).toEqual(accountWithAll(emma));
  });

  it("her favorites are there again before her account has answered", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    does(app, emma);
    await pass(5000);
    await logOut(app);
    await logIn(app, marcus);
    nothingOf(app, emma);
    await logOut(app);
    phone.answer(/ \/me\/favorites/, { status: 500, body: {} }, Infinity);
    await logIn(app, emma);
    nothingOf(app, marcus);
    expect(shows(app).favorites).toEqual(allOf(emma).favorites);
  });

  it("what she had saved before she logged in, and her account was never given", async () => {
    const app = await phone.open();
    app.useFavorites.getState().toggle({
      ...{ id: "i-early", type: "prayer", slug: "emma-early", title: "Emma's early prayer" },
    });
    phone.answer(/ \/me\/favorites/, { status: 500, body: {} }, Infinity);
    await logIn(app, emma);
    await logOut(app);
    phone.made = [];
    await logIn(app, marcus);
    nothingOf(app, emma);
    await logOut(app);
    await logIn(app, emma);
    const hers = ["emma-early", "emma-kept", "emma-unwanted"];
    expect(shows(app).favorites).toEqual(hers);
    expect(accountOf(emma).favorites).toEqual(hers);
  });

  it("the last one was still the one saved here: the phone had taken nothing more", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(5000);
    // The phone is full as she leaves and he comes; its Keychain is not.
    phone.full = true;
    await logOut(app);
    await phone.internet(true);
    await logIn(app, marcus);
    nothingOf(app, emma);
    expect(JSON.parse(phone.storage.get("viafidei-account")!).state.user.id).toBe(emma.id);
    phone.close();
    phone.full = false;
    // The next launch finds his login, and her things.
    app = await phone.open();
    await pass(5000);
    expect(app.who()).toBe(marcus.id);
    nothingOf(app, emma);
    expect(shows(app)).toEqual({ ...NOTHING, favorites: ["marcus-kept", "marcus-unwanted"] });
    expect(accountOf(marcus)).toEqual(accountAtFirst(marcus));
    await logOut(app);
    await logIn(app, emma);
    allHers(app);
  });

  it("at a launch without internet, nothing is drawn for or sent by the wrong one", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(5000);
    phone.full = true;
    await logOut(app);
    await phone.internet(true);
    await logIn(app, marcus);
    phone.close();
    phone.full = false;
    phone.online = false;
    app = await phone.open();
    await pass(20_000);
    // She is the one who is saved here, and the login is his: no page is drawn for either.
    expect(app.who()).toBeNull();
    expect(shows(app)).toMatchObject({ typed: [], readings: [], days: [] });
    await phone.internet(true);
    await pass(60_000);
    expect(app.who()).toBe(marcus.id);
    nothingOf(app, emma);
    expect(accountOf(marcus)).toEqual(accountAtFirst(marcus));
    await logOut(app);
    await logIn(app, emma);
    allHers(app);
  });

  it("a login from before 1.4 does not say whose it is: it is the saved member's", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(5000);
    phone.close();
    const { userId, ...tokens } = JSON.parse(phone.keychain.get("vf.tokens")!);
    expect(userId).toBe(emma.id);
    phone.keychain.set("vf.tokens", JSON.stringify(tokens));
    app = await phone.open();
    await pass(5000);
    expect(app.who()).toBe(emma.id);
    expect(shows(app)).toEqual(allOf(emma));
    await phone.internet(true);
    await pass(5000);
    allHers(app);
  });

  it("is named with their login, also once that has been renewed", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    await pass(2 * HOUR);
    await app.account.refreshMe();
    expect(phone.calls(/refresh/)).toEqual(["POST /auth/refresh"]);
    expect(JSON.parse(phone.keychain.get("vf.tokens")!).userId).toBe(emma.id);
  });

  it("comes in before the phone has said whose things it keeps", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(5000);
    await logOut(app);
    phone.close();
    phone.online = true;
    const answers = phone.silent();
    app = await phone.open();
    await pass(5000);
    void app.account.signIn(marcus.email, marcus.password);
    await pass(20_000);
    // He is in, and nothing is kept on this phone until the next launch: the pages say so.
    expect(app.who()).toBe(marcus.id);
    expect(app.notKept("viafidei-journals")).toBe(true);
    nothingOf(app, emma);
    changes(app, marcus, "coptic");
    await pass(5000);
    answers();
    await pass(20_000);
    nothingOf(app, emma);
    expect(accountOf(marcus)).toEqual(accountWithAll(marcus, "coptic"));
    const { useJournals } = await (app = await phone.open());
    await pass(5000);
    expect(app.who()).toBe(marcus.id);
    nothingOf(app, emma);
    expect(app.notKept("viafidei-journals")).toBe(false);
    expect(useJournals.getState().owner).toBeNull();
    await logOut(app);
    await logIn(app, emma);
    allHers(app);
  });

  it("the phone answers a little late: she is in with all of it", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await pass(5000);
    phone.close();
    phone.online = true;
    const answers = phone.silent();
    app = await phone.open();
    await pass(6000);
    app.useSettings.getState().setRate(1.5);
    answers();
    await pass(5000);
    allHers(app);
    expect(app.useSettings.getState().rate).toBe(1.5);
  });

  it("comes in while the phone is still putting the last one's things away", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await logOut(app);
    await phone.internet(true);
    await logIn(app, emma);
    await phone.internet(false);
    types(app, emma);
    phone.slow = 700;
    const leaving = app.account.signOut("account.signedOut");
    await pass(10);
    await phone.internet(true);
    const coming = app.account.signIn(marcus.email, marcus.password);
    // From the first moment on, whatever the phone is busy with.
    for (let i = 0; i < 40; i++) {
      await pass(250);
      if (app.who() === marcus.id) nothingOf(app, emma);
    }
    await settled(Promise.all([leaving, coming]));
    expect(app.who()).toBe(marcus.id);
    nothingOf(app, emma);
    expect(accountOf(marcus)).toEqual(accountAtFirst(marcus));
    phone.slow = 0;
    await logOut(app);
    await logIn(app, emma);
    allHers(app);
  });
});

describe("a new account", () => {
  const BIRTH = { month: 5, year: 1990, parentConsent: false };
  const join = (app: App, firstName: string, email: string) =>
    settled(
      app.account.signUp({
        ...{ email, firstName, lastName: "Bryan", password: "Clara-password", birth: BIRTH },
        registrationToken: "token",
        agreement: {
          ...{ version: "2026-12-06", sha256: "sha-2026-12-06" },
          consents: { agreement: true, faith: true },
        },
      }),
    );

  it("after another member: it takes over the language and the look, and nothing else", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    app.useSettings.getState().setRate(1.25);
    app.useSettings.getState().setMyParish({
      ...{ id: "p-emma", slug: "p-emma", title: "Emma's parish", designationLabel: "Parish" },
      ...{ place: null, country: null, url: "https://etviafidei.com/parishes/p-emma" },
    });
    app.useSettings.getState().setAppearance("dark");
    app.useSettings.getState().setLocale("es");
    await logOut(app);
    await phone.internet(true);
    await join(app, "Clara", "clara@example.com");
    const clara = website.members.at(-1)!;
    expect(app.who()).toBe(clara.id);
    nothingOf(app, emma);
    expect(shows(app)).toEqual(NOTHING);
    expect(app.useSettings.getState()).toMatchObject({
      ...{ appearance: "dark", locale: "es", rate: 1, myParish: null },
    });
    // And the account hears of no more than that.
    expect(clara.settings).toMatchObject({
      ...{ theme: "dark", language: "es", audioVoice: "female", audioRate: 1, church: null },
      ...{ prayerLanguage: null, myParish: null },
    });
    expect(clara.heard.filter((h) => h.startsWith("PATCH /me/settings"))).toEqual([
      'PATCH /me/settings {"language":"es","theme":"dark"}',
    ]);
    expect(clara.hearts()).toEqual([]);

    await logOut(app);
    await logIn(app, emma);
    expect(shows(app)).toEqual(allOf(emma));
    expect(app.useSettings.getState()).toMatchObject({ rate: 1.25, myParish: { id: "p-emma" } });
    expect(emma.settings).toMatchObject({ audioRate: 1.25, myParish: { id: "p-emma" } });
  });

  it("where nobody was logged in before: what was set and saved here goes with it", async () => {
    const app = await phone.open();
    app.useSettings.getState().setVoice("male");
    app.useSettings.getState().setChurch("coptic");
    app.useFavorites.getState().toggle({
      ...{ id: "i-prayer-angelus", type: "prayer", slug: "angelus", title: "Angelus" },
    });
    await join(app, "Clara", "clara@example.com");
    const clara = website.members.at(-1)!;
    expect(clara.settings).toMatchObject({ audioVoice: "male", church: "coptic" });
    expect(clara.hearts()).toEqual(["angelus"]);
    // What they agreed to is known from that moment (src/account/termsChanges.ts).
    expect(app.useTerms.getState().agreed).toEqual([{ userId: clara.id, version: "2026-12-06" }]);
    expect(shows(app)).toMatchObject({
      ...{ favorites: ["angelus"], settings: { voice: "male", church: "coptic" } },
    });
  });

  it("the website says with it that newer Terms wait already: so the app knows it too", async () => {
    const app = await phone.open();
    website.terms.unshift({
      ...{ version: "2026-12-12", effectiveDate: "2026-12-12", material: true },
      changeSummary: "Section 4 is new.",
    });
    await join(app, "Clara", "clara@example.com");
    expect(app.useAccount.getState().agreementRequired).toBe(true);
  });
});

/** Nothing of hers is on this phone, in memory or in its storage, and nothing rings. */
function allGone(app: App) {
  expect(app.who()).toBeNull();
  expect(shows(app)).toEqual(NOTHING);
  expect(app.memory()).not.toMatch(/emma/i);
  expect(phone.kept()).not.toMatch(/emma/i);
  // Not even that there was an account.
  expect(phone.kept()).not.toContain(emma.id);
  expect(phone.scheduled.size).toBe(0);
}

describe("her shelf is slow to answer, and she is in before it does", () => {
  it.each([false, true])(
    "her settings are hers, with what her account had not heard of (another was here: %s)",
    async (another) => {
      const app = await phone.open();
      await logIn(app, emma);
      changes(app, emma);
      await pass(5000);
      expect(accountOf(emma)).toEqual(accountWithAll(emma));
      await phone.internet(false);
      app.useSettings.getState().setRate(1.5);
      app.useSettings.getState().setPrayerLanguage("es");
      await logOut(app);
      await phone.internet(true);
      if (another) {
        await logIn(app, marcus);
        nothingOf(app, emma);
        await logOut(app);
      }
      // On another device she has chosen another voice, and an older prayer language.
      emma.settings.audioVoice = "female";
      emma.settings.prayerLanguage = "fr";
      const answers = phone.silent();
      await logIn(app, emma);
      expect(app.who()).toBe(emma.id);
      // Nothing of her account's stands in the way of what is still to come back.
      expect(app.useSettings.getState().prayerLanguage).toBe(another ? null : "es");
      // Changed while she waits: that is the newest.
      app.useSettings.getState().setAppearance("dark");
      answers();
      await pass(5000);
      // Hers are sent first; what is new in her account comes the next time it is asked.
      app.heard.state("active");
      await pass(5000);
      expect(app.useSettings.getState()).toMatchObject({
        ...{ prayerLanguage: "es", rate: 1.5, voice: "female", appearance: "dark" },
        church: "maronite",
      });
      expect(emma.settings).toMatchObject({
        ...{ prayerLanguage: "es", audioRate: 1.5, audioVoice: "female", theme: "dark" },
        church: "maronite",
      });
    },
  );

  it("a launch gives back what is left there, and only then asks her account", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    phone.close();
    // As it is left by a phone that had no more room when it was given back.
    const favorites = {
      pending: [{ op: "delete", type: "prayer", slug: "emma-unwanted" }],
      ...{ items: [], synced: ["prayer:emma-kept", "prayer:emma-unwanted"] },
    };
    phone.storage.set(
      `viafidei-shelf.${emma.id}`,
      JSON.stringify({ version: 1, owner: emma.id, parts: [{ id: "left", part: { favorites } }] }),
    );
    phone.asked = [];
    setTimeout(phone.silent(/shelf/), 4000);
    app = await phone.open();
    await pass(2000);
    expect(app.who()).toBe(emma.id);
    expect(phone.calls()).toEqual(["GET /me"]);
    await pass(8000);
    expect(shows(app).favorites).toEqual(["emma-kept"]);
    expect(emma.hearts()).toEqual(["emma-kept"]);
    expect(phone.storage.has(`viafidei-shelf.${emma.id}`)).toBe(false);
  });

  const SECOND = "second ";
  /**
   * She writes anew while she waits. Then all of it goes back but the words whose place is taken,
   * and these are all that is left there.
   */
  async function writesAnew(): Promise<App> {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await logOut(app);
    await phone.internet(true);
    const answers = phone.silent();
    await logIn(app, emma);
    expect(app.who()).toBe(emma.id);
    expect(shows(app).typed).toEqual([]);
    types(app, emma, SECOND);
    answers();
    await pass(5000);
    bothKept(app);
    expect(accountOf(emma)).toEqual(accountWithAll(emma));
    return app;
  }
  function bothKept(app: App) {
    expect(shows(app)).toEqual({ ...allOf(emma), typed: typedBy(emma, SECOND) });
    const shelf = phone.storage.get(`viafidei-shelf.${emma.id}`)!;
    for (const words of typedBy(emma)) expect(shelf).toContain(words);
    expect(shelf).not.toMatch(/second|reading|emma-/);
  }

  const COMES: [string, (app: App) => Promise<App>][] = [
    [
      "she comes back to the app",
      async (app) => {
        app.heard.state("active");
        await pass(5000);
        return app;
      },
    ],
    [
      "the app is opened again",
      async () => {
        const app = await phone.open();
        await pass(5000);
        return app;
      },
    ],
    [
      "she logs out, and in again",
      async (app) => {
        await logOut(app);
        // Also where it is only the words that wait.
        gone(app, "account.signedOut");
        await logIn(app, emma);
        return app;
      },
    ],
  ];
  it.each(COMES)("what finds others in its form waits for its place: %s", async (_name, comes) => {
    let app = await comes(await writesAnew());
    bothKept(app);
    clears(app, emma);
    await pass(2000);
    app = await comes(app);
    allHers(app);
    // Once, and no more.
    clears(app, emma);
    await pass(2000);
    app.heard.state("active");
    app = await phone.open();
    await pass(5000);
    expect(shows(app)).toEqual({ ...allOf(emma), typed: [] });
  });

  it("nothing is put under a form that is open: it may have more than the phone knows", async () => {
    const app = await writesAnew();
    clears(app, emma);
    const closed = app.lastWords.formOpened(() => undefined);
    app.heard.state("active");
    await pass(5000);
    expect(shows(app).typed).toEqual([]);
    closed();
    app.heard.state("active");
    await pass(5000);
    allHers(app);
  });

  it("another member finds nothing of what waits, and it goes with her account", async () => {
    const app = await writesAnew();
    await logOut(app);
    await logIn(app, marcus);
    nothingOf(app, emma);
    expect(shows(app).typed).toEqual([]);
    await logOut(app);
    await logIn(app, emma);
    bothKept(app);
    expect(await settled(app.account.deleteAccount(emma.password))).toBe(true);
    allGone(app);
  });
});

describe("the account is deleted", () => {
  /** Something of hers everywhere, with a shelf from an earlier time. */
  async function inWithEverything(): Promise<App> {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    does(app, emma);
    await logOut(app);
    await phone.internet(true);
    await logIn(app, marcus);
    await logOut(app);
    await logIn(app, emma);
    allHers(app);
    expect(phone.scheduled.size).toBeGreaterThan(0);
    return app;
  }

  it("the website says yes: nothing of it stays, also on the shelf", async () => {
    const app = await inWithEverything();
    expect(await settled(app.account.deleteAccount(emma.password))).toBe(true);
    expect(website.members).toEqual([marcus]);
    allGone(app);
    expect(app.useFarewell.getState()).toEqual({ line: "account.deleted", said: false });
  });

  it("the answer is lost, and it is asked again: the same", async () => {
    const app = await inWithEverything();
    phone.lose(/^DELETE \/me$/);
    await expect(settled(app.account.deleteAccount(emma.password))).rejects.toMatchObject({
      code: "offline",
    });
    // It may have worked, and nothing is done on a guess.
    expect(shows(app).typed).toEqual(allOf(emma).typed);
    expect(await settled(app.account.deleteAccount(emma.password))).toBe(true);
    allGone(app);
    expect(app.useFarewell.getState().line).toBe("account.deletedLikely");
  });

  it.each([
    ["at once", 0],
    ["days later", 80 * HOUR],
  ])("the answer is lost and the app closed: the next launch, %s, ends it", async (_n, later) => {
    let app = await inWithEverything();
    phone.lose(/^DELETE \/me$/);
    void app.account.deleteAccount(emma.password).catch(() => undefined);
    await pass(500);
    phone.close();
    await pass(later);
    app = await phone.open();
    await pass(5000);
    allGone(app);
    expect(app.useFarewell.getState().line).toBe("account.deletedLikely");
  });

  it("the same where the launch has no internet, once it is back", async () => {
    let app = await inWithEverything();
    phone.lose(/^DELETE \/me$/);
    void app.account.deleteAccount(emma.password).catch(() => undefined);
    await pass(500);
    phone.close();
    phone.online = false;
    app = await phone.open();
    await pass(HOUR);
    // Not known yet, so nothing is gone.
    expect(shows(app).typed).toEqual(allOf(emma).typed);
    await phone.internet(true);
    app.heard.state("active");
    await pass(5000);
    allGone(app);
    expect(app.useFarewell.getState().line).toBe("account.deletedLikely");
  });

  it("without internet nothing is asked, and a login that ends later is not taken for it", async () => {
    const app = await inWithEverything();
    await phone.internet(false);
    const before = phone.asked.length;
    await expect(settled(app.account.deleteAccount(emma.password))).rejects.toMatchObject({
      ...{ code: "offline", notSent: true },
    });
    expect(phone.calls(/^DELETE \/me$/)).toEqual([]);
    expect(phone.asked.slice(before).map((a) => a.call)).not.toContain("DELETE /me");
    website.endLogins(emma);
    await phone.internet(true);
    app.heard.state("active");
    await pass(5000);
    gone(app, "account.loginEnded");
    await logIn(app, emma);
    allHers(app);
  });

  it("an answer that comes after all says that it had not worked", async () => {
    const app = await inWithEverything();
    // Nothing reached the website.
    const go = phone.hold(/^DELETE \/me$/, "before");
    void app.account.deleteAccount(emma.password).catch(() => undefined);
    await pass(500);
    await phone.internet(false);
    go();
    await pass(5000);
    await phone.internet(true);
    await pass(2 * 60_000);
    // The app goes on with the account: it is there.
    app.useFavorites.getState().remove("prayer", "emma-kept");
    await pass(2000);
    expect(emma.hearts()).toEqual(["emma-new"]);
    expect(app.useAccount.getState().asked).toBeNull();
    // So the login's end, later, is just that.
    website.endLogins(emma);
    app.heard.state("active");
    await pass(5000);
    gone(app, "account.loginEnded");
  });

  it("the website takes longer than the phone waits: what else it answers meanwhile proves nothing", async () => {
    const app = await inWithEverything();
    const go = phone.hold(/^DELETE \/me$/, "before");
    const asked = app.account.deleteAccount(emma.password);
    await expect(settled(asked)).rejects.toMatchObject({ code: "offline" });
    // It is still at it, and has an answer for the rest.
    app.useFavorites.getState().remove("prayer", "emma-kept");
    await pass(2000);
    expect(emma.hearts()).toEqual(["emma-new"]);
    expect(app.useAccount.getState().asked).toMatchObject({ id: emma.id, deletion: "sent" });
    go();
    await pass(1000);
    expect(website.members).toEqual([marcus]);
    app.heard.state("active");
    await pass(5000);
    allGone(app);
    expect(app.useFarewell.getState().line).toBe("account.deletedLikely");
  });

  it("on another device: her things wait for her alone, and never come to anyone else", async () => {
    const app = await inWithEverything();
    await phone.internet(false);
    app.useFavorites.getState().remove("prayer", "emma-kept");
    website.remove(emma);
    await phone.internet(true);
    await pass(5000);
    gone(app, "account.loginEnded");
    await expect(logIn(app, emma)).rejects.toMatchObject({ reason: "invalid_credentials" });
    // The same address, and another account.
    const again = website.join("Emily", emma.email);
    await logIn(app, again);
    expect(app.memory().replaceAll(emma.email, "")).not.toMatch(/emma/i);
    expect(again.heard.join("\n")).not.toMatch(/emma/i);
    expect(shows(app)).toEqual(NOTHING);
    expect(again.hearts()).toEqual([]);
  });
});

describe("Log out of every device", () => {
  it("its answer is lost and the app closed: the next launch says that it was done", async () => {
    let app = await phone.open();
    await logIn(app, emma);
    await settled(Promise.resolve());
    types(app, emma);
    phone.lose(/logout-all/);
    void app.account.signOutEverywhere().catch(() => undefined);
    await pass(2500);
    expect(website.loginsOf(emma)).toBe(0);
    phone.close();
    app = await phone.open();
    await pass(5000);
    gone(app, "account.everywhere.done");
    await logIn(app, emma);
    expect(shows(app).typed).toEqual(allOf(emma).typed);
  });

  it("it had never arrived, and the login ends later for another reason: that is said", async () => {
    const app = await phone.open();
    await logIn(app, emma);
    await phone.internet(false);
    await expect(settled(app.account.signOutEverywhere())).rejects.toMatchObject({
      code: "offline",
    });
    expect(app.who()).toBe(emma.id);
    await phone.internet(true);
    await pass(2 * 60_000);
    lives(app, emma);
    types(app, emma);
    app.heard.state("active");
    await pass(5000);
    website.endLogins(emma);
    app.heard.state("active");
    await pass(5000);
    gone(app, "account.loginEnded");
  });
});
