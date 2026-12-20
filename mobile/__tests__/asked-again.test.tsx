/**
 * 1.4: a page drawn from one answer of the website, when that answer cannot be had. Why is said
 * once, after the page's name; Try again keeps its place under the screen reader while it asks, is
 * answered each time, and hands the screen reader on when it has worked. What is missing comes by
 * itself once it can be had.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";

import { useHours } from "@/hours/availability";
import { counted, pluralMessage, translate, translatorFor } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useShowMore } from "@/screens/showMore";
import { useSettings } from "@/store/settings";
import {
  APP,
  comeBack,
  heardAll,
  landedOn,
  listen,
  openAt,
  press,
  quiet,
  said,
  settle,
} from "./support/app";
import { internet } from "./support/network";
import { stands } from "./support/reader";
import { asked, hold, item, newSite, site } from "./support/site";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));

jest.mock("@/api/index", () => jest.requireActual("./support/site").api);

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const t = translatorFor("en");
const again = () => screen.getByTestId("load-retry");
const notice = () => screen.queryByTestId("load-problem");

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  newSite();
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
    useHours.setState({ available: true });
  });
});
afterEach(async () => {
  await act(async () => useHours.setState({ available: false }));
  jest.restoreAllMocks();
});

const openExplore = async () => {
  await renderRouter(APP, { initialUrl: "/" });
  await settle();
};
/** Types a name into the search of My Parish's chooser. */
const searchParishes = async () => {
  await openAt("/parish");
  quiet();
  await fireEvent.changeText(screen.getByTestId("parish-search"), "saint");
  // The typing rests, then the search is made.
  await settle();
  await settle();
};
/** Each page, what it asks for, and where the screen reader is once it has come. */
const PAGES: [string, string | (() => Promise<unknown>), string, string, string?][] = [
  ["a prayer", "/prayers/hail-mary", "/items/prayer/hail-mary", "screen-title"],
  ["a section's list", "/explore/prayers", "/sections/prayers/items", "screen-title"],
  ["the parishes", "/parishes", "/parishes", "screen-title"],
  ["the sources", "/sources", "/sources", "screen-title"],
  [
    "a page's sources",
    "/sources/for/cmabc12345",
    "/items/by-id/cmabc12345/sources",
    "screen-title",
  ],
  ["an Hour", "/hours/morning", "/hours/morning", "screen-title"],
  ["a search", "/search?q=rosary", "/search", "screen-title", en("site:search.unavailable")],
  ["the Calendar", "/calendar", "/today", "celebration", en("error.generic")],
  ["Explore", openExplore, "/today", "home-date", en("error.generic")],
  ["My Parish's search", searchParishes, "/parishes", "parish-search", en("error.generic")],
];

describe.each(PAGES)("%s", (_name, url, path, place, server = en("error.notLoaded")) => {
  const open = () => (typeof url === "string" ? openAt(url) : url());

  it("says why it is not here, once; Try again keeps its place, is answered, and hands on", async () => {
    site.failing = "server_error";
    await open();
    expect(notice()).toHaveTextContent(new RegExp(`^${server}`));
    expect(said()).toEqual([server]);
    quiet();
    const before = asked(path);
    const answered = hold();
    await press("load-retry");
    await settle();
    // The notice stays, its button busy: the screen reader is still on it.
    expect(stands(again())).toMatchObject({ busy: true });
    expect(notice()).toHaveTextContent(new RegExp(`^${server}`));
    expect([landedOn(), said()]).toEqual([undefined, []]);
    await answered();
    expect(asked(path)).toBe(before + 1);
    expect([landedOn(), said()]).toEqual([undefined, [server]]);
    expect(again()).toBeEnabled();
    quiet();
    site.failing = null;
    await press("load-retry");
    await settle();
    expect(notice()).toBeNull();
    expect(landedOn()).toBe(place);
  });

  it("offline: it comes by itself once the internet is back", async () => {
    site.failing = "offline";
    await open();
    // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
    expect(notice()).toHaveTextContent(new RegExp(`^${en("noAnswer.nothingSaved")}`));
    const before = asked(path);
    await internet(false);
    // Now the phone is offline: the same notice says so.
    expect(notice()).toHaveTextContent(new RegExp(`^${en("offline.nothingSaved")}`));
    expect(asked(path)).toBe(before);
    site.failing = null;
    quiet();
    await internet(true);
    await settle();
    expect(asked(path)).toBe(before + 1);
    expect(notice()).toBeNull();
  });
});

