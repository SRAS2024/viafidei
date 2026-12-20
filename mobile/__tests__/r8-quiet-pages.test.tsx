/**
 * Round 8, lane quiet (Android A3, older than round 7): a page that comes back by itself (the
 * network back) said "This page is up to date now.", or put the screen reader on its heading,
 * over Pray along. While a prayer is said aloud it is drawn only; once the prayer pauses or ends
 * it is said, or the reader moved, once, if that page is still in front; else never.
 */
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";

import { usePlayer } from "@/audio";
import { useHours } from "@/hours/availability";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";

import { APP, heardAll, listen, onDevice, openAt, passing, quiet, settle } from "./support/app";
import { internet } from "./support/network";
import { newSite, site } from "./support/site";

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
  await act(async () => usePlayer.setState({ state: "idle" } as never));
  await act(async () => useHours.setState({ available: false }));
  jest.restoreAllMocks();
});

const openExplore = async () => {
  await renderRouter(APP, { initialUrl: "/" });
  await settle();
};
const NAMED = ["focus:screen-title"];
const UP_TO_DATE = ["said:This page is up to date now."];
const PAGES: [string, () => Promise<unknown>, string[]][] = [
  ["Explore (the day, a part of it: DayView)", openExplore, UP_TO_DATE],
  ["the Calendar", () => openAt("/calendar"), UP_TO_DATE],
  ["a prayer (empty until then: named)", () => openAt("/prayers/hail-mary"), NAMED],
];
const player = (state: string) => act(async () => usePlayer.setState({ state } as never));

describe.each(["ios", "android"] as const)("%s", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);

  describe.each(PAGES)("%s", (_name, open, heard) => {
    it("it comes by itself while Pray along prays: nothing until the prayer ends, then once", () =>
      onPhone(async () => {
        site.failing = "offline";
        await open();
        expect(screen.getByTestId("load-problem")).toBeTruthy();
        await player("playing");
        quiet();
        site.failing = null;
        await internet(true);
        await passing(3000, 50);
        expect(screen.queryByTestId("load-problem")).toBeNull();
        expect(heardAll()).toEqual([]);
        await player("finished");
        await passing(1300, 50);
        expect(heardAll()).toEqual(heard);
        await player("idle");
        await passing(1300, 50);
        expect(heardAll()).toEqual(heard);
      }));

    it("the prayer pauses: then, once", () =>
      onPhone(async () => {
        site.failing = "offline";
        await open();
        await player("playing");
        quiet();
        site.failing = null;
        await internet(true);
        await passing(3000, 50);
        expect(heardAll()).toEqual([]);
        await player("paused");
        await passing(1300, 50);
        expect(heardAll()).toEqual(heard);
      }));

    // Round 8 repair (verifier W2; heard on the VF S3 iPhone, Saved > Sacraments): back online
    // while it prays, offline again before the prayer ends. "This page is up to date now." is no
    // longer true then: never said. A page that had nothing to show still has the reader put on
    // its heading.
    it("back online while it prays, offline again before the end: nothing stale is said", () =>
      onPhone(async () => {
        site.failing = "offline";
        await open();
        await player("playing");
        quiet();
        site.failing = null;
        await internet(true);
        await passing(3000, 50);
        expect(screen.queryByTestId("load-problem")).toBeNull();
        site.failing = "offline";
        await internet(false);
        await passing(6000, 50);
        expect(heardAll()).toEqual([]);
        await player("finished");
        await passing(2500, 50);
        if (heard === UP_TO_DATE) expect(heardAll()).not.toContain(UP_TO_DATE[0]);
        else expect(heardAll()).toContain(heard[0]);
        await player("idle");
        await passing(1300, 50);
        expect(heardAll()).not.toContain(UP_TO_DATE[0]);
      }));
  });

  it("another page is in front when the prayer ends: nothing is said or moved", () =>
    onPhone(async () => {
      site.failing = "offline";
      await openExplore();
      await player("playing");
      quiet();
      site.failing = null;
      await internet(true);
      await passing(3000, 50);
      await act(async () => router.navigate("/profile" as never));
      await settle(2000);
      await player("idle");
      await passing(1300, 50);
      // Only Profile's own name, as it was opened.
      expect(heardAll().filter((h) => h.startsWith("said:"))).toEqual([]);
    }));
});
