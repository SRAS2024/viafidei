/**
 * When the page that asks to agree to the Terms & Conditions comes by itself (1.4): whenever the
 * server says that the member must, at a launch, at a login or in an app that has been open for
 * days, and then at a calm moment, never over a prayer; once for each version in each login.
 *
 * The whole app is drawn, with its own client, session and stores, against the website of
 * ./support/website.ts. What the page itself does is in agreement-page.test.tsx.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import { resetBootForTests, resetRefreshMe, signIn } from "@/account";
import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { forgetShelf } from "@/account/shelf";
import { getSession } from "@/api";
import { usePlayer } from "@/audio";
import { useGate } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetFavorites, useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";
import { useTerms } from "@/store/terms";

import { APP, comeBack, landedOn, listen, press, quiet, said, settle, type } from "./support/app";
import { internet } from "./support/network";
import { Website, type Member } from "./support/website";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKeychain.set(k, v),
  deleteItemAsync: async (k: string) => void mockKeychain.delete(k),
}));

// Whole journeys through the app: more than the default 5 s on a busy machine.
jest.setTimeout(30_000);

const PAGE = "/account/agreement";
const TITLE = "The Terms & Conditions were updated";
const HOUR = 3_600_000;
const OUR_FATHER = {
  ...{ id: "p1", type: "prayer", slug: "our-father", title: "Our Father", subtitle: null },
  ...{ url: "https://etviafidei.com/prayers/our-father", body: {} },
  language: { requested: "en", shown: "en", machineTranslated: false },
};

let website: Website;
let emma: Member;
/** What the phone asked, in order. */
let asked: string[];
let online: boolean;
/** The text of the Terms cannot be had now. */
let noText: boolean;

async function mockWebsite(url: string, init: RequestInit = {}) {
  const at = url.slice(url.indexOf("/api/v1") + "/api/v1".length);
  const call = `${init.method ?? "GET"} ${at.split("?")[0]}`;
  asked.push(call);
  if (!online) throw new TypeError("Network request failed");
  const bearer = (init.headers as Record<string, string> | undefined)?.Authorization;
  const token = bearer?.replace("Bearer ", "") ?? null;
  const sent = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  const { status, body } =
    call === "GET /items/prayer/our-father"
      ? { status: 200, body: OUR_FATHER }
      : noText && call === "GET /agreement"
        ? { status: 503, body: {} }
        : await website.answer(init.method ?? "GET", at, sent, token);
  const text = body === undefined ? "" : JSON.stringify(body);
  return {
    ...{ ok: status >= 200 && status < 300, status, redirected: false, url },
    headers: { get: () => null },
    text: async () => text,
    json: async () => JSON.parse(text),
  };
}

