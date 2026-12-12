/**
 * A later version of the Terms & Conditions that nobody has to agree to again (1.4, design D8):
 * told once per version, per account, on this device, with the system's own alert, at launch or
 * after a sign-in, and never over a prayer. What the app knows of the member's version comes
 * from the account code (src/account) against a small server; a version that must be agreed to
 * has its page (agreement-page.test.tsx).
 */
import { act, render } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert, AppState, type AlertButton, type AlertOptions } from "react-native";

import {
  acceptAgreement,
  bootAccount,
  deleteAccount,
  refreshMe,
  resetBootForTests,
  resetRefreshMe,
  signIn,
  signOut,
} from "@/account";
import { TermsNotice, TERMS_NOTICE_DELAY_MS } from "@/account/TermsNotice";
import type { AgreementCheck, AgreementDoc, AgreementStanding, User } from "@/api/account";
import { ApiError } from "@/api/errors";
import { announce } from "@/a11y";
import { forgetTheVoice } from "@/a11y/voice";
import { usePlayer, type PlayerState } from "@/audio";
import { translate } from "@/i18n";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { lastAgreedTo, termsDue, useTerms, type TermsStanding } from "@/store/terms";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const EXPLORE = ["(tabs)", "(explore)"];
const PROFILE = ["(tabs)", "(profile)", "profile"];
const A_PRAYER = ["(tabs)", "(explore)", "prayers", "[slug]"];
const mockWhere = { segments: EXPLORE };
jest.mock("expo-router", () => ({
  useSegments: () => mockWhere.segments,
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(run, [run]),
}));
/** The welcome after a sign-in: heard at once, unless a test holds it. */
const mockWelcome = { heard: Promise.resolve() as Promise<void> };
jest.mock("@/onboarding/welcome", () => ({ whenWelcomeHeard: () => mockWelcome.heard }));

const OLD = "2026-12-12";
const NEW = "2027-03-01";
const SUMMARY = "The support address changed.";
const docOf = (version: string, over: Partial<AgreementDoc> = {}) =>
  ({
    version,
    sha256: version.padEnd(64, "0"),
    locale: "en",
    title: "Via Fidei Agreement",
    material: false,
    changeSummary: SUMMARY,
    screen: { title: "Via Fidei Agreement", englishShown: null },
    ...over,
  }) as unknown as AgreementDoc;
const standingOf = (accepted: string | null, required = false): AgreementStanding => ({
  required,
  version: NEW,
  sha256: NEW.padEnd(64, "0"),
  accepted: accepted ? { version: accepted, at: "2026-12-12T12:00:00.000Z" } : null,
});
const EMMA = {
  id: "u1",
  email: "emma.dawson@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  emailVerified: true,
} as User;

const mockServer = {
  /** The text at hand in this run, and the server's own when it is asked for fresh. */
  kept: null as AgreementDoc | null,
  doc: null as AgreementDoc | null,
  standing: null as AgreementStanding | null,
  signedIn: true,
  /** What the app does once the session has ended (src/api/session.ts). */
  ended: (() => undefined) as () => void,
};
const mockApi = {
  agreementCheck: jest.fn(async (_locale: string, fresh = false): Promise<AgreementCheck> => {
    const doc = fresh ? mockServer.doc : (mockServer.kept ?? mockServer.doc);
    return doc
      ? { doc, state: "live" }
      : { doc: null, state: "unknown", error: new ApiError("offline", 0) };
  }),
  agreement: async () => mockServer.doc,
  me: jest.fn(async () => ({ user: EMMA, agreement: mockServer.standing })),
  login: async () => ({ user: EMMA, agreement: mockServer.standing }),
  acceptAgreement: async () => ({ agreement: standingOf(NEW) }),
  // Both end the session themselves before they answer (src/api/account.ts).
  logout: async () => mockServer.ended(),
  deleteAccount: async () => mockServer.ended(),
};
jest.mock("@/api", () => ({
  getAccountApi: () => mockApi,
  getApiClient: () => ({}),
  getSession: () => ({ signedIn: async () => mockServer.signedIn, whose: async () => null }),
  setOnSignedOut: (then: () => void) => {
    mockServer.ended = then;
  },
}));
jest.mock("@/sync/account", () => ({
  adoptPhoneSettings: jest.fn(),
  resetSync: jest.fn(),
  sendWhatWaits: () => null,
  setAccountApi: jest.fn(),
  startAccountSync: jest.fn(),
  syncNow: jest.fn(),
  watchChanges: jest.fn(),
}));

