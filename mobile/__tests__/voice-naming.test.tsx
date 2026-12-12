/**
 * A page is named before anything else is said on it (src/a11y/naming.ts): the heading, whole,
 * then what the page has to say, whole, each once, with VoiceOver and with TalkBack.
 */
import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";
import { createRef, type RefObject } from "react";
import { Platform, type View } from "react-native";

import { announceAfterClosing, createNaming, type Naming, type ViewRef } from "@/a11y";
import { signedInForTests } from "@/onboarding/gate";
import { translate } from "@/i18n";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import {
  cutOff,
  heardAll,
  landedOn,
  listen,
  onDevice,
  openAt,
  passing,
  quiet,
  said,
} from "./support/app";

/** What the website answers, by path; everything else cannot be reached. */
const mockAnswers: Record<string, unknown> = {};
const mockAsked: string[] = [];
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (path: string) => {
        mockAsked.push(path);
        await new Promise((r) => setTimeout(r, 120));
        if (!(path in mockAnswers)) throw new ApiError("offline", 0);
        return { data: mockAnswers[path], source: "network", stale: false };
      },
      store: async () => undefined,
      send: async () => {
        throw new ApiError("offline", 0);
      },
    }),
    getAccountApi: () => ({
      agreementCheck: async () => {
        await new Promise((r) => setTimeout(r, 120));
        return { doc: null, state: "unknown", error: new ApiError("offline", 0) };
      },
      savedAgreement: async () => null,
      me: async () => null,
      logout: async () => undefined,
    }),
    getSession: () => ({ signedIn: async () => false, accessToken: async () => null }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const mockNetwork = { online: true };
jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: async () => ({
    isConnected: mockNetwork.online,
    isInternetReachable: mockNetwork.online,
  }),
}));

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const SYSTEMS = ["ios", "android"] as const;

