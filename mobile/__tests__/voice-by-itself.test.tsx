/**
 * A page that could not be had asks again by itself, as the internet is back and as the app comes
 * to the front (src/components/LoadProblem.tsx). The notice goes then, and with it what the
 * screen reader may have been on: what came is heard, as after a press on Try again.
 */
import { act, fireEvent, screen } from "expo-router/testing-library";

import { translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import { forgetJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";

import {
  comeBack,
  heardAll,
  landedOn,
  listen,
  onDevice,
  openAt,
  passing,
  press,
  quiet,
  said,
} from "./support/app";
import { GoalsServer, OFFLINE } from "./support/goals-server";
import { internet } from "./support/network";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
const mockSend = jest.fn();
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new Err("offline", 0);
      },
      store: async () => undefined,
      send: (...a: unknown[]) => mockSend(...a),
    }),
    getAccountApi: () => ({ me: async () => null, logout: async () => undefined }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const GOALS = "/profile/goals";
const JOURNALS = "/saved/journals";
const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
/*
 * Round 4: the server is out of reach while the phone tells of its network (`internet`): Via
 * Fidei is not answering, never "You're offline".
 */

let server: GoalsServer;
beforeEach(async () => {
  server = new GoalsServer();
  mockSend.mockReset().mockImplementation(server.send);
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
  });
});
afterEach(async () => {
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null });
  });
  jest.restoreAllMocks();
});

/** The server is there again, and the phone says so: in the one way, or in the other. */
const WAYS = [
  ["the internet is back", () => internet(true)],
  ["the app comes to the front", () => comeBack()],
] as const;

describe.each(["ios", "android"] as const)("%s", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);

  it.each(WAYS)("Goals, with nothing on the phone, and %s: the toggle, then how many", (_w, back) =>
    onPhone(async () => {
      server.add({ id: "g1", title: "Fast" });
      server.down = OFFLINE;
      await openAt(GOALS);
      expect(said()).toEqual([en("noAnswer.nothingSaved")]);
      quiet();
      server.down = null;
      server.log = [];
      await back();
      await passing(1300, 50);
      expect(screen.queryByTestId("load-problem")).toBeNull();
      expect(heardAll()).toEqual(["focus:goals-list-current", "said:1 goal in progress"]);
      // The page and its notice both ask: each list is asked for once.
      expect(server.asked("GET").filter((l) => l.includes("list=completed"))).toHaveLength(1);
      expect(server.asked("GET")).toHaveLength(2);
    }),
  );

  it.each(WAYS)("Journals, with nothing on the phone, and %s: the page's heading", (_w, back) =>
    onPhone(async () => {
      server.write({ id: "j1", title: "Day one" });
      server.down = OFFLINE;
      await openAt(JOURNALS);
      quiet();
      server.down = null;
      await back();
      await passing(1300, 50);
      expect(screen.getByTestId("journal-j1")).toBeTruthy();
      expect(heardAll()).toEqual(["focus:screen-title"]);
    }),
  );

  it.each([
    [GOALS, () => server.add({ id: "g1", title: "Fast" })],
    [`${GOALS}/g1`, () => server.add({ id: "g1", title: "Fast" })],
    [JOURNALS, () => server.write({ id: "j1", title: "Day one" })],
  ])(
    "%s, with the phone's copy shown: told that it is up to date, where the reader is",
    (url, add) =>
      onPhone(async () => {
        add();
        await openAt(url);
        server.down = OFFLINE;
        await comeBack();
        await passing(1300, 50);
        expect(said()).toEqual([en("noAnswer.showingSaved")]);
        quiet();
        server.down = null;
        await internet(true);
        await passing(1300, 50);
        expect(screen.queryByTestId("load-problem")).toBeNull();
        expect(heardAll()).toEqual(["said:This page is up to date now."]);
      }),
  );

  it("still out of reach: nobody asked, so nothing is said again", () =>
    onPhone(async () => {
      server.down = OFFLINE;
      await openAt(GOALS);
      quiet();
      await internet(true);
      await comeBack();
      await passing(1300, 50);
      expect(screen.getByTestId("load-problem")).toBeTruthy();
      expect(heardAll()).toEqual([]);
    }));

  it("Try again pressed while it asks by itself: that answer is the one to the press", () =>
    onPhone(async () => {
      server.down = OFFLINE;
      await openAt(GOALS);
      quiet();
      let go!: () => void;
      server.gate = new Promise<void>((resolve) => (go = resolve));
      server.log = [];
      await internet(true);
      await press("load-retry");
      await passing(200, 50);
      expect(server.asked("GET")).toHaveLength(2);
      await act(async () => go());
      await passing(1300, 50);
      expect(heardAll()).toEqual([`said:${en("noAnswer.nothingSaved")}`]);
    }));

  it("another page is in front by the time it comes: nothing is said or moved there", () =>
    onPhone(async () => {
      server.add({ id: "g1", title: "Fast" });
      server.down = OFFLINE;
      await openAt(GOALS);
      let go!: () => void;
      server.gate = new Promise<void>((resolve) => (go = resolve));
      server.down = null;
      await internet(true);
      await fireEvent.press(screen.getByTestId("goal-new"));
      await passing(1300, 50);
      quiet();
      await act(async () => go());
      await passing(1300, 50);
      expect(heardAll()).toEqual([]);
      expect(landedOn()).toBeUndefined();
    }));
});
