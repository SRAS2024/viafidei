/**
 * Getting in, whole, on iPhone and on Android, with a screen reader on (and the two longest ways
 * without one): the app is drawn with its own client, login and account code, against a small
 * server that answers as docs/api-v1.md §7 does. One thing opens at a time: the doors and the
 * welcome, the code page that follows Create account, the two questions of a new phone, the tabs,
 * and last the link the person came with. Each takes the screen reader's cursor when it is its
 * turn, and what is said is heard whole.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, within } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { resetBootForTests, resetRefreshMe, signOut } from "@/account";
import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { translate } from "@/i18n";
import { resetGate } from "@/onboarding/gate";
import { takeCodePage, takeHeldLink } from "@/onboarding/heldLink";
import { useOnboarding } from "@/onboarding/plan";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import { AGREEMENT, listen, onDevice, press as pressIt, pressOf, type } from "./support/app";
import { incomingLinks, reminderResponse, tap } from "./support/outside";
import { rootOf, routesOn, stackOf, type Rendered } from "./support/routes";

const mockKeychain = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKeychain.set(k, v),
  deleteItemAsync: async (k: string) => void mockKeychain.delete(k),
}));
/** A new phone: the system has asked neither question. */
const mockNeverAsked = { granted: false, status: "undetermined", canAskAgain: true };
jest.mock("expo-location", () => ({
  getForegroundPermissionsAsync: async () => mockNeverAsked,
  requestForegroundPermissionsAsync: async () => ({ ...mockNeverAsked, status: "denied" }),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-notifications", () => require("./support/outside").notifications());
/** A link tapped while the app is open. */
const tapLink = incomingLinks();
const tapTheEmailsLink = () => tapLink(`https://etviafidei.com/verify-email?token=${TOKEN}`);

const WELCOME = `said: ${translate("en", "landing.welcome", { name: "Emma" })}`;
const EMAIL = "emma@example.org";
const PASSWORD = "Aa1!aaaa";
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd";

const TODAY = {
  date: "2026-12-12",
  calendar: { church: "roman", available: true, id: "roman-us", name: "Roman Calendar" },
  day: {
    date: "2026-12-12",
    celebration: "Our Lady of Guadalupe",
    color: "white",
    seasonLabel: "Advent",
    rankLabel: "Feast",
    lang: "en",
  },
};
const PRAYER = {
  id: "p1",
  type: "prayer",
  slug: "our-father",
  title: "Our Father",
  subtitle: "The Lord's Prayer",
  url: "https://etviafidei.com/prayers/our-father",
  body: {},
  language: { requested: "en", shown: "en", machineTranslated: false },
};

/** The server: one member, and the requests that came. */
const server = {
  made: false,
  verified: false,
  /** The Terms & Conditions as they are now, and whether the member has agreed to them. */
  terms: AGREEMENT,
  agreed: true,
  asked: [] as string[],
  /** A request that is answered late, and perhaps otherwise. */
  trouble: {} as Record<string, { after: number; answer?: [number, unknown?] }>,
  reply(name: string, body: Record<string, unknown>, bearer: boolean): [number, unknown?] {
    const user = {
      id: "u1",
      email: EMAIL,
      firstName: "Emma",
      lastName: "Dawson",
      emailVerified: server.verified,
      language: "en",
      createdAt: "2026-12-12T12:00:00Z",
      photoUrl: null,
    };
    const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
    const tokens = {
      accessToken: "access-1",
      accessTokenExpiresAt: soon(3_600_000),
      refreshToken: "refresh-1",
      refreshTokenExpiresAt: soon(60 * 86_400_000),
    };
    if (name === "POST /agreement/accept") server.agreed = true;
    const { version, sha256 } = server.terms;
    const accepted = server.agreed ? { version, at: "2026-12-12T12:00:00Z" } : null;
    const agreement = { required: !server.agreed, version, sha256, accepted };
    switch (name) {
      case "GET /agreement":
        return [200, server.terms];
      case "POST /agreement/accept":
        return [200, { agreement }];
      case "POST /auth/registration-token":
        return [200, { token: "rt", notBefore: soon(3000), expiresAt: soon(1_800_000) }];
      case "POST /auth/register":
        server.made = true;
        return [201, { user, tokens, agreement, verificationEmailSent: true }];
      case "POST /auth/login":
        if (!server.made || body.password !== PASSWORD) {
          return [401, { error: { reason: "invalid_credentials" } }];
        }
        return [200, { user, tokens, agreement }];
      case "POST /auth/verify-email":
      case "POST /auth/verify-email-link":
        // The link needs no login, and names the member only to the member.
        server.verified = true;
        return [200, { verified: true, ...(bearer && { user: { ...user, emailVerified: true } }) }];
      case "POST /auth/resend-verification":
        return [200, { sent: true, email: EMAIL }];
      case "POST /auth/logout":
      case "DELETE /me":
        return [204];
      case "GET /me":
        return [200, { user, agreement }];
      case "GET /today":
        return [200, TODAY];
      case "GET /catalog":
        return [200, { sections: [] }];
      case "GET /items/prayer/our-father":
        return [200, PRAYER];
      default:
        return [404, { error: { reason: "not_found" } }];
    }
  },
};
const mockFetch = async (url: string, init: RequestInit = {}) => {
  const name = `${init.method ?? "GET"} ${url.replace(/^https?:\/\/[^/]+\/api\/v1/, "").replace(/\?.*$/, "")}`;
  server.asked.push(name);
  const trouble = server.trouble[name];
  // The time an answer takes.
  await new Promise((r) => setTimeout(r, trouble?.after ?? 200));
  const bearer = Boolean((init.headers as Record<string, string> | undefined)?.Authorization);
  const [status, body] =
    trouble?.answer ?? server.reply(name, init.body ? JSON.parse(String(init.body)) : {}, bearer);
  const text = body === undefined ? "" : JSON.stringify(body);
  return {
    ok: status < 300,
    status,
    headers: { get: () => null },
    text: async () => text,
    json: async () => JSON.parse(text) as unknown,
  } as unknown as Response;
};

/** Whether a screen reader is on. Without one nobody hears anything, so nothing is asked about it. */
let reader = true;
/** What was said and where the cursor was put (by name), in order. */
let heard: string[] = [];
/** What is being said, and until when: a move of the cursor before that cuts it off. */
let saying: { text: string; until: number } | null = null;
let cutOff: string[] = [];
const A_SENTENCE_MS = 2000;
/** The person's own press ends what is being said: that is theirs to do. */
const press = (id: string) => {
  saying = null;
  return pressIt(id);
};
const pass = async (ms: number) => {
  for (let left = ms; left > 0; left -= 100) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 100))));
  }
};