let alert: jest.SpyInstance;
type Shown = { title: string; body?: string; buttons: AlertButton[]; options?: AlertOptions };
const shown = (): Shown[] =>
  alert.mock.calls.map(
    ([title, body, buttons, options]) => ({ title, body, buttons, options }) as Shown,
  );
const answer = (button: number, of = shown().length - 1) =>
  act(async () => shown()[of]!.buttons[button]!.onPress?.());
const READ = 0;
const OK = 1;

async function pass(ms: number) {
  for (let left = ms; left >= 0; left -= 250) {
    await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(left, 250))));
  }
}
const soon = () => pass(TERMS_NOTICE_DELAY_MS);

/** The notice as the root mounts it, and the tabs as they change around it. */
async function launch(ready = true) {
  const r = await render(<TermsNotice ready={ready} />);
  return {
    go: async (segments: string[]) => {
      mockWhere.segments = segments;
      await r.rerender(<TermsNotice ready={ready} />);
    },
    ready: () => r.rerender(<TermsNotice ready />),
    close: () => r.unmount(),
  };
}
const learn = (agreement: AgreementStanding | null, userId = EMMA.id) =>
  act(async () => useTerms.getState().learn(userId, agreement));
const play = (state: PlayerState) => act(async () => usePlayer.setState({ state }));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2027, 2, 2, 12, 0) });
  forgetTheVoice();
  mockWhere.segments = EXPLORE;
  mockWelcome.heard = Promise.resolve();
  Object.assign(mockServer, {
    kept: null,
    doc: docOf(NEW),
    standing: standingOf(OLD),
    signedIn: true,
    ended: () => undefined,
  });
  mockApi.agreementCheck.mockClear();
  mockApi.me.mockClear();
  mockRouter.push.mockClear();
  resetBootForTests();
  resetRefreshMe();
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  alert.mockClear();
  await act(async () => {
    useAccount.setState({ user: EMMA, agreementRequired: false, previous: null });
    useTerms.setState({ standing: null, told: [], agreed: [] });
    usePlayer.setState({ state: "idle" });
    useSettings.setState({ locale: null });
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("who is told, and of what", () => {
  const of = (accepted: string | null, over: Partial<TermsStanding> = {}): TermsStanding => ({
    userId: "u1",
    version: NEW,
    accepted,
    required: false,
    ...over,
  });
  it.each<
    [
      string,
      string | null,
      TermsStanding | null,
      { userId: string; version: string }[],
      string | null,
    ]
  >([
    ["agreed to an earlier one", "u1", of(OLD), [], NEW],
    ["told already", "u1", of(OLD), [{ userId: "u1", version: NEW }], null],
    ["told of the one before", "u1", of(OLD), [{ userId: "u1", version: "2027-01-01" }], NEW],
    ["only another account was told", "u1", of(OLD), [{ userId: "u2", version: NEW }], NEW],
    ["agreed to this one", "u1", of(NEW), [], null],
    ["agreed to none yet: the page that asks", "u1", of(null), [], null],
    ["must agree to it: the page that asks", "u1", of(OLD, { required: true }), [], null],
    ["the server has not said", "u1", null, [], null],
    ["what is known is another member's", "u1", of(OLD, { userId: "u2" }), [], null],
    ["nobody is signed in", null, of(OLD), [], null],
  ])("%s", (_name, userId, standing, told, due) => {
    expect(termsDue(userId, standing, told)).toBe(due);
  });

  it("the accounts told are kept on this device, however many, the last version of each", async () => {
    await learn(standingOf(OLD));
    for (let i = 1; i <= 12; i += 1) useTerms.getState().tell(`u${i}`, OLD);
    useTerms.getState().tell("u5", NEW);
    await pass(0);
    const saved = JSON.parse((await AsyncStorage.getItem("viafidei-terms"))!) as {
      state: Record<string, unknown>;
    };
    // Only that, and what each agreed to last: what the server said about the member is asked
    // for again at each launch.
    expect(Object.keys(saved.state)).toEqual(["told", "agreed"]);
    expect(saved.state.agreed).toEqual([{ userId: "u1", version: OLD }]);
    const told = saved.state.told as { userId: string; version: string }[];
    expect(told).toHaveLength(12);
    expect(told[0]).toEqual({ userId: "u5", version: NEW });
    expect(told.at(-1)).toEqual({ userId: "u1", version: OLD });
    expect(told.filter((x) => x.userId === "u5")).toHaveLength(1);
  });

  it("what a member agreed to last is known here also once the server no longer counts it", async () => {
    const last = (userId = "u1") => lastAgreedTo(userId, useTerms.getState());
    expect(last()).toBeNull();
    await learn(standingOf(OLD));
    expect(last()).toBe(OLD);
    // A version that asks everybody again: the server names no agreement that counts.
    await learn({ ...standingOf(null, true), version: "2027-06-01" });
    expect(useTerms.getState().standing!.accepted).toBeNull();
    expect(last()).toBe(OLD);
    // Of somebody else of this device nothing is known by it.
    expect(last("u2")).toBeNull();
    // Agreed to: that one, at the next launch too.
    await learn({ ...standingOf("2027-06-01"), version: "2027-06-01" });
    await pass(0);
    const kept = (await AsyncStorage.getItem("viafidei-terms"))!;
    await act(async () => {
      useTerms.setState({ standing: null, told: [], agreed: [] });
      await AsyncStorage.setItem("viafidei-terms", kept);
      await useTerms.persist.rehydrate();
    });
    expect(last()).toBe("2027-06-01");
  });

  it("the server names it, also on a phone that never heard of it and once it no longer counts", async () => {
    const last = () => lastAgreedTo("u1", useTerms.getState());
    const asked = { ...standingOf(null, true), version: "2027-06-01" };
    await learn({ ...asked, lastAccepted: { version: OLD, at: "2026-12-12T15:00:00.000Z" } });
    expect(useTerms.getState().standing!.accepted).toBeNull();
    expect(last()).toBe(OLD);
    // They never agreed to any: nothing is made up.
    await act(async () => useTerms.setState({ standing: null, agreed: [] }));
    await learn({ ...asked, lastAccepted: null });
    expect(last()).toBeNull();
  });

  it("a kept list that is broken is read as far as it is one", async () => {
    await AsyncStorage.setItem(
      "viafidei-terms",
      JSON.stringify({
        state: {
          told: [{ userId: "u1", version: NEW, more: 1 }, null, { userId: 3 }, "x"],
          agreed: "a word",
        },
        version: 1,
      }),
    );
    await act(async () => void (await useTerms.persist.rehydrate()));
    expect(useTerms.getState().told).toEqual([{ userId: "u1", version: NEW }]);
    expect(useTerms.getState().agreed).toEqual([]);
    // Kept by 1.3.1: what was told, and nothing of what was agreed to.
    await AsyncStorage.setItem("viafidei-terms", JSON.stringify({ state: {}, version: 1 }));
    await act(async () => void (await useTerms.persist.rehydrate()));
    expect(useTerms.getState().told).toEqual([]);
  });
});

describe("the notice", () => {
  it("at launch, once the tabs have been named: the title, what changed in one line, Read and OK", async () => {
    await learn(standingOf(OLD));
    await launch();
    await pass(TERMS_NOTICE_DELAY_MS - 250);
    expect(shown()).toEqual([]);
    await pass(250);
    expect(shown()).toHaveLength(1);
    const { title, body, buttons, options } = shown()[0]!;
    expect([title, body]).toEqual(["The Terms & Conditions were updated", SUMMARY]);
    // OK is what the two-finger Z, Android's Back and a tap beside it do.
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Read", undefined],
      ["OK", "cancel"],
    ]);
    expect(options).toMatchObject({ cancelable: true });
  });

  it("what the page in front is saying is heard to its end first", async () => {
    await learn(standingOf(OLD));
    await launch();
    await pass(TERMS_NOTICE_DELAY_MS - 500);
    announce("Something went wrong. Please try again.");
    await pass(1500);
    expect(shown()).toEqual([]);
    await pass(2000);
    expect(shown()).toHaveLength(1);
  });

  it("OK closes it for good: not at the next launch, nor at the next sign-in; another version is told again", async () => {
    await learn(standingOf(OLD));
    const first = await launch();
    await soon();
    await answer(OK);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await pass(5000);
    await first.close();
    // The next launch: only what this device kept is known, and the server says the same.
    const kept = (await AsyncStorage.getItem("viafidei-terms"))!;
    await act(async () => {
      useTerms.setState({ standing: null, told: [] });
      await AsyncStorage.setItem("viafidei-terms", kept);
      await useTerms.persist.rehydrate();
    });
    await learn(standingOf(OLD));
    await launch();
    await pass(5000);
    expect(shown()).toHaveLength(1);
    mockServer.doc = docOf("2027-06-01", { changeSummary: "A new one." });
    await learn({ ...standingOf(OLD), version: "2027-06-01" });
    await soon();
    expect(shown()).toHaveLength(2);
    expect(shown()[1]!.body).toBe("A new one.");
  });

  it("Read opens the app's own page of the terms, and it counts as told", async () => {
    await learn(standingOf(OLD));
    await launch();
    await soon();
    await answer(READ);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith("/account/terms");
    expect(useTerms.getState().told).toEqual([{ userId: "u1", version: NEW }]);
    await pass(5000);
    expect(shown()).toHaveLength(1);
  });

  it("closed with Android's Back, it counts as told", async () => {
    await learn(standingOf(OLD));
    await launch();
    await soon();
    await act(async () => shown()[0]!.options!.onDismiss?.());
    expect(useTerms.getState().told).toEqual([{ userId: "u1", version: NEW }]);
  });

  it("another member of the same device is told too", async () => {
    await act(async () => useTerms.getState().tell("u1", NEW));
    await act(async () => useAccount.setState({ user: { ...EMMA, id: "u2" } }));
    await learn(standingOf(OLD), "u2");
    await launch();
    await soon();
    expect(shown()).toHaveLength(1);
    await answer(OK);
    expect(useTerms.getState().told.map((x) => x.userId)).toEqual(["u2", "u1"]);
  });

  it("a version with nothing to name in one line is told by its title alone", async () => {
    mockServer.doc = docOf(NEW, { changeSummary: "  " });
    await learn(standingOf(OLD));
    await launch();
    await soon();
    expect(shown()[0]!.body).toBeUndefined();
  });

  it("several versions since the one agreed to: each with its day, the newest first", async () => {
    const change = (version: string, changeSummary: string) => ({
      ...{ version, effectiveDate: version, material: false, changeSummary },
    });
    mockServer.doc = docOf(NEW, {
      changes: [
        change(NEW, SUMMARY),
        change("2027-01-15", "Two words are plainer."),
        change(OLD, "What was agreed to."),
      ],
    });
    await learn(standingOf(OLD));
    await launch();
    await soon();
    expect(shown()[0]!.body).toBe(
      `March 1, 2027\n${SUMMARY}\n\nJanuary 15, 2027\nTwo words are plainer.`,
    );
  });

  it("in the reader's language, the line too", async () => {
    await act(async () => useSettings.setState({ locale: "es" }));
    mockServer.doc = docOf(NEW, { locale: "es", changeSummary: "Cambió la dirección." });
    await learn(standingOf(OLD));
    await launch();
    await soon();
    expect(mockApi.agreementCheck).toHaveBeenCalledWith("es");
    expect(shown()[0]).toMatchObject({
      title: translate("es", "terms.updated"),
      body: "Cambió la dirección.",
    });
    expect(shown()[0]!.buttons.map((b) => b.text)).toEqual([
      translate("es", "terms.read"),
      translate("es", "terms.ok"),
    ]);
  });
});

