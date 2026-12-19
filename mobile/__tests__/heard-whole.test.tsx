/**
 * 1.4: what the app says is heard once, and whole. The page that opens is named by a move of the
 * screen reader, which cuts off what is being said: so the words wait for the moves that are on
 * their way (src/a11y/voice.ts), and those of a page for the page (useAnnounced). That no
 * sentence is ever cut off is checked in every test that goes through the app (support/app.ts).
 */
import * as Network from "expo-network";
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { moveCursor, say } from "@/a11y/voice";
import { translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";
import {
  answer,
  APP,
  landedOn,
  listen,
  onDevice,
  openAt,
  press,
  quiet,
  said,
  settle,
} from "./support/app";

/** No internet, and nothing has been saved on this phone. */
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

const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const NOTHING_SAVED = en("offline.nothingSaved");
const PARISH = {
  id: "cmpnewparish0001",
  slug: "saint-new-parish",
  title: "Saint New Parish",
  designationLabel: "Parish",
  place: "Jacksonville",
  country: "United States",
  url: "https://etviafidei.com/parishes/saint-new-parish",
};
const favorite = (type: string, slug: string, title: string) => ({
  id: `id-${slug}`,
  type,
  slug,
  title,
  savedAt: "2026-12-06T10:00:00Z",
});

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  jest
    .spyOn(Network, "getNetworkStateAsync")
    .mockResolvedValue({ isConnected: false, isInternetReachable: false } as never);
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
    useFavorites.setState({ items: [] });
  });
});
afterEach(async () => {
  await act(async () => {
    useSettings.setState({ myParish: null });
    useFavorites.setState({ items: [] });
  });
  jest.restoreAllMocks();
});

describe("a page that has something to say as it opens", () => {
  /** Explore, as the app opens on it. */
  const open = async () => {
    await openAt("/");
    quiet();
  };

  it("Explore offline with nothing saved: its name, then why, once and whole", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    await settle(700);
    expect(landedOn()).toBe("home-title");
    expect(said()).toEqual([]);
    await settle(100);
    expect(said()).toEqual([NOTHING_SAVED]);
    await settle(5000);
    expect(said()).toEqual([NOTHING_SAVED]);
  });

  it("a tab that has not been opened says nothing; opened, it says its own, and only the first time", async () => {
    await act(async () => useSettings.setState({ myParish: PARISH as never }));
    await open();
    await settle(3000);
    expect(said()).toEqual([]);
    // iOS draws every tab from the start.
    expect(screen.getByTestId("parish-offline", { includeHiddenElements: true })).toBeTruthy();
    await act(async () => router.navigate("/parish"));
    await settle();
    expect(said()).toEqual([en("account.offline")]);
    await act(async () => router.navigate("/"));
    await settle();
    await act(async () => router.navigate("/parish"));
    await settle();
    expect(said()).toEqual([en("account.offline")]);
  });

  it("left before it was said, it is not said over the next page, but when its own is back", async () => {
    await open();
    await act(async () => router.navigate("/sources"));
    await settle(200);
    await act(async () => router.navigate("/favorites"));
    await settle(3000);
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([]);
    await act(async () => router.back());
    await settle();
    expect(said()).toEqual([NOTHING_SAVED]);
  });

  it("on Android it is said by the app alone: no live region says it a second time", async () => {
    const announced = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    await onDevice({ os: "android", width: 411 }, async () => {
      await openAt("/sources");
      const drawn = screen.getAllByText(NOTHING_SAVED, { includeHiddenElements: true });
      // Round 4, round 3: the line under each page's bar draws the same words (what the app's line
      // says there); it is read where it stands and never says itself.
      const inLine = (words: (typeof drawn)[number]) => {
        for (let n = words.parent; n; n = n.parent)
          if (n.props.testID === "offline-line") return true;
        return false;
      };
      const notices = drawn.filter((words) => !inLine(words));
      expect(announced.mock.calls).toEqual(notices.map(() => [NOTHING_SAVED]));
      for (const words of drawn) {
        for (let n = words.parent; n; n = n.parent) {
          expect([undefined, "none"]).toContain(n.props.accessibilityLiveRegion);
        }
      }
    });
  });
});