const WAS = global.fetch;
jest.setTimeout(60_000);
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(`${TODAY.date}T18:00:00Z`) });
  listen();
  heard = [];
  cutOff = [];
  saying = null;
  reader = true;
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockImplementation(async () => reader);
  // The iPhone tells when a sentence has been said to its end.
  const toldOfTheEnd = new Set<(e: { announcement: string }) => void>();
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((event, run) => {
    const listener = run as unknown as (e: { announcement: string }) => void;
    if (event === "announcementFinished") toldOfTheEnd.add(listener);
    return { remove: () => void toldOfTheEnd.delete(listener) } as never;
  });
  const say = (text: string) => {
    heard.push(`said: ${text}`);
    saying = { text, until: Date.now() + A_SENTENCE_MS };
    setTimeout(() => {
      for (const tell of [...toldOfTheEnd]) tell({ announcement: text });
    }, A_SENTENCE_MS);
  };
  jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(say);
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(say);
  jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation((node, kind) => {
    const { props } = node as unknown as {
      props: { testID?: string; accessibilityLabel?: string };
    };
    if (kind !== "focus") return;
    const name = props.accessibilityLabel ?? props.testID;
    heard.push(`on: ${name}`);
    if (saying && Date.now() < saying.until) cutOff.push(`${saying.text} (by: ${name})`);
    saying = null;
  });
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(mockNeverAsked as never);
  global.fetch = mockFetch as never;
  Object.assign(server, { made: false, verified: false, terms: AGREEMENT, agreed: true });
  Object.assign(server, { asked: [], trouble: {} });
  mockKeychain.clear();
  // A phone the app has just been put on.
  await act(async () => {
    resetGate();
    resetBootForTests();
    resetRefreshMe();
    resetAgreementPrompt();
    await AsyncStorage.clear();
    useOnboarding.setState({ plan: null, step: null });
    useSettings.setState({ locale: "en", onboardingDone: false, onboardingAnswered: [] });
    useAccount.setState({ user: null, agreementRequired: false, previous: null });
  });
});
afterEach(async () => {
  global.fetch = (async () => Promise.reject(new TypeError("offline"))) as never;
  await act(async () => void (await signOut().catch(() => undefined)));
  takeHeldLink();
  takeCodePage();
  global.fetch = WAS;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe.each(["ios", "android"] as const)("on %s", (os) => {
  /** A phone whose system has its own question for notifications (Android since 13). */
  const phone = async (run: () => Promise<void>) => {
    const was = Object.getOwnPropertyDescriptor(Platform, "Version");
    Object.defineProperty(Platform, "Version", { value: 34, configurable: true });
    try {
      await onDevice({ os, width: 390, height: 844 }, run);
      if (reader) expect(cutOff).toEqual([]);
    } finally {
      if (was) Object.defineProperty(Platform, "Version", was);
    }
  };
  async function launch(): Promise<Rendered> {
    const r = await renderRouter(routesOn(os), { initialUrl: "/" });
    await pass(5000);
    expect(r.getPathname()).toBe("/landing");
    return r;
  }
  async function fillInCreateAccount() {
    await press("landing-create");
    await pass(1000);
    await type("sign-up-first", "Emma");
    await type("sign-up-last", "Dawson");
    await type("sign-up-email", EMAIL);
    await type("sign-up-password", PASSWORD);
    await type("sign-up-password2", PASSWORD);
    await press("sign-up-birth");
    await act(async () =>
      fireEvent(screen.getByTestId("sign-up-birth-wheel"), "pick", {
        nativeEvent: { month: 5, year: 1990 },
      }),
    );
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Done" })));
    await pass(1500);
    await press("check-agreement");
    heard = [];
  }
  async function createAccount() {
    await fillInCreateAccount();
    await press("sign-up-submit");
  }
  async function openLogIn() {
    await press("landing-login");
    await pass(1000);
    await type("sign-in-email", EMAIL);
    await type("sign-in-password", PASSWORD);
    heard = [];
  }
  /** What was heard since the last time this was asked. */
  const justHeard = () => {
    const last = heard.filter((h, i) => h !== heard[i - 1]);
    heard = [];
    return last;
  };
  /** This was heard since the last time this was asked, in this order, and nothing else. */
  const wasHeard = (...expected: string[]) => {
    const last = justHeard();
    if (reader) expect(last).toEqual(expected);
  };
  const asking = () =>
    screen.queryByTestId("first-entry")
      ? (screen.getByTestId(/^onboarding-(location|notifications)$/).props.testID as string)
      : null;
  /** The tabs cannot be reached by the screen reader while something is asked over them. */
  const shut = () => screen.queryByTestId("screen-explore") === null;

  /** The two questions, one after the other, each with the cursor, the tabs shut under them. */
  async function answerTheQuestions(r: Rendered) {
    expect([asking(), shut()]).toEqual(["onboarding-location", true]);
    wasHeard("on: Find parishes near you");
    await answerTheQuestionsFrom(r);
  }
  async function answerTheQuestionsFrom(r: Rendered) {
    // As long as it takes: nothing else comes up meanwhile.
    await pass(8000);
    expect([asking(), r.getPathname()]).toEqual(["onboarding-location", "/"]);
    wasHeard();
    await press("onboarding-continue");
    await pass(2000);
    expect([asking(), shut()]).toEqual(["onboarding-notifications", true]);
    wasHeard("on: Daily readings and reminders");
    await press("onboarding-continue");
    await pass(2000);
    expect(asking()).toBeNull();
    expect(useSettings.getState().onboardingDone).toBe(true);
  }
  /** The code page alone, over the tabs: no question with it, however long it is open. */
  async function theCodePageAlone(r: Rendered) {
    await pass(16_000);
    expect(r.getPathname()).toBe("/account/verify-email");
    expect(rootOf(r)).toEqual(["(tabs)", "account"]);
    expect(asking()).toBeNull();
    expect(screen.getByTestId("verify-code")).toBeVisible();
    // The doors, the page, and one welcome.
    wasHeard("on: The cathedral doors are opening.", "on: Verify email", WELCOME);
  }
  const PRAYER_LINK = "https://etviafidei.com/prayers/our-father";
  /** The prayer, in its own tab, with that tab's first page under it, and nothing over it. */
  function theLinkIsOpen(r: Rendered) {
    expect(r.getPathname()).toBe("/prayers/our-father");
    expect(rootOf(r)).toEqual(["(tabs)"]);
    expect(stackOf(r, "(explore)")).toEqual(["index", "prayers/[slug]"]);
    wasHeard("on: Our Father");
  }
  /** The longest ways in are gone with a screen reader and without one. */
  const WITH_AND_WITHOUT = [
    ["with a screen reader", true],
    ["without one", false],
  ] as const;

  it.each(WITH_AND_WITHOUT)(
    "Create account on a new phone, come by a link, %s: the code page, the questions, then the link",
    (_name, on) =>
      phone(async () => {
        reader = on;
        const r = await launch();
        await tapLink(PRAYER_LINK);
        await createAccount();
        await theCodePageAlone(r);
        await press("verify-later");
        await pass(2000);
        await answerTheQuestions(r);
        theLinkIsOpen(r);
      }),
  );

  it("the code is typed: verified, Continue, the questions, and the tabs are named last", () =>
    phone(async () => {
      const r = await launch();
      await createAccount();
      await theCodePageAlone(r);
      await type("verify-code", "123 456");
      await press("verify-submit");
      await pass(2000);
      wasHeard("on: Your email is verified. Thank you!");
      expect(asking()).toBeNull();
      await press("verify-continue");
      await pass(2000);
      await answerTheQuestions(r);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/", ["(tabs)"]]);
      wasHeard("on: A quiet place to pray, to learn, and to return.");
      expect(shut()).toBe(false);
    }));

  it("Not now while Resend is on its way: the page in front is named, then what came of it is said, whole", () =>
    phone(async () => {
      useSettings.setState({ onboardingDone: true });
      const r = await launch();
      await createAccount();
      await theCodePageAlone(r);
      await press("verify-resend");
      await press("verify-later");
      await pass(3000);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/", ["(tabs)"]]);
      wasHeard(
        "on: A quiet place to pray, to learn, and to return.",
        `said: ${translate("en", "site:auth.verify.code.resent", { email: EMAIL })}`,
      );
    }));

  it("the email's own link is tapped while the code page is open: one Continue, and on to the questions", () =>
    phone(async () => {
      const r = await launch();
      await createAccount();
      await theCodePageAlone(r);
      await tapTheEmailsLink();
      await pass(3000);
      expect(r.getPathname()).toBe("/verify-email");
      expect(justHeard().at(-1)).toBe("on: Your email is verified. Thank you!");
      await press("verify-link-continue");
      await pass(2000);
      expect(rootOf(r)).toEqual(["(tabs)"]);
      await answerTheQuestions(r);
    }));

  it("the email's link over the code page in another tab, Continue pressed three times: back in that tab, and no further", () =>
    phone(async () => {
      server.made = true;
      useSettings.setState({ onboardingDone: true });
      const r = await launch();
      await openLogIn();
      await press("sign-in-submit");
      await pass(9000);
      await tapLink("https://etviafidei.com/profile");
      await pass(1500);
      // The link without its token asks for the code.
      await tapLink("https://etviafidei.com/verify-email");
      await pass(1500);
      expect([r.getPathname(), rootOf(r)]).toEqual([
        "/account/verify-email",
        ["(tabs)", "account"],
      ]);
      await tapTheEmailsLink();
      await pass(3000);
      expect(rootOf(r)).toEqual(["(tabs)", "account", "verify-email"]);
      const goOn = pressOf(screen.getByTestId("verify-link-continue"));
      await act(async () => {
        goOn();
        goOn();
      });
      await act(async () => goOn());
      await pass(2000);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/profile", ["(tabs)"]]);
    }));

  it("the email's link is tapped while the doors open: the code page has nothing left to ask, and does not come", () =>
    phone(async () => {
      const r = await launch();
      await createAccount();
      while (r.getPathname() !== "/landing") await pass(100);
      await pass(2000);
      wasHeard("on: The cathedral doors are opening.");
      await tapTheEmailsLink();
      await pass(12_000);
      expect([r.getPathname(), asking()]).toEqual(["/verify-email", null]);
      wasHeard("on: Your email is verified. Thank you!", WELCOME);
      await press("verify-link-continue");
      await pass(2000);
      await answerTheQuestions(r);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/", ["(tabs)"]]);
      wasHeard("on: A quiet place to pray, to learn, and to return.");
    }));

  it("the email's link is tapped during a question: its page is not covered, and the question comes back", () =>
    phone(async () => {
      const r = await launch();
      await createAccount();
      await theCodePageAlone(r);
      await press("verify-later");
      await pass(2000);
      expect(asking()).toBe("onboarding-location");
      await tapTheEmailsLink();
      await pass(3000);
      expect([r.getPathname(), asking()]).toEqual(["/verify-email", null]);
      expect(screen.getByTestId("verify-link-result")).toBeVisible();
      heard = [];
      await press("verify-link-continue");
      await pass(2000);
      await answerTheQuestions(r);
    }));

  it("Create account where the questions were answered long ago: the code page, then the link", () =>
    phone(async () => {
      useSettings.setState({ onboardingDone: true });
      const r = await launch();
      await tapLink(PRAYER_LINK);
      await createAccount();
      await theCodePageAlone(r);
      await press("verify-later");
      await pass(2000);
      theLinkIsOpen(r);
    }));

  it.each(WITH_AND_WITHOUT)(
    "Log in on a new phone, come by a link, %s: the questions, then the link; a later link waits for neither",
    (_name, on) =>
      phone(async () => {
        reader = on;
        server.made = true;
        const r = await launch();
        await tapLink("https://etviafidei.com/saints/saint-joseph");
        await openLogIn();
        await press("sign-in-submit");
        await pass(9000);
        wasHeard(
          "on: The cathedral doors are opening.",
          "on: A quiet place to pray, to learn, and to return.",
          WELCOME,
          "on: Find parishes near you",
        );
        // Tapped during the question: it waits too, and is the one that opens (the last one asked for).
        await tapLink(PRAYER_LINK);
        await pass(2000);
        expect([asking(), r.getPathname()]).toEqual(["onboarding-location", "/"]);
        wasHeard();
        heard = ["on: Find parishes near you"];
        await answerTheQuestions(r);
        theLinkIsOpen(r);
        await tapLink("https://etviafidei.com/profile/settings");
        await pass(1500);
        expect(r.getPathname()).toBe("/profile/settings");
      }),
  );

  it("a link to another tab's own first page waits too; then that tab is the one that is named", () =>
    phone(async () => {
      server.made = true;
      const r = await launch();
      await tapLink("https://etviafidei.com/profile");
      await openLogIn();
      await press("sign-in-submit");
      await pass(9000);
      expect(justHeard().at(-1)).toBe("on: Find parishes near you");
      heard = ["on: Find parishes near you"];
      await answerTheQuestions(r);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/profile", ["(tabs)"]]);
      expect(stackOf(r, "(profile)")).toEqual(["profile"]);
      // Profile's heading is the member's name.
      wasHeard("on: Emma Dawson");
    }));

  it("what the first page has to say of itself waits for the last question, and then for the page's name", () =>
    phone(async () => {
      server.made = true;
      const r = await launch();
      // The third and last try for the day fails while the first question is open.
      server.trouble["GET /today"] = { after: 3000, answer: [500] };
      await openLogIn();
      await press("sign-in-submit");
      await pass(9000);
      heard = ["on: Find parishes near you"];
      await answerTheQuestions(r);
      expect(server.asked.filter((a) => a === "GET /today")).toHaveLength(3);
      wasHeard(
        "on: A quiet place to pray, to learn, and to return.",
        "said: Something went wrong. Please try again.",
      );
    }));

  it("a reminder tapped while the code page or a question is open waits for both, then opens its prayer", () =>
    phone(async () => {
      const r = await launch();
      await createAccount();
      await theCodePageAlone(r);
      await tap(reminderResponse("morning", "Our Father", "/prayers/our-father"));
      await pass(2000);
      expect(r.getPathname()).toBe("/account/verify-email");
      wasHeard();
      await press("verify-later");
      await pass(2000);
      await answerTheQuestions(r);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/prayers/our-father", ["(tabs)"]]);
      expect(stackOf(r, "(content)")).toEqual(["my-content", "prayers/[slug]"]);
      wasHeard("on: Our Father");
    }));

  it("an answer to Log in that comes while Forgot password stands over it: in, and nothing is left over the tabs", () =>
    phone(async () => {
      server.made = true;
      useSettings.setState({ onboardingDone: true });
      const r = await launch();
      await openLogIn();
      const run = pressOf(screen.getByTestId("sign-in-submit"));
      await act(async () => {
        run();
        run();
      });
      await press("sign-in-forgot");
      expect(r.getPathname()).toBe("/account/forgot-password");
      // The address came along, and no route has it.
      expect(screen.getByTestId("forgot-email").props.value).toBe(EMAIL);
      expect(JSON.stringify(r.getRouterState())).not.toContain("emma");
      await pass(9000);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/", ["(tabs)"]]);
      expect(server.asked.filter((a) => a === "POST /auth/login")).toHaveLength(1);
      expect(justHeard().filter((h) => h.startsWith("said:"))).toEqual([WELCOME]);
    }));

  /** The email's link is left: the doors, the tabs, one welcome, and what follows it. */
  async function leaveTheLink(r: Rendered, ...then: string[]) {
    expect([r.getPathname(), rootOf(r)]).toEqual([
      "/verify-email",
      ["landing", "account", "verify-email"],
    ]);
    expect(justHeard().at(-1)).toBe("on: Your email is verified. Thank you!");
    await press("verify-link-continue");
    await pass(12_000);
    expect([r.getPathname(), rootOf(r)]).toEqual(["/", ["(tabs)"]]);
    wasHeard(
      "on: The cathedral doors are opening.",
      "on: A quiet place to pray, to learn, and to return.",
      WELCOME,
      ...then,
    );
  }

  it.each([
    ["has been answered", 200],
    ["is still being checked", 8000],
  ])(
    "Log in is answered while the email's link, which %s, stands over it: that page stays, and the doors open after it",
    (_, after) =>
      phone(async () => {
        server.made = true;
        useSettings.setState({ onboardingDone: true });
        const r = await launch();
        await openLogIn();
        server.trouble["POST /auth/login"] = { after: 4000 };
        server.trouble["POST /auth/verify-email-link"] = { after };
        await press("sign-in-submit");
        await pass(1000);
        await tapTheEmailsLink();
        await pass(12_000);
        // The phone knows it as well, though nobody was logged in when the link was tapped.
        expect(useAccount.getState().user?.emailVerified).toBe(true);
        await leaveTheLink(r);
      }),
  );

  it.each([
    ["agreed", true],
    ["has yet to agree", false],
  ])(
    "the email's link is tapped while Create account finds the account an earlier try made (%s): the doors after it, and no code page",
    (_, agreed) =>
      phone(async () => {
        const r = await launch();
        await fillInCreateAccount();
        // The account is made, and its answer is lost.
        server.trouble["POST /auth/register"] = { after: 1000, answer: [503] };
        await press("sign-up-submit");
        await pass(9000);
        wasHeard("said: Something went wrong. Please try again.");
        Object.assign(server, { made: true, agreed });
        const taken = { error: { reason: "email_taken" } };
        server.trouble["POST /auth/register"] = { after: 1000, answer: [409, taken] };
        server.trouble["POST /auth/login"] = { after: 6000 };
        server.trouble["POST /auth/verify-email-link"] = { after: 9000 };
        await press("sign-up-submit");
        await pass(5000);
        await tapTheEmailsLink();
        await pass(15_000);
        await leaveTheLink(r, "on: Find parishes near you");
        await answerTheQuestionsFrom(r);
        // The Terms & Conditions are asked for where there is something to agree to, and last.
        expect(r.getPathname()).toBe(agreed ? "/" : "/account/agreement");
      }),
  );

  it.each([
    ["Log in", "auth/login", () => openLogIn(), "sign-in", "Email or password is incorrect."],
    [
      "Create account",
      "auth/register",
      () => fillInCreateAccount(),
      "sign-up",
      "Something went wrong. Please try again.",
    ],
    [
      "Forgot password",
      "auth/forgot-password",
      async () => {
        await openLogIn();
        await press("sign-in-forgot");
        await pass(1000);
      },
      "forgot",
      "Something went wrong. Please try again.",
    ],
    [
      "The Agreement",
      "agreement/accept",
      async (r: Rendered) => {
        await openTheAgreement(r, "on the way in");
        await press("check-agreement");
      },
      "agreement",
      translate("en", "site:agreement.failed"),
    ],
  ])(
    "%s is refused while the email's link stands over it: said there, whole, and written above its button",
    (_form, request, open, page, says) =>
      phone(async () => {
        const r = await launch();
        await open(r);
        const wrong = { error: { reason: "invalid_credentials" } };
        server.trouble[`POST /${request}`] = {
          after: 10_000,
          answer: request === "auth/login" ? [401, wrong] : [500],
        };
        await press(`${page}-submit`);
        await pass(4000);
        await tapTheEmailsLink();
        await pass(3000);
        expect(r.getPathname()).toBe("/verify-email");
        expect(justHeard().at(-1)).toBe("on: Your email is verified. Thank you!");
        await pass(8000);
        wasHeard(`said: ${says}`);
        await press("verify-link-continue");
        await pass(2000);
        expect(within(screen.getByTestId(`${page}-error`)).getByText(says)).toBeVisible();
        expect(justHeard().filter((h) => h.startsWith("said:"))).toEqual([]);
      }),
  );

  /** Logged in, and asked to agree: on the way in, or later over the tabs. */
  async function openTheAgreement(r: Rendered, where: string) {
    server.made = true;
    server.agreed = where === "over the tabs";
    await act(async () => useSettings.setState({ onboardingDone: true }));
    await openLogIn();
    await press("sign-in-submit");
    await pass(9000);
    if (server.agreed) {
      server.agreed = false;
      await act(async () => router.push("/account/agreement"));
      await pass(2000);
    }
    expect(r.getPathname()).toBe("/account/agreement");
    expect(rootOf(r)).toEqual([where === "over the tabs" ? "(tabs)" : "landing", "account"]);
  }
  /** Agreed to, and the email's link is tapped while that is on its way (it takes ten seconds). */
  async function agreeThenTapTheLink(answer?: [number, unknown?]) {
    server.trouble["POST /agreement/accept"] = { after: 10_000, answer };
    await press("check-agreement");
    await press("agreement-submit");
    await pass(2000);
    await tapTheEmailsLink();
    await pass(4000);
    expect(justHeard().at(-1)).toBe("on: Your email is verified. Thank you!");
    await pass(6000);
  }

  it.each(["on the way in", "over the tabs"])(
    "the Agreement, %s, is saved while the email's link stands over it: that page stays, and after it both have gone",
    (where) =>
      phone(async () => {
        const r = await launch();
        await openTheAgreement(r, where);
        await agreeThenTapTheLink();
        wasHeard("said: You agreed to the Terms & Conditions.");
        expect(r.getPathname()).toBe("/verify-email");
        await press("verify-link-continue");
        await pass(9000);
        expect([r.getPathname(), rootOf(r)]).toEqual(["/", ["(tabs)"]]);
        // The page that has done its work is not named again.
        expect(justHeard()).not.toContain("on: Terms & Conditions");
      }),
  );

  it("the account is deleted from the Agreement while the email's link stands over it: that page stays, and the landing says it after it", () =>
    phone(async () => {
      const r = await launch();
      await openTheAgreement(r, "on the way in");
      await act(async () => router.push("/account/delete"));
      await pass(2000);
      await type("delete-password", PASSWORD);
      server.trouble["DELETE /me"] = { after: 6000 };
      heard = [];
      await press("delete-submit");
      await pass(3000);
      await tapTheEmailsLink();
      await pass(12_000);
      expect(rootOf(r)).toEqual(["landing", "account", "verify-email"]);
      expect(justHeard().at(-1)).toBe("on: Your email is verified. Thank you!");
      await press("verify-link-continue");
      await pass(5000);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/landing", ["landing"]]);
      wasHeard("on: Via Fidei", `said: ${translate("en", "account.deleted")}`);
    }));

  it("a newer text came as the Agreement was sent, under the email's link: said there, and the box says why it is empty", () =>
    phone(async () => {
      const r = await launch();
      await openTheAgreement(r, "on the way in");
      server.terms = { ...AGREEMENT, version: "2027-02-01", sha256: "b".repeat(64) };
      await agreeThenTapTheLink([409, { error: { reason: "agreement_outdated" } }]);
      const why = translate("en", "account.agreementChanged");
      wasHeard(`said: ${why}`);
      expect(r.getPathname()).toBe("/verify-email");
      await press("verify-link-continue");
      await pass(2000);
      expect(r.getPathname()).toBe("/account/agreement");
      const said = screen.getByTestId("check-agreement-error", { includeHiddenElements: true });
      expect(said).toHaveTextContent(why);
      expect(justHeard().filter((h) => h.startsWith("said:"))).toEqual([]);
      // The box is empty again: nothing is sent until the member has agreed to the newer text.
      const sent = server.asked.length;
      await press("agreement-submit");
      await pass(1000);
      expect(said).toHaveTextContent(translate("en", "account.checkThisBox"));
      expect(server.asked).toHaveLength(sent);
    }));

  it("Back was pressed as Log in was refused: first the landing has the cursor, then it is said, whole", () =>
    phone(async () => {
      const r = await launch();
      await openLogIn();
      await press("sign-in-submit");
      const back = within(screen.getByTestId("screen-sign-in")).getByTestId("header-back");
      await act(async () => fireEvent.press(back));
      await pass(3000);
      expect([r.getPathname(), rootOf(r)]).toEqual(["/landing", ["landing"]]);
      // Back keeps the place: the button that opened the page.
      wasHeard("on: Log in", "said: Email or password is incorrect.");
    }));

  it("Back was pressed while the account was being made: in all the same, through one landing", () =>
    phone(async () => {
      const r = await launch();
      await createAccount();
      const back = within(screen.getByTestId("screen-sign-up")).getByTestId("header-back");
      await act(async () => fireEvent.press(back));
      expect([r.getPathname(), rootOf(r)]).toEqual(["/landing", ["landing"]]);
      await pass(1000);
      expect(rootOf(r)).toEqual(["landing"]);
      await pass(6000);
      expect([r.getPathname(), rootOf(r)]).toEqual([
        "/account/verify-email",
        ["(tabs)", "account"],
      ]);
    }));
});
