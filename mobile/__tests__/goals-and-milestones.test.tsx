/**
 * Goals and Milestones together (1.4, design D5), through the whole app: a goal that has just been
 * finished is on the Milestones page without asking for it again, and both lists leave the phone
 * with the account. Each page has its own tests (goals.test.tsx, milestones-page.test.tsx).
 */
import { router } from "expo-router";
import { act, screen } from "expo-router/testing-library";

import { signOut } from "@/account";
import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetGoals, useGoals } from "@/store/goals";
import { forgetJournals } from "@/store/journals";
import { forgetMilestones, useMilestones } from "@/store/milestones";
import { startAccountSync } from "@/sync/account";

import { answer, cutOff, listen, openAt, press, quiet, said, settle, type } from "./support/app";
import { GoalsServer, OFFLINE } from "./support/goals-server";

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
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "live" }),
      me: async () => null,
      logout: async () => undefined,
      settings: async () => null,
      patchSettings: async () => null,
      favorites: async () => [],
      savedReadings: async () => [],
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

// Whole journeys through the app: more than the default on a busy machine.
jest.setTimeout(60_000);

const GOALS = "/profile/goals";
const PERSONAL = "/profile/milestones?kind=personal";

let server: GoalsServer;
/** The list of milestones cannot be had from now on: what is shown is the phone's copy. */
let listIsDown: boolean;
let stopSync: () => void;
beforeEach(async () => {
  server = new GoalsServer();
  listIsDown = false;
  mockSend.mockReset().mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (method !== "GET" || !url.startsWith("/me/milestones"))
      return server.send(method, url, body);
    if (listIsDown) throw OFFLINE;
    const items = server.milestones.map((m) => ({
      ...m,
      tier: "personal",
      description: null,
      createdAt: "2026-12-12T08:00:00.000Z",
    }));
    return { items, page: { number: 1, size: 100, total: items.length, count: 1 } };
  });
  resetAgreementPrompt();
  listen();
  await act(async () => {
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
    forgetMilestones();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  stopSync();
  await act(async () => {
    forgetGoals();
    forgetJournals();
    forgetMilestones();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

const go = async (url: string) => {
  await act(async () => router.navigate(url));
  await settle();
};
const theMilestone = () => screen.getByTestId(`milestone-${server.milestones[0]!.id}`);

it("a goal marked complete is a milestone on the page at once, though the page was read before", async () => {
  server.add({ id: "g1", title: "Fast" });
  await openAt(PERSONAL);
  expect(screen.getByTestId("milestones-none")).toBeTruthy();
  await go(GOALS);
  await press("goal-g1");
  await settle();
  await press("goal-complete");
  await answer("Mark complete");
  await settle();
  listIsDown = true;
  await go(PERSONAL);
  expect(theMilestone()).toHaveTextContent(/Fast/);
  expect(screen.queryByTestId("milestones-none")).toBeNull();
  expect(cutOff()).toEqual([]);
});

it("Already Completed does the same", async () => {
  await openAt(`${GOALS}/new`);
  await type("goal-form-title", "Sing");
  quiet();
  await press("goal-already");
  await answer("Mark complete");
  await settle();
  expect(said()).toEqual(["“Sing” is finished. It is under “Completed” and in your milestones."]);
  listIsDown = true;
  await go(PERSONAL);
  expect(theMilestone()).toHaveTextContent(/Sing/);
});

it("logging out takes both lists from the phone", async () => {
  server.add({ id: "g1", title: "Fast" });
  server.finish("g1");
  await openAt(`${GOALS}?list=completed`);
  await go(PERSONAL);
  expect(useGoals.getState().completed).toHaveLength(1);
  expect(useMilestones.getState().items).toHaveLength(1);
  await act(async () => signOut());
  await settle();
  expect(useGoals.getState()).toMatchObject({ owner: null, completed: [] });
  expect(useMilestones.getState().items).toEqual([]);
});