beforeEach(async () => {
  listen();
  for (const path of Object.keys(mockAnswers)) delete mockAnswers[path];
  mockAsked.length = 0;
  mockNetwork.online = true;
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman", myParish: null });
    signedInForTests();
  });
});
afterEach(async () => {
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

describe.each(SYSTEMS)("one page at a time (%s)", (os) => {
  const was = Platform.OS;
  let pages: Naming[] = [];
  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    pages = [];
  });
  afterEach(() => {
    for (const page of pages) page.leave();
    jest.useRealTimers();
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
  });
  const node = (testID: string): RefObject<ViewRef | null> => {
    const ref = createRef<View>() as RefObject<ViewRef | null>;
    ref.current = { props: { testID } } as never;
    return ref;
  };
  const heading = node("heading");
  const page = (name: string): Naming => {
    const naming = createNaming();
    naming.title(name);
    pages.push(naming);
    return naming;
  };
  const pass = (ms: number) => jest.advanceTimersByTime(ms);

  it("the heading first, then everything that came meanwhile, in one, in order", () => {
    const p = page("Prayers");
    p.say("You're offline.");
    p.open(null, heading);
    pass(200);
    p.say("Two were found");
    expect(heardAll()).toEqual([]);
    pass(250);
    expect(heardAll()).toEqual(["focus:heading"]);
    pass(299);
    expect(said()).toEqual([]);
    pass(1);
    expect(heardAll()).toEqual(["focus:heading", "said:You're offline. Two were found"]);
    // From now on at once.
    p.say("Saved");
    expect(said().at(-1)).toBe("Saved");
    pass(5000);
    expect(heardAll()).toHaveLength(3);
  });

  it("what has gone by then is not said", () => {
    const p = page("Prayers");
    p.open(null, heading);
    const unsay = p.say("You're offline.");
    pass(300);
    unsay();
    pass(5000);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  it("a name that comes while the first move is due is said by that one move", () => {
    const p = page("Loading");
    p.open(null, heading);
    pass(120);
    p.title("How to pray the Rosary");
    p.named(heading);
    pass(5000);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  it("a name that comes just before the move is drawn before it is said, still once", () => {
    const p = page("Loading");
    p.open(null, heading);
    pass(440);
    p.title("How to pray the Rosary");
    p.named(heading);
    pass(200);
    expect(heardAll()).toEqual([]);
    pass(50);
    expect(heardAll()).toEqual(["focus:heading"]);
    pass(5000);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  it("shortly after the move: named again only when the name has changed", () => {
    const same = page("Sources");
    same.open(null, heading);
    pass(700);
    same.named(heading);
    pass(5000);
    expect(heardAll()).toEqual(["focus:heading"]);
    same.leave();
    quiet();
    const other = page("Loading");
    other.open(null, heading);
    pass(700);
    other.say("It is not on this phone yet.");
    other.title("Saint Dominic");
    other.named(heading);
    pass(5000);
    // What there is to say still comes after the name.
    expect(heardAll()).toEqual([
      "focus:heading",
      "focus:heading",
      "said:It is not on this phone yet.",
    ]);
  });

  it("long after it, or once something else was on its way, the same name is said again", () => {
    const p = page("Sources");
    p.open(null, heading);
    pass(3000);
    p.named(heading);
    pass(1000);
    expect(heardAll()).toEqual(["focus:heading", "focus:heading"]);
    p.startOver();
    p.named(heading);
    pass(1000);
    expect(heardAll()).toHaveLength(3);
  });

  it("come back to, the reader is on what was pressed, and the name does not take it away", () => {
    const p = page("Loading");
    p.open(node("pressed"), heading);
    pass(500);
    p.title("Prayers");
    p.named(heading);
    pass(1000);
    expect(heardAll()).toEqual(["focus:pressed"]);
  });

  it("left before it was named: silent until it is in front again, then the name and the words", () => {
    const p = page("Prayers");
    p.open(null, heading);
    p.say("You're offline.");
    pass(300);
    p.leave();
    pass(5000);
    expect(heardAll()).toEqual([]);
    p.focus(heading, 0);
    p.named(heading);
    pass(1000);
    expect(heardAll()).toEqual([]);
    p.open(null, heading);
    pass(1000);
    expect(heardAll()).toEqual(["focus:heading", "said:You're offline."]);
  });

  it("what comes of a form after its page was left is said once the page in front is named", () => {
    const form = page("Name");
    form.open(null, heading);
    pass(1000);
    quiet();
    // The next page is in front before the form's own effects have ended.
    const next = page("Explore");
    next.open(null, node("explore"));
    form.leave();
    pass(100);
    form.say("Your name could not be saved");
    next.say("You're offline");
    pass(1000);
    expect(heardAll()).toEqual([
      "focus:explore",
      "said:Your name could not be saved. You're offline",
    ]);
    form.say("Saved");
    expect(said().at(-1)).toBe("Saved");
  });

  it("the words after a page has closed wait for the name of the page that comes", () => {
    const p = page("Journals");
    announceAfterClosing("Journal saved.");
    pass(100);
    p.open(null, heading);
    pass(700);
    expect(heardAll()).toEqual(["focus:heading"]);
    pass(50);
    expect(heardAll()).toEqual(["focus:heading", "said:Journal saved."]);
    // Where no page is being named they come when they are due.
    const unsay = announceAfterClosing("Deleted.");
    pass(749);
    unsay();
    announceAfterClosing("Gone.", 400);
    pass(400);
    expect(heardAll()).toHaveLength(3);
    expect(said().at(-1)).toBe("Gone.");
  });
});

describe.each(SYSTEMS)("a page that opens with a reason (%s)", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);
  const go = async (url: string) => {
    quiet();
    await act(async () => router.navigate(url as never));
    await passing(2500);
  };
  const NOT_HERE = en("offline.nothingSaved");

  it.each([
    ["/calendar", NOT_HERE],
    ["/explore/saints", NOT_HERE],
    ["/explore/history", NOT_HERE],
    ["/explore/novenas", NOT_HERE],
    ["/explore/prayers", NOT_HERE],
    ["/guides/how-to-pray-the-rosary", NOT_HERE],
    ["/saints/saint-dominic", NOT_HERE],
    ["/parishes/holy-name-cathedral", NOT_HERE],
    ["/parishes", NOT_HERE],
    ["/sources", NOT_HERE],
    ["/sources/for/cmttmdec40fpr4kukeflq0txe", NOT_HERE],
    ["/search?q=mary", NOT_HERE],
    ["/profile/account/terms", en("terms.needsInternet")],
    ["/profile/account/privacy", en("terms.needsInternet")],
  ])("%s: its name, then why it is empty, each whole and once", (url, reason) =>
    onPhone(async () => {
      await openAt("/favorites");
      await go(url);
      expect(heardAll()).toEqual(["focus:screen-title", `said:${reason}`]);
      expect(cutOff()).toEqual([]);
    }),
  );

  it("My Parish, with its website out of reach: the parish's name, then why", () =>
    onPhone(async () => {
      mockNetwork.online = false;
      await act(async () =>
        useSettings.getState().setMyParish({
          id: "pa1",
          slug: "holy-name-cathedral",
          title: "Holy Name Cathedral",
          url: "https://etviafidei.com/parishes/holy-name-cathedral",
        }),
      );
      await openAt("/favorites");
      await go("/parish");
      expect(landedOn()).toBe("my-parish-title");
      expect(said()).toEqual([en("account.offline")]);
      expect(heardAll().at(-1)).toBe(`said:${en("account.offline")}`);
      expect(cutOff()).toEqual([]);
    }));

  it("Search opened with a word: its name, then how many were found", () =>
    onPhone(async () => {
      mockAnswers["/search"] = {
        items: [],
        counts: { all: 5053 },
        page: { number: 1, size: 30, count: 169, total: 5053 },
      };
      await openAt("/favorites");
      await go("/search?q=mary");
      expect(heardAll()).toHaveLength(2);
      expect(landedOn()).toBe("screen-title");
      expect(said()[0]).toMatch(/mary|No results/);
      expect(cutOff()).toEqual([]);
    }));

  it("the same reason again after Try again is said again", () =>
    onPhone(async () => {
      await openAt("/favorites");
      await go("/explore/saints");
      quiet();
      await fireEvent.press(screen.getByRole("button", { name: en("error.retry") }));
      await passing(2000);
      expect(said()).toEqual([NOT_HERE]);
    }));
});