describe("when it waits", () => {
  it("for a version that must be agreed to, its page asks: no notice", async () => {
    await act(async () => useAccount.setState({ agreementRequired: true }));
    await learn(standingOf(OLD, true));
    await launch();
    await pass(5000);
    expect(shown()).toEqual([]);
  });

  it("until the tabs show and the first entry is over", async () => {
    await learn(standingOf(OLD));
    const app = await launch(false);
    await pass(5000);
    expect(shown()).toEqual([]);
    await app.ready();
    await soon();
    expect(shown()).toHaveLength(1);
  });

  it("while a prayer's page, or any page over a tab's first one, is open", async () => {
    await learn(standingOf(OLD));
    mockWhere.segments = A_PRAYER;
    const app = await launch();
    await pass(10_000);
    expect(shown()).toEqual([]);
    await app.go(["account", "verify-email"]);
    await pass(5000);
    expect(shown()).toEqual([]);
    await app.go(PROFILE);
    await soon();
    expect(shown()).toHaveLength(1);
  });

  it("opening a prayer before it comes stops it", async () => {
    await learn(standingOf(OLD));
    const app = await launch();
    await pass(1000);
    await app.go(A_PRAYER);
    await pass(5000);
    expect(shown()).toEqual([]);
  });

  it.each<PlayerState>(["preparing", "playing", "waiting", "paused"])(
    "while Pray along is %s, whatever page is open",
    async (state) => {
      await learn(standingOf(OLD));
      await play(state);
      await launch();
      await pass(10_000);
      expect(shown()).toEqual([]);
      await play("finished");
      await soon();
      expect(shown()).toHaveLength(1);
    },
  );

  it("while the app is not in front; and what happens under it brings no second one", async () => {
    const handlers = new Set<(s: string) => void>();
    jest.mocked(AppState.addEventListener).mockImplementation(((_: string, h: never) => {
      handlers.add(h);
      return { remove: () => handlers.delete(h) };
    }) as never);
    const app = (state: string) => act(async () => handlers.forEach((h) => h(state)));
    await learn(standingOf(OLD));
    const tabs = await launch();
    await app("background");
    await pass(5000);
    expect(shown()).toEqual([]);
    await app("active");
    await soon();
    expect(shown()).toHaveLength(1);
    // Left and opened again with it still up, or the tabs changed under it.
    await app("inactive");
    await app("active");
    await pass(5000);
    await tabs.go(PROFILE);
    await pass(5000);
    expect(shown()).toHaveLength(1);
    await answer(OK);
    await pass(5000);
    expect(shown()).toHaveLength(1);
  });

  it("after a sign-in, until the welcome has been heard to its end", async () => {
    let end: () => void = () => undefined;
    mockWelcome.heard = new Promise<void>((r) => (end = r));
    await learn(standingOf(OLD));
    await launch();
    await pass(5000);
    expect(shown()).toEqual([]);
    await act(async () => end());
    await pass(0);
    expect(shown()).toHaveLength(1);
  });

  it("for the text: without it there is nothing to say, and the next first page asks again", async () => {
    mockServer.doc = null;
    await learn(standingOf(OLD));
    const app = await launch();
    await pass(5000);
    expect(shown()).toEqual([]);
    expect(useTerms.getState().told).toEqual([]);
    mockServer.doc = docOf(NEW);
    await app.go(PROFILE);
    await soon();
    expect(shown()).toHaveLength(1);
  });

  it("never tells an earlier text's line for the new version: the server is asked past any kept copy", async () => {
    mockServer.kept = docOf(OLD, { changeSummary: "The line of the version agreed to." });
    await learn(standingOf(OLD));
    await launch();
    await soon();
    expect(mockApi.agreementCheck.mock.calls).toEqual([["en"], ["en", true]]);
    expect(shown()[0]!.body).toBe(SUMMARY);
  });
});

