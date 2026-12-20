/**
 * 1.5 round 7 repair, lane engine (the verifier's findings on 723bcdf7): a prayer downloaded while
 * its pray-along audio was being made, and the phone offline.
 * - The first Pray along of a run (the airplane case) said "Preparing the audio…" and then the
 *   sentence: the player's own watch of the network started with that press and heard the phone
 *   only after it. Now it also goes by the app's, followed since launch (src/offline/network.ts).
 * - A second press said nothing (the same state as the first): each press is said now.
 * Here the player is made only after the phone has gone offline, as on a phone opened offline.
 */
import { act, render } from "@testing-library/react-native";

import { ApiClient } from "@/api/client";
import { MemoryCache } from "@/api/cache";

import { internet } from "./support/network";

const CLIP = "https://etviafidei.com/api/pray-along/clip/memorare";
const net = { offline: false, questions: 0 };
const memorare = {
  title: "Memorare",
  album: null,
  lang: "en",
  voice: "female",
  rate: 1,
  total: 2,
  ready: 0,
  missing: 0,
  items: [1, 2].map((n) => ({ type: "clip", url: `${CLIP}-${n}`, ready: false, part: n })),
};
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => "en",
  cache: new MemoryCache(),
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    if (net.offline) throw new Error("offline");
    const u = new URL(url);
    if (u.pathname.endsWith("/offline")) {
      return new Response(
        JSON.stringify({
          item: { id: "p1", type: "prayer", slug: "memorare", title: "Memorare", body: {} },
          prayers: [],
          audio: [{ target: { kind: "prayer", slug: "memorare" }, playlist: memorare }],
          clips: memorare.items.map((i) => ({ url: i.url, ready: i.ready })),
          voice: "female",
        }),
        { status: 200 },
      );
    }
    if (u.pathname.endsWith("/pray-along")) {
      net.questions++;
      return new Response(JSON.stringify(memorare), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/a11y", () => ({ ...jest.requireActual("@/a11y"), announce: jest.fn() }));

// eslint-disable-next-line import/first
import { announce } from "@/a11y";
// eslint-disable-next-line import/first
import { getPlayer, type PlayerState } from "@/audio";
// eslint-disable-next-line import/first
import { PrayAlongVoice } from "@/audio/PrayAlongVoice";
// eslint-disable-next-line import/first
import { downloadItem } from "@/offline/downloads";
// eslint-disable-next-line import/first
import { watchConnection } from "@/offline/network";
// eslint-disable-next-line import/first
import { signedInForTests } from "@/onboarding/gate";

const TARGET = { kind: "prayer" as const, slug: "memorare" };
const SENTENCE =
  "You're offline, and this prayer's audio was not ready yet when it was downloaded. It will download by itself once you're back online.";
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const said = () => jest.mocked(announce).mock.calls.map(([words]) => String(words));

it("the first press of a run with the phone offline: the one sentence at once, never Preparing, nothing asked", async () => {
  // The root layout follows the network from launch (app/_layout.tsx).
  watchConnection();
  await act(async () => signedInForTests());
  const d = await downloadItem({ type: "prayer", slug: "memorare", title: "Memorare" });
  expect(d).toMatchObject({ audioLater: true });
  net.offline = true;
  await internet(false);
  await render(<PrayAlongVoice />);
  jest.mocked(announce).mockClear();

  // The player is made by this press, as it is by a run's first.
  const states: PlayerState[] = [];
  const off = getPlayer().subscribe((s) => states.push(s.state));
  await act(async () => void getPlayer().start(TARGET, "Memorare", 1));
  await flush();
  off();
  expect(states).toEqual(["error"]);
  expect(getPlayer().state.error).toBe("audioLater");
  expect(net.questions).toBe(0);
  expect(said()).toEqual([SENTENCE]);
});

it("each press after it says the sentence again, whole, once per press (the first missed or cut off)", async () => {
  await act(async () => getPlayer().stop());
  await render(<PrayAlongVoice />);
  jest.mocked(announce).mockClear();
  const states: PlayerState[] = [];
  const off = getPlayer().subscribe((s) => states.push(s.state));
  for (let n = 0; n < 3; n++) {
    await act(async () => void getPlayer().start(TARGET, "Memorare", 1));
    await flush();
  }
  off();
  expect(states).toEqual(["error", "error", "error"]);
  expect(said()).toEqual([SENTENCE, SENTENCE, SENTENCE]);
  expect(net.questions).toBe(0);
});