describe("what a page knows of its answer", () => {
  const PRAYER = "/items/prayer/hail-mary";
  const open = () => openAt("/prayers/hail-mary");
  const copy = () => screen.queryByTestId("item-offline");

  it("the phone's copy is called that, and why: no answer, or the website's own trouble", async () => {
    Object.assign(site, { failing: "offline", copies: true });
    await open();
    // Round 4: online, no answer came: Via Fidei is not answering (never "You're offline").
    expect(copy()).toHaveTextContent(en("noAnswer.showingSaved"));
    expect(notice()).toBeNull();
    // The internet is back, and the website is not.
    site.failing = "server_error";
    await internet(true);
    await settle();
    expect(copy()).toHaveTextContent(en("error.notUpdated"));
    // Come back to later, it is asked for again.
    site.failing = null;
    const before = asked(PRAYER);
    await settle(5000);
    expect(asked(PRAYER)).toBe(before);
    await comeBack();
    await settle();
    expect(asked(PRAYER)).toBe(before + 1);
    expect(copy()).toBeNull();
  });

  it("too many requests are called that; the reason changes with the answer, and is said then", async () => {
    site.failing = "rate_limited";
    await open();
    expect(said()).toEqual([en("site:auth.error.rateLimited")]);
    quiet();
    site.failing = "offline";
    await press("load-retry");
    await settle();
    expect(notice()).toHaveTextContent(new RegExp(`^${en("noAnswer.nothingSaved")}`));
    expect(said()).toEqual([en("noAnswer.nothingSaved")]);
  });

  it.each([
    ["/prayers/hail-mary", en("notFound.title")],
    ["/i/cmabc12345", en("notFound.title")],
    ["/sources/for/cmabc12345", en("site:sources.title")],
  ])("%s, which the website does not have: no button that could not help", async (url, name) => {
    site.failing = "not_found";
    await openAt(url);
    expect(screen.getByTestId("not-found")).toHaveTextContent(en("notFound.body"));
    expect(screen.queryByTestId("load-retry")).toBeNull();
    expect(said()).toEqual([en("notFound.body")]);
    expect(screen.getByRole("header", { name })).toBeTruthy();
  });

  it("a page left while it asks again says nothing over the next one", async () => {
    site.failing = "offline";
    await open();
    const answered = hold();
    await press("load-retry");
    await act(async () => router.navigate("/favorites"));
    await settle();
    quiet();
    await answered();
    expect([landedOn(), said()]).toEqual([undefined, []]);
  });

  it("a search shown from the phone's copy, then from the website, is counted once", async () => {
    site.copies = true;
    const answered = hold();
    await openAt("/search?q=rosary");
    const counts = [pluralMessage("en", "site:listSearch.results", 2, { query: "rosary" })];
    expect(screen.getByText("Prayer 1")).toBeTruthy();
    expect(said()).toEqual(counts);
    await answered();
    expect(said()).toEqual(counts);
  });

  it("a stable link says nothing while it loads; its prayer's own page is named", async () => {
    const answered = hold();
    const app = await openAt("/i/cmabc12345");
    expect(said()).toEqual([]);
    quiet();
    await answered();
    await settle();
    expect(app.getPathname()).toBe("/prayers/hail-mary");
    expect(landedOn()).toBe("screen-title");
    expect(screen.getByRole("header", { name: "Hail Mary" })).toBeTruthy();
  });

  it("another day chosen while this one is asked for again: the answer moves nobody", async () => {
    site.failing = "server_error";
    await openAt("/calendar");
    const answered = hold();
    await press("load-retry");
    await press("next-week");
    await settle();
    quiet();
    site.failing = null;
    await answered();
    expect(landedOn()).toBeUndefined();
    expect(screen.getByTestId("celebration")).toBeTruthy();
  });
});