describe("a card that is removed", () => {
  const three = [
    favorite("prayer", "hail-mary", "Hail Mary"),
    favorite("prayer", "glory-be", "Glory Be"),
    favorite("saint", "saint-agnes", "Saint Agnes"),
  ];
  const remove = async (id: string) => {
    quiet();
    await press(`favorite-remove-${id}`);
    await answer(en("site:profile.saved.remove"));
    await settle(1100);
  };

  it("on All saved content: the next one has the cursor, then it is said; the last of a filter hands it to the whole list", async () => {
    await act(async () => useFavorites.setState({ items: three as never }));
    await openAt("/favorites");
    await remove("prayer-hail-mary");
    expect(landedOn()).toBe("favorite-prayer-glory-be-open");
    expect(said()).toEqual(["Hail Mary was removed from your saved content."]);
    await act(async () => useFavorites.setState({ items: three as never }));
    await fireEvent.press(screen.getByRole("button", { name: /^Saints/ }));
    expect(screen.queryByTestId("favorite-prayer-hail-mary-open")).toBeNull();
    await remove("saint-saint-agnes");
    expect(landedOn()).toBe("favorite-prayer-hail-mary-open");
    expect(said()).toEqual(["Saint Agnes was removed from your saved content."]);
    await remove("prayer-hail-mary");
    await remove("prayer-glory-be");
    expect(landedOn()).toBe("favorites-empty-words");
  });
});

describe("the voice", () => {
  const place = (testID: string) => () => ({ props: { testID } }) as never;
  const heard = () => [landedOn(), ...said()];

  it("says at once what comes while the screen reader stands still", async () => {
    announce("Saved.");
    await settle(1);
    expect(said()).toEqual(["Saved."]);
    announce("");
    await settle(1);
    expect(said()).toEqual(["Saved."]);
  });

  it("waits for a move that is asked for with the words, also when it is asked for after them", async () => {
    announce("Two parishes near you.");
    await Promise.resolve();
    moveCursor(place("near-me"), 250);
    await settle(500);
    expect(heard()).toEqual(["near-me"]);
    await settle(100);
    expect(heard()).toEqual(["near-me", "Two parishes near you."]);
  });

  it("makes of several moves one, to the place asked for last, and speaks after its name", async () => {
    moveCursor(place("heading"), 450);
    moveCursor(place("field"), 60);
    announce("One.");
    await settle(400);
    expect(heard()).toEqual([undefined]);
    await settle(60);
    expect(heard()).toEqual(["field"]);
    announce("Two.");
    await settle(280);
    expect(said()).toEqual([]);
    await settle(20);
    expect(said()).toEqual(["One.", "Two."]);
  });

  it("goes to the place asked for before, when the last one is not drawn by then", async () => {
    moveCursor(place("heading"), 100);
    moveCursor(() => null, 200);
    await settle(200);
    expect(landedOn()).toBe("heading");
  });

  it("a move that is given up holds nothing back, nor does one that leads nowhere", async () => {
    const cancel = moveCursor(place("heading"), 450);
    announce("One.");
    await settle(100);
    cancel();
    expect(said()).toEqual([]);
    await settle(10);
    expect(heard()).toEqual([undefined, "One."]);
    moveCursor(() => null, 50);
    announce("Two.");
    await settle(60);
    expect(heard()).toEqual([undefined, "One.", "Two."]);
  });

  it("a move given up for another at once is one move: nothing is said between them", async () => {
    moveCursor(place("heading"), 450)();
    moveCursor(place("heading"), 450);
    announce("One.");
    await settle(440);
    expect(heard()).toEqual([undefined]);
    await settle(400);
    expect(heard()).toEqual(["heading", "One."]);
  });

  it("what came of a press is heard before what the page that comes back says of itself", async () => {
    announceAfterClosing("Saved on this device.", 400);
    moveCursor(place("heading"), 450);
    announce("You're offline.");
    announce("Two wait.");
    await settle(760);
    expect(heard()).toEqual(["heading", "Saved on this device.", "You're offline.", "Two wait."]);
  });

  it("words that are no longer true are not said", async () => {
    moveCursor(place("heading"), 450);
    const told = jest.fn();
    say("Gone.", told)();
    announceAfterClosing("Gone too.", 200)();
    const unsay = announceAfterClosing("And this.", 200);
    await settle(300);
    unsay();
    announce("This.");
    await settle();
    expect(said()).toEqual(["This."]);
    expect(told).not.toHaveBeenCalled();
  });
});
