/**
 * A page is named before anything else is said on it (src/a11y/naming.ts): the heading, whole,
 * then what the page has to say, whole, each once, with VoiceOver and with TalkBack.
 */
import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";
import { createRef, type RefObject } from "react";
import { Platform, type View } from "react-native";

import {
  announceAfterClosing,
  createNaming,
  focusAfterSheet,
  focusScreenReaderOn,
  HEADING_WAIT_MAX_MS,
  moveCursor,
  spokenTogether,
  type Naming,
  type ViewRef,
} from "@/a11y";
import { PRAYER_WORD_MS } from "@/a11y/naming";
import { setPrayerSounding } from "@/a11y/prayerQuiet";
import { say } from "@/a11y/voice";
import { signedInForTests } from "@/onboarding/gate";
import { translate } from "@/i18n";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";

import { heardAll, landedOn, listen, onDevice, openAt, passing, quiet, said } from "./support/app";
import { read, sources } from "./support/source";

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

describe.each(SYSTEMS)("one voice (%s)", (os) => {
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
  /** Words that come to stand on the page (useAnnounced). */
  const tell = (p: Naming, text: string) => p.whileShown(() => say(text));
  const pass = (ms: number) => jest.advanceTimersByTime(ms);
  /** Sentences that were due together: TalkBack is given one, VoiceOver each behind the other. */
  const together = (...words: string[]) =>
    (os === "android" ? [words.reduce(spokenTogether)] : words).map((w) => `said:${w}`);

  it("the heading first, then everything that came meanwhile, in order", () => {
    const p = page("Prayers");
    tell(p, "You're offline.");
    p.open(null, heading);
    pass(200);
    tell(p, "Two were found");
    expect(heardAll()).toEqual([]);
    pass(250);
    expect(heardAll()).toEqual(["focus:heading"]);
    pass(299);
    expect(said()).toEqual([]);
    pass(1);
    expect(heardAll()).toEqual(["focus:heading", ...together("You're offline.", "Two were found")]);
    // From now on at once.
    tell(p, "Saved");
    pass(1);
    expect(said().at(-1)).toBe("Saved");
    const all = heardAll().length;
    pass(5000);
    expect(heardAll()).toHaveLength(all);
  });

  it("what has gone by then is not said", () => {
    const p = page("Prayers");
    p.open(null, heading);
    const unsay = tell(p, "You're offline.");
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
    tell(other, "It is not on this phone yet.");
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

  it("nor does it from a place the page asked for meanwhile", () => {
    const p = page("Loading");
    p.open(null, heading);
    focusScreenReaderOn(node("field"), 450);
    pass(500);
    p.title("Prayers");
    p.named(heading);
    pass(1000);
    expect(heardAll()).toEqual(["focus:field"]);
    // Nothing of the page was drawn by then: nothing holds its name back.
    const late = page("Loading");
    late.open(null, createRef<View>() as RefObject<ViewRef | null>);
    pass(500);
    quiet();
    late.title("Saint Dominic");
    late.named(heading);
    pass(250);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  it("left before it was named: silent until it is in front again, then the name and the words", () => {
    const p = page("Prayers");
    p.open(null, heading);
    tell(p, "You're offline.");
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

  it("what comes to stand on a page that was left waits until it is in front again", () => {
    const list = page("Sources");
    list.open(null, heading);
    pass(1000);
    const next = page("Explore");
    next.open(null, node("explore"));
    list.leave();
    tell(list, "You're offline.");
    pass(5000);
    expect(said()).toEqual([]);
    next.leave();
    quiet();
    list.open(node("pressed"), heading);
    pass(5000);
    expect(heardAll()).toEqual(["focus:pressed", "said:You're offline."]);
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
    say("Your name could not be saved");
    tell(next, "You're offline");
    pass(1000);
    expect(heardAll()).toEqual([
      "focus:explore",
      ...together("Your name could not be saved", "You're offline"),
    ]);
  });

  it("the words after a page has closed wait for the name of the page that comes", () => {
    const p = page("Journals");
    announceAfterClosing("Journal saved.");
    pass(100);
    p.open(null, heading);
    pass(749);
    expect(heardAll()).toEqual(["focus:heading"]);
    pass(1);
    expect(heardAll()).toEqual(["focus:heading", "said:Journal saved."]);
    // Where no page is being named they come when they are due.
    const unsay = announceAfterClosing("Deleted.");
    pass(749);
    unsay();
    announceAfterClosing("Gone.", 400);
    pass(400);
    expect(heardAll()).toHaveLength(2);
    pass(1);
    expect(heardAll()).toHaveLength(3);
    expect(said().at(-1)).toBe("Gone.");
  });

  it("the field whose sheet closed first, then what there is to say about the choice", () => {
    const field = node("date");
    focusAfterSheet(field);
    say("You're offline.");
    // VoiceOver once the sheet has gone (650 ms); TalkBack once its window has gone too (950 ms):
    // its own return found nothing 2 times in 4 on the tablet (1.5 round 5, tablet F3).
    const at = os === "ios" ? 650 : 950;
    pass(at - 1);
    expect(heardAll()).toEqual([]);
    pass(1);
    expect(heardAll()).toEqual(["focus:date"]);
    // What there is to say comes after the field is named, and does not cut it off.
    pass(299);
    expect(said()).toEqual([]);
    pass(1);
    expect(said()).toEqual(["You're offline."]);
  });

  it("of several moves one is made, to the last place asked for that is drawn; each is told", () => {
    const ends: string[] = [];
    const go = (name: string, to: RefObject<ViewRef | null>, ms: number) =>
      moveCursor(
        () => to.current,
        ms,
        (end) => ends.push(`${name} ${end}`),
      );
    go("heading", heading, 450);
    go("toggle", node("toggle"), 250);
    go("gone", createRef<View>() as RefObject<ViewRef | null>, 60);
    go("given up", node("other"), 900)();
    pass(449);
    expect([heardAll(), ends]).toEqual([[], []]);
    pass(1);
    expect(heardAll()).toEqual(["focus:toggle"]);
    expect(ends).toEqual(["gone nowhere", "toggle made", "heading elsewhere"]);
  });

  // 1.5 round 4, round 2 (Pixel, verify r4-polish r1): the Parish tab named the stand-in heading
  // that stands while its parish's details come, and the site's own took its place a moment
  // later: the reader's place went with it, and the name was lost or said twice.
  describe("a page whose heading is still to come (open's `coming`)", () => {
    /** The heading's one place: the stand-in, then the page's own (another view) in its place. */
    const slot = () => node("stand-in");
    const comes = (ref: RefObject<ViewRef | null>) => {
      ref.current = { props: { testID: "heading" } } as never;
    };

    it("is named on its heading once it comes, never on the stand-in: one move", () => {
      const p = page("Holy Name Cathedral");
      const at = slot();
      p.open(null, at, 150, true);
      pass(300);
      expect(heardAll()).toEqual([]);
      comes(at);
      p.came(at);
      // As soon as it is drawn (CAME_DRAWN_MS), the time it was due being past.
      pass(99);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:heading"]);
      pass(5000);
      expect(heardAll()).toEqual(["focus:heading"]);
    });

    it("come before it was due, when it was due", () => {
      const p = page("Holy Name Cathedral");
      const at = slot();
      p.open(null, at, 450, true);
      pass(100);
      comes(at);
      p.came(at);
      pass(349);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:heading"]);
      pass(5000);
      expect(heardAll()).toHaveLength(1);
    });

    it("what was to be said meanwhile waits for the name, and comes after it, whole", () => {
      const p = page("Holy Name Cathedral");
      const at = slot();
      p.open(null, at, 150, true);
      announceAfterClosing("Holy Name Cathedral is now your parish.", 450);
      pass(600);
      expect(heardAll()).toEqual([]);
      comes(at);
      p.came(at);
      pass(100);
      expect(heardAll()).toEqual(["focus:heading"]);
      pass(300);
      expect(heardAll()).toEqual(["focus:heading", "said:Holy Name Cathedral is now your parish."]);
    });

    it("waits HEADING_WAIT_MAX_MS at most: then the stand-in, and the heading again when it comes", () => {
      expect(HEADING_WAIT_MAX_MS).toBe(1500);
      const p = page("Holy Name Cathedral");
      const at = slot();
      p.open(null, at, 150, true);
      pass(1499);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:stand-in"]);
      pass(2000);
      comes(at);
      p.came(at);
      pass(100);
      expect(heardAll()).toEqual(["focus:stand-in", "focus:heading"]);
      pass(5000);
      expect(heardAll()).toHaveLength(2);
    });

    // Round 3 (verify r4-polish r2): how the wait's end decides whether the heading is named when it
    // comes.
    it("nothing drawn when the wait ran out: the heading is named as soon as it comes", () => {
      const p = page("Holy Name Cathedral");
      const at = createRef<View>() as RefObject<ViewRef | null>;
      p.open(null, at, 150, true);
      pass(HEADING_WAIT_MAX_MS);
      expect(heardAll()).toEqual([]);
      comes(at);
      p.came(at);
      pass(99);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:heading"]);
      pass(5000);
      expect(heardAll()).toHaveLength(1);
    });

    it("a place asked for meanwhile took the cursor when the wait ran out: the heading that comes is not named over it", () => {
      const p = page("Holy Name Cathedral");
      const at = slot();
      p.open(null, at, 150, true);
      focusScreenReaderOn(node("field"), 450);
      pass(HEADING_WAIT_MAX_MS);
      expect(heardAll()).toEqual(["focus:field"]);
      comes(at);
      p.came(at);
      pass(5000);
      expect(heardAll()).toEqual(["focus:field"]);
    });

    it("a place the page itself asks for meanwhile is kept: the heading that comes is not named over it", () => {
      const p = page("Holy Name Cathedral");
      const at = slot();
      p.open(null, at, 150, true);
      p.focus(node("field"), 200);
      pass(300);
      expect(heardAll()).toEqual(["focus:field"]);
      comes(at);
      p.came(at);
      pass(5000);
      expect(heardAll()).toEqual(["focus:field"]);
    });

    it("nothing waits with somewhere to go back to, nor for a page left meanwhile", () => {
      const back = page("Holy Name Cathedral");
      const at = slot();
      back.open(node("pressed"), at, 450, true);
      pass(450);
      expect(heardAll()).toEqual(["focus:pressed"]);
      comes(at);
      back.came(at);
      pass(5000);
      expect(heardAll()).toEqual(["focus:pressed"]);
      back.leave();
      quiet();
      const left = page("Holy Name Cathedral");
      const there = slot();
      left.open(null, there, 150, true);
      pass(100);
      left.leave();
      comes(there);
      left.came(there);
      pass(5000);
      expect(heardAll()).toEqual([]);
    });

    it("a heading drawn at once is named as any page's is", () => {
      const p = page("Holy Name Cathedral");
      p.open(null, heading, 150);
      pass(150);
      expect(heardAll()).toEqual(["focus:heading"]);
      p.came(heading);
      pass(5000);
      expect(heardAll()).toEqual(["focus:heading"]);
    });
  });

  // 1.5 round 6 (verify r5-parish): the Parish tab's site, until its first page is there, may give
  // way at once to the card, which is named; named before then, its name was cut off by the card's.
  describe("a page that may still give way to another (open's `settling`)", () => {
    const slot = () => node("stand-in");
    const comes = (ref: RefObject<ViewRef | null>) => {
      ref.current = { props: { testID: "heading" } } as never;
    };

    it("is named once it has settled, when it was due", () => {
      const p = page("Blessed Trinity Catholic Church");
      p.open(null, heading, 450, false, false, true);
      pass(300);
      p.settled();
      pass(149);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:heading"]);
      pass(5000);
      expect(heardAll()).toHaveLength(1);
    });

    it("settled after it was due: as soon as it is drawn (CAME_DRAWN_MS)", () => {
      const p = page("Blessed Trinity Catholic Church");
      p.open(null, heading, 150, false, false, true);
      pass(800);
      expect(heardAll()).toEqual([]);
      p.settled();
      pass(99);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:heading"]);
    });

    it("gone before it settled: never named, and the next page's name is the only one", () => {
      const p = page("Blessed Trinity Catholic Church");
      p.open(null, heading, 450, false, false, true);
      pass(800);
      p.leave();
      const card = page("Blessed Trinity Catholic Church");
      card.open(null, node("my-parish-title"), 150);
      pass(5000);
      expect(heardAll()).toEqual(["focus:my-parish-title"]);
    });

    it("waits HEADING_WAIT_MAX_MS at most, then is named once (settling later names nothing)", () => {
      const p = page("Blessed Trinity Catholic Church");
      p.open(null, heading, 450, false, false, true);
      pass(1499);
      expect(heardAll()).toEqual([]);
      pass(1);
      expect(heardAll()).toEqual(["focus:heading"]);
      p.settled();
      pass(5000);
      expect(heardAll()).toEqual(["focus:heading"]);
    });

    it("its heading coming as well: named only once both are there", () => {
      const p = page("Blessed Trinity Catholic Church");
      const at = slot();
      p.open(null, at, 150, true, false, true);
      pass(300);
      comes(at);
      p.came(at);
      pass(600);
      expect(heardAll()).toEqual([]);
      p.settled();
      pass(100);
      expect(heardAll()).toEqual(["focus:heading"]);
      pass(5000);
      expect(heardAll()).toHaveLength(1);
    });

    it("the stand-in named when the wait ran out: the heading that comes waits to settle too, and is never named if the page goes first", () => {
      const p = page("Blessed Trinity Catholic Church");
      const at = slot();
      p.open(null, at, 150, true, false, true);
      pass(1500);
      expect(heardAll()).toEqual(["focus:stand-in"]);
      comes(at);
      p.came(at);
      pass(600);
      expect(heardAll()).toEqual(["focus:stand-in"]);
      p.settled();
      pass(100);
      expect(heardAll()).toEqual(["focus:stand-in", "focus:heading"]);
      quiet();
      const q = page("Blessed Trinity Catholic Church");
      const there = slot();
      q.open(null, there, 150, true, false, true);
      pass(1500);
      comes(there);
      q.came(there);
      pass(400);
      q.leave();
      pass(5000);
      expect(heardAll()).toEqual(["focus:stand-in"]);
    });

    it("nothing waits with somewhere to go back to", () => {
      const p = page("Blessed Trinity Catholic Church");
      p.open(node("pressed"), heading, 450, false, false, true);
      pass(450);
      expect(heardAll()).toEqual(["focus:pressed"]);
    });
  });
});

describe("every page and part of the app uses the one voice", () => {
  const files = sources(/\.tsx?$/, ["src", "app", "modules"]);

  it("no other file moves the screen reader, or asks the system to speak", () => {
    const asks = /\b(sendAccessibilityEvent|setAccessibilityFocus|announceForAccessibility\w*)\b/;
    expect(files.filter((file) => asks.test(read(file)))).toEqual(["src/a11y/voice.ts"]);
  });

  it("what is said is no live region besides: Android would say it a second time", () => {
    const regions = /accessibilityLiveRegion|aria-live/;
    // A field's error that comes while its text is typed is said by its line alone.
    expect(files.filter((file) => regions.test(read(file)))).toEqual([
      "src/components/TextField.tsx",
    ]);
  });
});

describe.each(SYSTEMS)("a page that opens with a reason (%s)", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);
  const go = async (url: string) => {
    quiet();
    await act(async () => router.navigate(url as never));
    await passing(2500);
  };
  /**
   * Round 4: no answer while the phone tells of its network (expo-network above): Via Fidei is
   * not answering, never "You're offline", nor that the page needs the internet.
   */
  const NOT_HERE = en("noAnswer.nothingSaved");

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
    ["/profile/account/terms", NOT_HERE],
    ["/profile/account/privacy", NOT_HERE],
  ])("%s: its name, then why it is empty, each whole and once", (url, reason) =>
    onPhone(async () => {
      await openAt("/favorites");
      await go(url);
      expect(heardAll()).toEqual(["focus:screen-title", `said:${reason}`]);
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

// 1.5.1 (lane parish): a page that comes by itself (My Parish's card, in the place of a site that
// failed while nobody touched the tab) is never named over a prayer: drawn only, and named once as
// the prayer pauses or ends, if it is still in front. Pages the member opens are named as before.
describe("a page that comes by itself over a prayer (naming.ts `byItself`)", () => {
  let pages: Naming[] = [];
  beforeEach(() => {
    jest.useFakeTimers();
    pages = [];
  });
  afterEach(() => {
    for (const p of pages) p.leave();
    setPrayerSounding(false);
    jest.useRealTimers();
  });
  const heading = createRef<View>() as RefObject<ViewRef | null>;
  heading.current = { props: { testID: "heading" } } as never;
  const page = (name: string): Naming => {
    const naming = createNaming();
    naming.title(name);
    pages.push(naming);
    return naming;
  };
  const cameByItself = (p: Naming) => p.open(null, heading, undefined, false, false, false, true);
  const pass = (ms: number) => jest.advanceTimersByTime(ms);
  /** Round 2: the name waits for what is being said (heard.ts), a promise. */
  const later = (ms: number) => jest.advanceTimersByTimeAsync(ms);

  it("drawn only while the prayer is said aloud (its name coming meanwhile too); named once as it ends", async () => {
    setPrayerSounding(true);
    const p = page("Blessed Trinity");
    cameByItself(p);
    pass(10_000);
    p.named(heading);
    pass(2000);
    expect(heardAll()).toEqual([]);
    setPrayerSounding(false);
    // Round 2 (F3): after Pray along's own word (none here), as any page is named.
    await later(PRAYER_WORD_MS + 449);
    expect(heardAll()).toEqual([]);
    await later(1);
    expect(heardAll()).toEqual(["focus:heading"]);
    // Once: another prayer said and ended names nothing more.
    setPrayerSounding(true);
    setPrayerSounding(false);
    await later(5000);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  // Round 2 (device F3, iOS nit 3): "Finished." (or "Paused.") first, then the name, then the words.
  it("as the prayer ends: Pray along's own word first, then the name, then what the page says", async () => {
    setPrayerSounding(true);
    const p = page("Blessed Trinity");
    cameByItself(p);
    pass(10_000);
    setPrayerSounding(false);
    // As the app's root says the player's word, and the page's held words are let go
    // (useAnnounced's holdForPrayer), in the same moment.
    p.whileShown(() => say("This parish's website isn't answering right now."));
    say("Finished.");
    await later(10_000);
    expect(heardAll()).toEqual([
      "said:Finished.",
      "focus:heading",
      "said:This parish's website isn't answering right now.",
    ]);
  });

  it("left before the prayer ends: never named for it; come back to, named as any page", () => {
    setPrayerSounding(true);
    const p = page("Blessed Trinity");
    cameByItself(p);
    pass(1000);
    p.leave();
    setPrayerSounding(false);
    pass(5000);
    expect(heardAll()).toEqual([]);
    p.open(null, heading);
    pass(450);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  it("named meanwhile (the page put the reader on its heading): not named again as the prayer ends", () => {
    setPrayerSounding(true);
    const p = page("Blessed Trinity");
    cameByItself(p);
    p.focus(heading, 0);
    pass(10);
    expect(heardAll()).toEqual(["focus:heading"]);
    setPrayerSounding(false);
    pass(5000);
    expect(heardAll()).toEqual(["focus:heading"]);
  });

  it("with no prayer said aloud it is named as any page; over a prayer, a page the member opens is too", () => {
    cameByItself(page("Blessed Trinity"));
    pass(450);
    expect(heardAll()).toEqual(["focus:heading"]);
    setPrayerSounding(true);
    page("Prayers").open(null, heading);
    pass(450);
    expect(heardAll()).toEqual(["focus:heading", "focus:heading"]);
  });
});