type Element = ReturnType<typeof screen.getByTestId>;
/** The list of the prayers' page, as the phone has it. */
const theList = (): Element => {
  const find = (n: Element): Element | null =>
    n.type === "RCTScrollView"
      ? n
      : n.children.reduce<Element | null>(
          (hit, c) => hit ?? (typeof c === "string" ? null : find(c)),
          null,
        );
  return find(screen.getByTestId("screen-section-prayers"))!;
};

describe("pull to refresh", () => {
  const spinner = () =>
    (theList().props.refreshControl as { props: { refreshing: boolean; onRefresh: () => void } })
      .props;
  const pull = () => act(async () => spinner().onRefresh());

  it("spins until the answer is here, and says what stood in the way", async () => {
    await openAt("/explore/prayers");
    const answered = hold();
    await pull();
    await settle();
    expect(spinner().refreshing).toBe(true);
    Object.assign(site, { failing: "offline" });
    quiet();
    await answered();
    expect(spinner().refreshing).toBe(false);
    expect(screen.getByTestId("list-offline")).toHaveTextContent(en("noAnswer.showingSaved"));
    expect(screen.getByText("Prayer 1")).toBeTruthy();
    expect(said()).toEqual([en("noAnswer.showingSaved")]);
    site.failing = null;
    quiet();
    await pull();
    await settle();
    expect(screen.queryByTestId("list-offline")).toBeNull();
    expect(said()).toEqual([]);
  });

  it("after a Show more that failed, the longer list it brings moves nothing", async () => {
    site.pages = 2;
    await openAt("/explore/prayers");
    site.failing = "offline";
    await press("show-more");
    await settle();
    site.failing = null;
    site.answers["/sections/prayers/items"] = {
      items: [item(1), item(2), item(3)],
      page: { number: 1, size: 3, count: 2, total: 6 },
    };
    quiet();
    await pull();
    await settle();
    expect(screen.getByText("Prayer 3")).toBeTruthy();
    expect([landedOn(), said()]).toEqual([undefined, []]);
  });

  it("while Show more is on its way: the list begins anew, and nobody is moved or told of it", async () => {
    site.pages = 3;
    await openAt("/explore/prayers");
    const answered = hold();
    await press("show-more");
    quiet();
    await pull();
    await answered();
    expect(screen.getByTestId("list-count")).toHaveProp("accessibilityLabel", "2 of 6");
    expect(screen.queryByText("Prayer 3")).toBeNull();
    expect([landedOn(), said()]).toEqual([undefined, []]);
    await press("show-more");
    await settle();
    expect(screen.getByText("Prayer 3")).toBeTruthy();
    expect(landedOn()).toBe("card-prayer-prayer-3");
  });

  it("never spins for longer than ten seconds", async () => {
    await openAt("/explore/prayers");
    hold();
    await pull();
    await settle(9900);
    expect(spinner().refreshing).toBe(true);
    await settle(200);
    expect(spinner().refreshing).toBe(false);
  });
});

