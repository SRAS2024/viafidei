/**
 * Round 4, lane offline, round 3 (verifier, nit): Pray along waiting for a line's audio, as the
 * phone's network is. Online, no answer came for it ("No answer came back for this prayer's
 * audio…"); offline, the connection was lost. What the screen reader is told is told as the state
 * changes, in the words of that moment, once (PrayAlongVoice); a change of the network alone says
 * nothing. The words under the boxes follow the network where they stand, hidden from the screen
 * reader (it was told already). Round 2 left both untested: either could have been pinned to one
 * network without a test failing.
 */
import { render, screen as drawn } from "@testing-library/react-native";
import { act, renderRouter } from "expo-router/testing-library";
import { AccessibilityInfo, Platform } from "react-native";

import { targetKey, usePlayer } from "@/audio";
import { PrayAlongNote } from "@/components/PrayAlongPlayer";
import { translate } from "@/i18n";
import { heardNetwork, OFFLINE_AFTER_MS, resetConnection } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { listen, quiet, said, settle } from "./support/app";
import { internet } from "./support/network";
import { routesOn } from "./support/routes";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
/** Via Fidei does not answer, and nothing is saved: Pray along's state is set by the test. */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
      keep: async () => undefined,
      copies: async () => [],
      cacheKey: (p: string) => p,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const NO_ANSWER = translate("en", "prayAlong.waitingNoAnswer");
const LOST = translate("en", "prayAlong.waitingNetwork");
const target = { kind: "prayer" as const, slug: "hail-mary" };
/** Pray along with the Hail Mary, in `state`. */
const praying = (state: string) =>
  act(async () =>
    usePlayer.setState({
      key: targetKey(target),
      title: "Hail Mary",
      state,
      error: null,
      busy: false,
    } as never),
  );
const was = Platform.OS;

beforeEach(() => resetConnection());
afterEach(async () => {
  await act(async () => usePlayer.setState({ key: null, state: "idle" } as never));
});

describe("the words under the boxes", () => {
  beforeEach(() => {
    listen();
    useSettings.setState({ locale: "en" });
  });

  it("follow the network where they stand, at once as it says so, hidden from the screen reader", async () => {
    await praying("waiting");
    await render(<PrayAlongNote target={target} title="Hail Mary" />);
    const status = () => drawn.getByTestId("pray-along-status", { includeHiddenElements: true });
    expect(status()).toHaveTextContent(NO_ANSWER);
    // Drawn for the eye only: the screen reader was told as the state changed.
    expect(drawn.queryByTestId("pray-along-status")).toBeNull();
    // The network says it is gone: the words of now, before it has lasted long enough to be taken.
    await act(async () => heardNetwork(false));
    expect(status()).toHaveTextContent(LOST);
    await act(async () => heardNetwork(true));
    expect(status()).toHaveTextContent(NO_ANSWER);
    expect(said()).toEqual([]);
  });
});

describe.each(["ios", "android"] as const)("what is said, on %s", (os) => {
  beforeEach(async () => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    jest.useFakeTimers();
    listen();
    // Android's own call says the same words.
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) =>
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
      );
    await act(async () => {
      useSettings.setState({ locale: "en", onboarded: true, myParish: null } as never);
      signedInForTests();
    });
  });
  afterEach(async () => {
    await act(async () => usePlayer.setState({ key: null, state: "idle" } as never));
    await internet(true);
    await settle(5000);
    Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    jest.restoreAllMocks();
  });

  it("online, no answer came for the audio; offline, the connection was lost; a change of the network alone says nothing", async () => {
    await internet(true);
    await renderRouter(routesOn(os), { initialUrl: "/favorites" });
    await settle(3000);
    await praying("playing");
    await settle(1500);
    quiet();
    await praying("waiting");
    await settle(1500);
    expect(said()).toEqual([NO_ANSWER]);
    // Still waiting, the phone goes offline: nothing more is said for that.
    quiet();
    await internet(false);
    await settle(OFFLINE_AFTER_MS + 2000);
    expect(said().filter((s) => s === NO_ANSWER || s === LOST)).toEqual([]);
    // It goes on, then waits again, offline now.
    await praying("playing");
    await settle(1500);
    quiet();
    await praying("waiting");
    await settle(1500);
    expect(said()).toEqual([LOST]);
    // Online again, still waiting: nothing is said; waiting anew, the words of now.
    await internet(true);
    await settle(OFFLINE_AFTER_MS + 2000);
    await praying("playing");
    await settle(1500);
    quiet();
    await praying("waiting");
    await settle(1500);
    expect(said()).toEqual([NO_ANSWER]);
  });
});
