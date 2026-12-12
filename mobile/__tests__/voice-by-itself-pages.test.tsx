/**
 * The pages that are drawn from an answer of the website ask again by themselves too, as those of
 * the account do (voice-by-itself.test.tsx), and what has come is heard. A page that was empty
 * until then is named; where only a part of it was missing, the reader stays where they are and
 * is told that the page is up to date; a search says what it found.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";

import { useHours } from "@/hours/availability";
import { pluralMessage, translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";

import {
  APP,
  comeBack,
  heardAll,
  listen,
  onDevice,
  openAt,
  passing,
  press,
  quiet,
  settle,
} from "./support/app";
import { internet } from "./support/network";
import { asked, hold, newSite, site } from "./support/site";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/api/index", () => jest.requireActual("./support/site").api);

jest.setTimeout(60_000);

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
const searchParishes = async () => {
  await openAt("/parish");
  await fireEvent.changeText(screen.getByTestId("parish-search"), "saint");
  // The typing rests, then the search is made.
  await settle();
  await settle();
};
const NAMED = ["focus:screen-title"];
const UP_TO_DATE = ["said:This page is up to date now."];
const found = (query: string) => [
  `said:${pluralMessage("en", "site:listSearch.results", 2, { query })}`,
];

/** Each page, what it asks for, and what is heard as it comes by itself. */
const PAGES: [string, () => Promise<unknown>, string, string[]][] = [
  ["a prayer", () => openAt("/prayers/hail-mary"), "/items/prayer/hail-mary", NAMED],
  ["a section's list", () => openAt("/explore/prayers"), "/sections/prayers/items", NAMED],
  ["the parishes", () => openAt("/parishes"), "/parishes", NAMED],
  ["the sources", () => openAt("/sources"), "/sources", NAMED],
  [
    "a page's sources",
    () => openAt("/sources/for/cmabc12345"),
    "/items/by-id/cmabc12345/sources",
    NAMED,
  ],
  ["an Hour", () => openAt("/hours/morning"), "/hours/morning", NAMED],
  ["a search", () => openAt("/search?q=rosary"), "/search", found("rosary")],
  ["My Parish's search", searchParishes, "/parishes", found("saint")],
  ["the Calendar", () => openAt("/calendar"), "/today", UP_TO_DATE],
  ["Explore", openExplore, "/today", UP_TO_DATE],
];
/** The website can be had again, and the phone says so: in the one way, or in the other. */
const WAYS = [
  ["the internet is back", () => internet(true)],
  ["the app comes to the front", () => comeBack()],
] as const;

describe.each(["ios", "android"] as const)("%s", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);

  describe.each(PAGES)("%s", (_name, open, path, heard) => {
    it.each(WAYS)("%s: it comes, asked for once, and is heard", (_way, back) =>
      onPhone(async () => {
        site.failing = "offline";
        await open();
        expect(screen.getByTestId("load-problem")).toBeTruthy();
        quiet();
        const before = asked(path);
        site.failing = null;
        await back();
        await passing(1300, 50);
        expect(screen.queryByTestId("load-problem")).toBeNull();
        expect(heardAll()).toEqual(heard);
        expect(asked(path)).toBe(before + 1);
      }),
    );

    it("still out of reach: nobody asked, so nothing is said again", () =>
      onPhone(async () => {
        site.failing = "offline";
        await open();
        quiet();
        const before = asked(path);
        await internet(true);
        await passing(1300, 50);
        await comeBack();
        await passing(1300, 50);
        expect(asked(path)).toBe(before + 2);
        expect(screen.getByTestId("load-problem")).toBeTruthy();
        expect(heardAll()).toEqual([]);
      }));
  });

  const openPrayer = () => openAt("/prayers/hail-mary");

  it("Try again pressed while it asks by itself: that answer is the one to the press", () =>
    onPhone(async () => {
      site.failing = "offline";
      await openAt("/calendar");
      quiet();
      const before = asked("/today");
      const answered = hold();
      await internet(true);
      await press("load-retry");
      site.failing = null;
      await answered();
      expect(asked("/today")).toBe(before + 1);
      // Where Try again puts the reader, and not that the page is up to date.
      expect(heardAll()).toEqual(["focus:celebration"]);
    }));

  it("it fails in another way now: that is said, as any new reason is", () =>
    onPhone(async () => {
      site.failing = "offline";
      await openPrayer();
      quiet();
      site.failing = "rate_limited";
      await internet(true);
      await passing(1300, 50);
      expect(heardAll()).toEqual([`said:${translate("en", "site:auth.error.rateLimited")}`]);
    }));

  it("another page is in front by the time it comes: nothing is said or moved there", () =>
    onPhone(async () => {
      site.failing = "offline";
      await openPrayer();
      site.failing = null;
      const answered = hold();
      await internet(true);
      await act(async () => router.navigate("/favorites"));
      await settle();
      quiet();
      await answered();
      await passing(1300, 50);
      expect(heardAll()).toEqual([]);
    }));
});