describe("where the app learns it", () => {
  const known = () => useTerms.getState().standing;
  const STANDING = { userId: "u1", version: NEW, accepted: OLD, required: false };

  it("at launch, from the member's own page of the server; offline, nothing is known", async () => {
    await bootAccount();
    expect(known()).toEqual(STANDING);
    await act(async () => useTerms.setState({ standing: null }));
    resetBootForTests();
    mockApi.me.mockImplementationOnce(async () => {
      throw new ApiError("offline", 0);
    });
    await bootAccount();
    expect(known()).toBeNull();
  });

  it("at a sign-in", async () => {
    await act(async () => useAccount.setState({ user: null }));
    await signIn(EMMA.email, "a-password");
    expect(known()).toEqual(STANDING);
  });

  it("when Profile shows, in an app left open since before the new version", async () => {
    await refreshMe();
    expect(known()).toEqual(STANDING);
  });

  it("from the answer to agreeing: nothing is left to tell", async () => {
    await act(async () => useAccount.setState({ agreementRequired: true }));
    await learn(standingOf(OLD, true));
    await act(async () => acceptAgreement(docOf(NEW)));
    expect(known()).toMatchObject({ accepted: NEW, required: false });
    await launch();
    await pass(5000);
    expect(shown()).toEqual([]);
  });

  it("a server without the Agreement says nothing, and nothing is told", async () => {
    mockServer.standing = null;
    await learn(standingOf(OLD));
    await bootAccount();
    expect(known()).toBeNull();
  });

  it("signing out keeps what the account was told; deleting it leaves nothing of it here", async () => {
    await bootAccount();
    await act(async () => {
      useTerms.getState().tell("u2", NEW);
      useTerms.getState().tell("u1", NEW);
      await signOut();
    });
    expect(useTerms.getState().told.map((x) => x.userId)).toEqual(["u1", "u2"]);
    await act(async () => void (await signIn(EMMA.email, "a-password")));
    await act(async () => deleteAccount("a-password"));
    expect(useAccount.getState()).toMatchObject({ user: null, previous: null });
    expect(useTerms.getState().told.map((x) => x.userId)).toEqual(["u2"]);
  });
});
