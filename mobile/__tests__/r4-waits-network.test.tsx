/**
 * Round 4, lane offline, round 2: what waits on this device says where it goes as the phone's
 * network is. While the phone is online and only Via Fidei gives no answer, never "when you are
 * online again" (it is sent again by itself, and goes once Via Fidei answers); offline, the 1.4
 * words. A change of the network alone changes the words where they stand and says nothing: a
 * notice that said itself is not said again (Notice's sayKey).
 */
import { render } from "@testing-library/react-native";
import { act, screen } from "expo-router/testing-library";

import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import { forgetJournals, journalsHere, useJournals } from "@/store/journals";
import { useSettings } from "@/store/settings";
import { resetSync, startAccountSync } from "@/sync/account";
import { WaitsNotice } from "@/waiting/WaitsNotice";
import { networkReason } from "@/waiting/words";

import { AGREEMENT, listen, openAt, press, quiet, said, settle, type } from "./support/app";
import { GoalsServer, OFFLINE } from "./support/goals-server";
import { internet } from "./support/network";
import {
  NOT_KEPT,
  NOT_KEPT_NO_ANSWER,
  onFullPhone,
  ONLY_HERE,
  ONLY_HERE_NO_ANSWER,
  SAVED,
  SAVED_NO_ANSWER,
} from "./support/waits";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
const mockSend = jest.fn();
const mockAgreement = () => AGREEMENT;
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
      agreement: async () => mockAgreement(),
      agreementCheck: async () => ({ doc: mockAgreement(), state: "live" }),
      acceptAgreement: async () => undefined,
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

jest.setTimeout(60_000);

const journals = () => useJournals.getState();
/** The words of the waits on this device, offline or online: none of them is said here. */
const waitsWords = (heard: string[]) =>
  heard.filter((s) => [SAVED, SAVED_NO_ANSWER, ONLY_HERE, ONLY_HERE_NO_ANSWER].includes(s));

let server: GoalsServer;
let stopSync: () => void;
beforeEach(async () => {
  server = new GoalsServer();
  mockSend.mockReset().mockImplementation(server.send);
  resetAgreementPrompt();
  listen();
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetGoals();
    forgetJournals();
    resetSync();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  await internet(true);
  stopSync();
  await act(async () => {
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
  });
  jest.restoreAllMocks();
});

/** Writes a new journal in Saved › Journals and saves it. */
async function write(title: string, body = "") {
  await press("journal-new");
  await settle();
  await type("journal-title", title);
  if (body) await type("journal-body", body);
  quiet();
  await press("journal-save");
  await settle();
}

describe("a journal saved while Via Fidei gives no answer (round 4, round 2)", () => {
  it("online: said to go once Via Fidei answers again; offline, its page's words change where they stand, said by nobody", async () => {
    await openAt("/saved/journals");
    server.down = OFFLINE;
    await write("Gratitude", "Thank you, Lord.");
    expect(said()[0]).toBe(SAVED_NO_ANSWER);
    expect(said()).not.toContain(SAVED);
    const entry = journalsHere(journals()).find((e) => e.title === "Gratitude")!;
    await press(`journal-${entry.id}`);
    await settle();
    const notice = () => screen.getByTestId("journal-waits");
    expect(notice()).toHaveTextContent(ONLY_HERE_NO_ANSWER);
    // The phone goes offline: the words of now, drawn; the waits words are not said.
    quiet();
    await internet(false);
    await settle(3000);
    expect(notice()).toHaveTextContent(ONLY_HERE);
    expect(waitsWords(said())).toEqual([]);
    // Online again, Via Fidei still silent: back to its own words, still unsaid.
    quiet();
    await internet(true);
    await settle(3000);
    expect(notice()).toHaveTextContent(ONLY_HERE_NO_ANSWER);
    expect(waitsWords(said())).toEqual([]);
    // Via Fidei answers: it goes by itself at its next round, as before.
    server.down = null;
    await settle(301_000);
    expect(server.entries).toMatchObject([{ title: "Gratitude", body: "Thank you, Lord." }]);
  });

  it("offline: the 1.4 words, said once", async () => {
    await openAt("/saved/journals");
    server.down = OFFLINE;
    await internet(false);
    await settle(3000);
    await write("Gratitude");
    expect(said()).toContain(SAVED);
    expect(said()).not.toContain(SAVED_NO_ANSWER);
  });

  it("the phone cannot keep it either: 'until Via Fidei answers again', said once; offline, drawn in the connection's words and not said again", async () => {
    await openAt("/saved/journals");
    await onFullPhone(async () => {
      server.down = OFFLINE;
      await write("Gratitude", "Thank you.");
      await settle(3000);
      const notice = () => screen.getByTestId("draft-not-kept");
      expect(notice()).toHaveTextContent(NOT_KEPT_NO_ANSWER);
      expect(said()).toEqual([NOT_KEPT_NO_ANSWER]);
      quiet();
      await internet(false);
      await settle(3000);
      expect(notice()).toHaveTextContent(NOT_KEPT);
      expect(said().filter((s) => s === NOT_KEPT || s === NOT_KEPT_NO_ANSWER)).toEqual([]);
      quiet();
      await internet(true);
      await settle(3000);
      expect(notice()).toHaveTextContent(NOT_KEPT_NO_ANSWER);
      expect(said().filter((s) => s === NOT_KEPT || s === NOT_KEPT_NO_ANSWER)).toEqual([]);
    });
  });
});

describe("a page's notice of what waits, whose words follow the network (round 4, round 2)", () => {
  it("only the reasons whose words change with the network alone are keyed to their reason", () => {
    expect(networkReason("notKept")).toBe(true);
    expect(networkReason("offline")).toBe(true);
    for (const why of [
      null,
      "server",
      "rate_limited",
      "agreement",
      "changed",
      "missing",
    ] as const) {
      expect([why, networkReason(why)]).toEqual([why, false]);
    }
  });

  it.each([
    ["by itself", null],
    ["with Try again", "server"],
  ] as const)(
    "%s: said once as it comes; other words for the same reason are drawn, not said",
    async (_how, why) => {
      const again = () => undefined;
      const notice = (text: string) => (
        <WaitsNotice testID="w" why={why} text={text} live sayKey="notKept" again={again} />
      );
      const drawn = await render(notice(NOT_KEPT_NO_ANSWER));
      await settle();
      expect(said()).toEqual([NOT_KEPT_NO_ANSWER]);
      await drawn.rerender(notice(NOT_KEPT));
      await settle();
      expect(drawn.getByText(NOT_KEPT)).toBeTruthy();
      expect(said()).toEqual([NOT_KEPT_NO_ANSWER]);
      await drawn.unmount();
    },
  );
});