describe("Show more", () => {
  const PRAYER = "card-prayer-prayer-";
  /** The numbers of the prayers that are drawn, in their order. */
  const prayers = () =>
    screen
      .getAllByTestId(new RegExp(`^${PRAYER}`))
      .map((row) => Number(String(row.props.testID).slice(PRAYER.length)));
  /** Each list, how it is opened, and what its rows are called (their number comes after it). */
  const PLACES: [string, () => Promise<unknown>, string, string?][] = [
    ["a section's list", () => openAt("/explore/prayers"), PRAYER],
    ["the history", () => openAt("/explore/history"), "event-event-"],
    ["the parishes", () => openAt("/parishes"), "parish-card-saint-", "-link"],
    ["a search", () => openAt("/search?q=rosary"), "result-prayer-prayer-"],
    ["a section's search", () => openAt("/search?q=rosary&section=prayers"), PRAYER],
    [
      "the parishes' search",
      () => openAt("/search?q=saint&section=parishes"),
      "parish-card-saint-",
      "-link",
    ],
    ["My Parish's search", searchParishes, "parish-entry-saint-"],
  ];

  it.each(PLACES)(
    "in %s the screen reader goes on with the first row that came, also when the button goes",
    async (_name, open, row, end = "") => {
      site.pages = 3;
      await open();
      quiet();
      await press("show-more");
      await settle();
      expect([landedOn(), said()]).toEqual([`${row}3${end}`, []]);
      expect(screen.getByTestId("list-count")).toHaveProp("accessibilityLabel", "4 of 6");
      // Not had: it says why, and the screen reader stays on the button.
      quiet();
      site.failing = "offline";
      await press("show-more");
      await settle();
      // Round 4: the phone is online: Via Fidei is not answering.
      expect([landedOn(), said()]).toEqual([undefined, [en("noAnswer.tryAgain")]]);
      quiet();
      site.failing = null;
      await press("show-more");
      await settle();
      expect(screen.queryByTestId("show-more")).toBeNull();
      expect([landedOn(), said()]).toEqual([`${row}5${end}`, []]);
      expect(screen.getByTestId("list-count")).toHaveProp("accessibilityLabel", "6 of 6");
    },
  );

  it("no answer, then the phone goes offline: its words change where they stand, and only the app's line is heard (round 4, round 2)", async () => {
    site.pages = 3;
    await openAt("/explore/prayers");
    site.failing = "offline";
    quiet();
    await press("show-more");
    await settle();
    expect(said()).toEqual([en("noAnswer.tryAgain")]);
    const failed = () => screen.getByTestId("more-failed");
    expect(failed()).toHaveTextContent(en("noAnswer.tryAgain"));
    quiet();
    await internet(false);
    await settle(3000);
    expect(failed()).toHaveTextContent(en("account.offline"));
    expect(heardAll()).toEqual([`said:${en("offline.line")}`]);
    quiet();
    await internet(true);
    await settle(3000);
    expect(failed()).toHaveTextContent(en("noAnswer.tryAgain"));
    expect(said().filter((s) => s.includes("try again"))).toEqual([]);
  });

  it("nothing moves once the member has gone on to another page", async () => {
    site.pages = 2;
    await openAt("/explore/prayers");
    const answered = hold();
    await press("show-more");
    await act(async () => router.push("/support"));
    await settle();
    quiet();
    await answered();
    expect([landedOn(), said()]).toEqual([undefined, []]);
    // Back on the page, the rows are there, and the screen reader is where it was left.
    await act(async () => router.back());
    await settle();
    expect(screen.getByTestId(`${PRAYER}3`)).toBeTruthy();
    expect(landedOn()).not.toBe(`${PRAYER}3`);
  });

  /** A list whose rows are drawn when the phone gets to them, as a long one's are. */
  it.each([
    ["a moment later", 1000, "row-3"],
    ["only when it is scrolled to", 2500, undefined],
  ])("a first new row that is drawn %s", async (_name, later, landed) => {
    let drawUpTo: (rows: number) => void = () => undefined;
    const Rows = () => {
      const [items, setItems] = useState([1, 2]);
      const [drawn, setDrawn] = useState(2);
      drawUpTo = setDrawn;
      const loadMore = () => setItems([1, 2, 3, 4]);
      const { rowRef, showMore } = useShowMore({ items, loadingMore: false, loadMore });
      return (
        <>
          {items.slice(0, drawn).map((n) => (
            <View key={n} ref={rowRef(n)} testID={`row-${n}`} />
          ))}
          <Pressable testID="show-more" onPress={showMore} />
        </>
      );
    };
    await renderRouter({ index: Rows });
    await settle();
    quiet();
    await press("show-more");
    await settle(later);
    expect(screen.queryByTestId("row-3")).toBeNull();
    await act(async () => drawUpTo(4));
    await settle();
    expect(screen.getByTestId("row-3")).toBeTruthy();
    expect(landedOn()).toBe(landed);
  });

  it("none came, though more had been counted: the count is the answer, and has the cursor", async () => {
    site.pages = 2;
    await openAt("/explore/prayers");
    site.answers["/sections/prayers/items"] = {
      items: [],
      page: { number: 2, size: 2, count: 2, total: 2 },
    };
    quiet();
    await press("show-more");
    await settle();
    expect(screen.queryByTestId("show-more")).toBeNull();
    expect([landedOn(), said()]).toEqual(["list-count", []]);
    expect(screen.getByTestId("list-count")).toHaveProp("accessibilityLabel", "2 of 2");
  });

  it("a row added on the website meanwhile moves the others along: none is drawn twice", async () => {
    site.pages = 2;
    await openAt("/explore/prayers");
    site.answers["/sections/prayers/items"] = {
      items: [item(2), item(3), item(4)],
      page: { number: 2, size: 2, count: 2, total: 5 },
    };
    await press("show-more");
    await settle();
    expect(prayers()).toEqual([1, 2, 3, 4]);
    expect(landedOn()).toBe(`${PRAYER}3`);
  });

  it("nor when more is asked for under the phone's copy, before the website's list is here", async () => {
    Object.assign(site, { copies: true, pages: 2 });
    const answered = hold();
    await openAt("/explore/prayers");
    expect(prayers()).toEqual([1, 2]);
    await press("show-more");
    site.answers["/sections/prayers/items"] = {
      items: [item(2), item(3), item(4)],
      page: { number: 2, size: 2, count: 2, total: 5 },
    };
    await answered();
    expect(prayers()).toEqual([2, 3, 4]);
  });
});