let published = 0;
/** A version that everybody has to agree to is published; its name. No test meets another's. */
function publish(changeSummary = "The address for support changed."): string {
  published += 1;
  const version = `2027-02-${String(published).padStart(2, "0")}`;
  const change = { version, effectiveDate: version, material: true, changeSummary };
  website.terms = [change, ...website.terms];
  return version;
}

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  online = true;
  noText = false;
  asked = [];
  website = new Website();
  emma = website.join("Emma");
  global.fetch = mockWebsite as never;
  await act(async () => {
    useSettings.setState({ locale: "en", onboardingDone: true });
    usePlayer.setState({ state: "idle" });
  });
});
afterEach(async () => {
  // What is on its way ends in the time it was begun in.
  online = true;
  await settle(5 * 60_000);
  await act(async () => {
    await getSession().signOut();
    useAccount.setState({ user: null, agreementRequired: false, previous: null });
    useTerms.setState({ standing: null, told: [], agreed: [] });
    forgetFavorites();
    await forgetShelf(emma.id);
    usePlayer.setState({ state: "idle" });
  });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

type Shown = Awaited<ReturnType<typeof renderRouter>>;

/** Time passes as a member lives it: what changes is drawn before the next thing happens. */
async function live(ms: number) {
  for (let left = ms; left > 0; left -= 250) await settle(Math.min(left, 250));
}

/** The app is opened; `member` is logged in on this phone. */
async function open(member: Member | null = null): Promise<Shown> {
  await act(async () => {
    if (member) await signIn(member.email, member.password);
    useGate.setState({ resolved: false, entered: false, tabsMounted: false });
    resetBootForTests();
    resetRefreshMe();
    resetAgreementPrompt();
  });
  asked = [];
  const app = await renderRouter(APP, { initialUrl: "/" });
  await live(3000);
  quiet();
  return app;
}
/** Log in, from the landing, as a member does it. */
async function logIn(app: Shown, member: Member) {
  await press("landing-login");
  await waitFor(() => expect(app.getPathname()).toBe("/account/sign-in"));
  await type("sign-in-email", member.email);
  await type("sign-in-password", member.password);
  await press("sign-in-submit");
  await live(3000);
  expect(useAccount.getState().user?.id).toBe(member.id);
}
/** The page that asks is over the tabs, named by its title, and nothing else has been said. */
async function asksNow(app: Shown, title = TITLE) {
  expect(app.getPathname()).toBe(PAGE);
  expect(screen.getAllByRole("header", { name: title }).length).toBeGreaterThan(0);
  expect(landedOn()).toBe("screen-title");
}
/** A heart pressed without internet, sent by itself as the internet comes back. */
async function heartSentLater(slug: string) {
  online = false;
  await internet(false);
  await act(async () => {
    useFavorites.getState().toggle({ id: slug, type: "prayer", slug, title: slug });
  });
  await live(2000);
  asked = [];
  online = true;
  await internet(true);
  await live(5000);
}

describe("a version that everybody must agree to, published while the app is open", () => {
  it("is learned from Profile, and asked for there: the page says what changed", async () => {
    const app = await open(emma);
    const version = publish();
    await settle(HOUR / 2);
    await act(async () => router.navigate("/profile"));
    await live(3000);
    await asksNow(app);
    expect(screen.getByTestId("agreement-changes")).toHaveTextContent(
      "The address for support changed.",
    );
    await press("check-agreement");
    await press("agreement-submit");
    await live(2000);
    expect(emma.accepted.at(-1)).toBe(version);
    expect(app.getPathname()).toBe("/profile");
    await settle(HOUR);
    expect(app.getPathname()).toBe("/profile");
  });

  it("is learned as an app that was left open comes back, an hour later or more", async () => {
    const app = await open(emma);
    publish();
    await settle(HOUR);
    asked = [];
    await comeBack();
    await live(3000);
    expect(asked).toContain("GET /me");
    await asksNow(app);
  });

  it("is asked for when the app is opened again with internet, after a launch without it", async () => {
    publish();
    await act(async () => void (await signIn(emma.email, emma.password)));
    await act(async () => useAccount.setState({ agreementRequired: false }));
    online = false;
    await act(async () => {
      useGate.setState({ resolved: false, entered: false, tabsMounted: false });
      resetBootForTests();
      resetRefreshMe();
      resetAgreementPrompt();
    });
    const app = await renderRouter(APP, { initialUrl: "/" });
    await live(5000);
    expect(app.getPathname()).toBe("/");
    online = true;
    await settle(HOUR);
    await comeBack();
    await live(3000);
    await asksNow(app);
  });
});

describe("never over a prayer", () => {
  it("a heart that goes by itself is held: nothing moves and nothing is said until the prayer is left", async () => {
    const app = await open(emma);
    await act(async () => router.navigate("/prayers/our-father"));
    await live(2000);
    publish();
    quiet();
    await heartSentLater("hail-mary");
    // The account has said it, and the heart waits here.
    expect(asked).toContain("PUT /me/favorites/prayer/hail-mary");
    expect(useAccount.getState().agreementRequired).toBe(true);
    expect(useFavorites.getState().pending).toHaveLength(1);
    await settle(HOUR / 4);
    expect(app.getPathname()).toBe("/prayers/our-father");
    expect([said(), landedOn()]).toEqual([[], undefined]);
    // Back on the tab's first page: the page comes, and the heart goes once she agrees.
    await act(async () => router.back());
    await live(3000);
    await asksNow(app);
    await press("check-agreement");
    await press("agreement-submit");
    await live(5000);
    expect(emma.hearts()).toEqual(["hail-mary"]);
    expect(useFavorites.getState().pending).toEqual([]);
  });

  it.each(["preparing", "playing", "waiting", "paused"] as const)(
    "nor while Pray along is %s, also on a tab's first page",
    async (state) => {
      const app = await open(emma);
      publish();
      await act(async () => usePlayer.setState({ state }));
      await heartSentLater("hail-mary");
      await settle(HOUR / 4);
      expect(useAccount.getState().agreementRequired).toBe(true);
      expect(app.getPathname()).toBe("/");
      await act(async () => usePlayer.setState({ state: "idle" }));
      await live(3000);
      await asksNow(app);
    },
  );

  it("a press on Favorite is what she asks for now, and is answered with the page at once", async () => {
    const app = await open(emma);
    publish();
    await heartSentLater("glory-be");
    // Asked for at the calm moment, and closed.
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await live(5000);
    await act(async () => router.navigate("/prayers/our-father"));
    await live(3000);
    expect(app.getPathname()).toBe("/prayers/our-father");
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Favorite" }));
    await live(1000);
    expect(app.getPathname()).toBe(PAGE);
  });
});

describe("at a login", () => {
  it("is asked for also when the text cannot be had: the page says so, with Try again", async () => {
    const version = publish();
    noText = true;
    const app = await open();
    expect(app.getPathname()).toBe("/landing");
    asked = [];
    await logIn(app, emma);
    // The login goes first, and nobody waits for the text.
    expect(asked[0]).toBe("POST /auth/login");
    expect(app.getPathname()).toBe(PAGE);
    await live(10_000);
    expect(screen.getByTestId("agreement-not-loaded")).toBeTruthy();
    expect(screen.queryByTestId("agreement-submit")).toBeNull();
    expect(screen.getByTestId("agreement-not-now")).toBeTruthy();
    noText = false;
    await press("agreement-try-again");
    await live(2000);
    expect(screen.getByRole("header", { name: TITLE })).toBeTruthy();
    await press("check-agreement");
    await press("agreement-submit");
    await live(3000);
    expect(emma.accepted.at(-1)).toBe(version);
    expect(useAccount.getState().agreementRequired).toBe(false);
  });

  it("once for each version in each login: closed, it does not come again by itself; a newer one does, and so does the next login", async () => {
    publish();
    const app = await open(emma);
    expect(app.getPathname()).toBe(PAGE);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await live(3000);
    expect(app.getPathname()).toBe("/");
    for (const tab of ["/profile", "/"]) {
      await act(async () => router.navigate(tab));
      await live(5000);
      expect(app.getPathname()).toBe(tab);
    }
    await settle(HOUR);
    await comeBack();
    await live(5000);
    expect(app.getPathname()).toBe("/");
    // Another version: asked for once more, and what both changed is told.
    publish("Two words are plainer.");
    await settle(HOUR);
    await comeBack();
    await live(3000);
    await asksNow(app);
    expect(
      screen.getAllByTestId("agreement-changes").map((line) => line.props.children as string),
    ).toEqual(["Two words are plainer.", "The address for support changed."]);
    // Not now logs this phone out; the next login asks again, on the way in.
    await press("agreement-not-now");
    await live(5000);
    expect(app.getPathname()).toBe("/landing");
    await logIn(app, emma);
    expect(app.getPathname()).toBe(PAGE);
    // Left there, she is in, and is asked once over the tabs like everybody else.
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await live(15_000);
    expect(app.getPathname()).toBe(PAGE);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await live(15_000);
    expect(app.getPathname()).toBe("/");
    await settle(HOUR);
    await comeBack();
    await live(5000);
    expect(app.getPathname()).toBe("/");
    expect(emma.accepted).toEqual(["2026-12-06"]);
  });
});