describe("the parishes near the phone", () => {
  const Location = jest.requireMock<Record<string, jest.Mock>>("expo-location");
  const ask = Location.requestForegroundPermissionsAsync!;
  const may = Location.getForegroundPermissionsAsync!;
  const find = Location.getCurrentPositionAsync!;
  beforeEach(() => {
    ask.mockResolvedValue({ status: "granted", canAskAgain: true });
    may.mockResolvedValue({ status: "granted", canAskAgain: true });
    find.mockResolvedValue({ coords: { latitude: 30.28597, longitude: -81.54194 } });
  });
  const words = {
    looking: en("site:parishes.locate.locating"),
    denied: en("parish.locationDenied"),
    unplaced: en("site:parishes.locate.unavailable"),
    // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
    offline: en("noAnswer.tryAgain"),
    failed: en("site:parishes.locate.lookupFailed"),
  };
  const PLACES: [string, string, string][] = [
    ["the directory", "/parishes", "use-my-location"],
    ["My Parish", "/parish", "near-me"],
  ];

  describe.each(PLACES)("in %s", (_name, url, button) => {
    const reason = () => screen.queryByTestId("near-problem");

    it("says that it is looking, then how many it found", async () => {
      await openAt(url);
      quiet();
      await press(button);
      await settle();
      expect(said()).toEqual([words.looking, "2 parishes near you."]);
      expect(screen.getByText("Saint 1")).toBeTruthy();
      expect(reason()).toBeNull();
    });

    it.each([
      ["refused", () => ask.mockResolvedValue({ status: "denied", canAskAgain: true }), "denied"],
      ["refused with an error", () => ask.mockRejectedValue(new Error("no")), "unplaced"],
      ["the phone does not know where it is", () => find.mockResolvedValue(null), "unplaced"],
      ["location services are off", () => find.mockRejectedValue(new Error("off")), "unplaced"],
      ["offline", () => Object.assign(site, { failing: "offline" }), "offline"],
      ["the website's trouble", () => Object.assign(site, { failing: "server_error" }), "failed"],
    ] as const)(
      "%s: why is on the page and said once; Try again keeps its place, is answered, and hands on",
      async (_why, fail, name) => {
        await openAt(url);
        quiet();
        fail();
        await press(button);
        await settle();
        expect(said()).toEqual([words.looking, words[name]]);
        expect(reason()).toHaveTextContent(new RegExp(`^${words[name].replace(/[().?]/g, ".")}`));
        quiet();
        await press("locate-again");
        await settle();
        expect([landedOn(), said()]).toEqual([undefined, [words.looking, words[name]]]);
        quiet();
        ask.mockResolvedValue({ status: "granted", canAskAgain: true });
        find.mockResolvedValue({ coords: { latitude: 30.28597, longitude: -81.54194 } });
        site.failing = null;
        await press("locate-again");
        await settle();
        expect(reason()).toBeNull();
        expect(landedOn()).toBe(button);
        expect(said()).toEqual([words.looking, "2 parishes near you."]);
      },
    );

    it("no answer, then the phone goes offline: the words change where they stand, and only the app's line is heard (round 4, round 2)", async () => {
      await openAt(url);
      quiet();
      site.failing = "offline";
      await press(button);
      await settle();
      expect(said()).toEqual([words.looking, words.offline]);
      const startsWith = (text: string) => new RegExp(`^${text.replace(/[().?]/g, ".")}`);
      expect(reason()).toHaveTextContent(startsWith(words.offline));
      quiet();
      await internet(false);
      await settle(3000);
      expect(reason()).toHaveTextContent(startsWith(en("account.offline")));
      // The page's own line says the phone is offline, once; the notice says nothing more.
      const line = screen.getByTestId("offline-line").props.accessibilityLabel as string;
      expect(heardAll()).toEqual([`said:${line}`]);
      quiet();
      await internet(true);
      await settle(3000);
      expect(reason()).toHaveTextContent(startsWith(words.offline));
      expect(said().filter((s) => s === words.offline || s === en("account.offline"))).toEqual([]);
    });

    it("refused for good: Settings, which moves nothing here; allowed there, they are looked for", async () => {
      const refused = { status: "denied", canAskAgain: false };
      ask.mockResolvedValue(refused);
      may.mockResolvedValue(refused);
      const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
      settings.mockClear();
      await openAt(url);
      await press(button);
      await settle();
      quiet();
      expect(screen.getByTestId("locate-again").props.accessibilityLabel).toBe("Open Settings");
      await press("locate-again");
      await settle();
      expect(settings).toHaveBeenCalledTimes(1);
      await comeBack();
      await settle();
      expect([landedOn(), said()]).toEqual([undefined, []]);
      expect(reason()).toBeTruthy();
      const allowed = { status: "granted", canAskAgain: true };
      ask.mockResolvedValue(allowed);
      may.mockResolvedValue(allowed);
      await comeBack();
      await settle();
      expect(reason()).toBeNull();
      expect(landedOn()).toBe(button);
      expect(said()).toEqual([words.looking, "2 parishes near you."]);
    });
  });

  it("looked for twice at once, the last one counts: what came of the first moves nobody", async () => {
    site.failing = "offline";
    await openAt("/parishes");
    await press("use-my-location");
    await settle();
    quiet();
    site.failing = null;
    const answered = hold();
    await press("locate-again");
    await press("use-my-location");
    await answered();
    expect(screen.queryByTestId("near-problem")).toBeNull();
    expect(landedOn()).toBeUndefined();
    expect(said()).toEqual([words.looking, words.looking, "2 parishes near you."]);
  });

  it("Show the directory goes with the list: the screen reader is put on Use my location", async () => {
    site.pages = 2;
    await openAt("/parishes");
    await press("use-my-location");
    await settle();
    quiet();
    await press("show-directory");
    await settle();
    expect(screen.queryByTestId("show-directory")).toBeNull();
    expect(landedOn()).toBe("use-my-location");
    expect(said()).toEqual([counted(t, "parishes.directoryCount", 4)]);
  });
});
