/**
 * 1.4: a button that goes when it is pressed hands the screen reader on, to what takes its place
 * or to the page's name, and then what was done is said. One that stays and changes what it does
 * (Favorite, Pray along) is pressed once by a double press.
 */
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { act, screen } from "expo-router/testing-library";
import { Linking } from "react-native";

import { getPlayer, targetKey, usePlayer, type PlayerState, type PrayAlongTarget } from "@/audio";
import { translate, translatorFor } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import {
  answer,
  comeBack,
  landedOn,
  listen,
  openAt,
  press,
  pressOf,
  question,
  quiet,
  said,
  settle,
  spoken,
} from "./support/app";
import { internet } from "./support/network";
import { hold, item, newSite, site } from "./support/site";

jest.mock("@/api/index", () => jest.requireActual("./support/site").api);
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

const t = translatorFor("en");
const en = (key: Parameters<typeof translate>[1]) => translate("en", key);
const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
const KEY = targetKey(HAIL_MARY);
const PARISH = {
  id: "cmparish1",
  slug: "saint-1",
  title: "Saint 1",
  designationLabel: "Parish",
  place: "Jacksonville",
  country: "United States",
  url: "",
};
const ended = { key: null, state: "idle", title: "", error: null, otherVoice: false } as const;

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  newSite();
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null, parishNotice: null });
    useFavorites.setState({ items: [] });
    useReminders.setState({ items: [] });
    usePlayer.setState(ended);
  });
});
afterEach(async () => {
  await act(async () => {
    usePlayer.setState(ended);
    useSettings.setState({ myParish: null, parishNotice: null });
    useFavorites.setState({ items: [] });
    useReminders.setState({ items: [] });
  });
  jest.restoreAllMocks();
});

describe("a search is widened", () => {
  beforeEach(() => {
    site.answers["/catalog"] = {
      sections: [{ key: "prayers", filters: [{ key: "marian", label: "Marian" }] }],
    };
  });
  it.each([
    ["search-clear-filter", "scope.clearFilterDone"],
    ["search-everywhere", "scope.everywhereDone"],
  ] as const)("%s: the page is named, then what was done is said", async (button, words) => {
    await openAt("/search?section=prayers&filter=marian&q=rosary");
    await settle();
    quiet();
    await press(button);
    await settle();
    await settle();
    expect(screen.queryByTestId(button)).toBeNull();
    expect(landedOn()).toBe("screen-title");
    expect(said()[0]).toBe(en(words));
  });
});

describe("what is no longer there is put away", () => {
  it("My Parish: the notice goes, and the page is named", async () => {
    await act(async () =>
      useSettings.setState({
        parishNotice: {
          id: "cmpgoneparish001",
          name: "Saint Gone",
          nameOriginal: null,
          reason: "closed",
          source: "account",
        },
      }),
    );
    await openAt("/parish");
    quiet();
    await press("parish-withdrawn-dismiss");
    await settle();
    expect(screen.queryByTestId("parish-withdrawn-dismiss")).toBeNull();
    expect(landedOn()).toBe("parish-choose-title");
    expect(said()).toEqual([en("parish.withdrawn.dismissed")]);
  });

  it("a favorite that was withdrawn: the page is named once it is removed", async () => {
    site.failing = "withdrawn";
    await act(async () =>
      useFavorites.setState({
        items: [{ ...item(1), type: "prayer", slug: "hail-mary", title: "Hail Mary" }] as never,
      }),
    );
    await openAt("/prayers/hail-mary");
    quiet();
    await press("item-withdrawn-remove");
    await settle();
    expect(screen.queryByTestId("item-withdrawn-remove")).toBeNull();
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([t("favorites.removed", { title: "Hail Mary" })]);
  });
});

describe("Pray along", () => {
  const prayed = { ...item(1), slug: "hail-mary", title: "Hail Mary", prayAlong: HAIL_MARY };
  const play = (state: PlayerState) =>
    act(async () => usePlayer.setState({ key: KEY, title: "Hail Mary", state }));
  beforeEach(() => {
    site.answers["/items/prayer/hail-mary"] = { ...prayed, body: {} };
    jest
      .spyOn(getPlayer(), "stop")
      .mockImplementation(() => usePlayer.setState({ state: "stopped" }));
  });

  it("Stop beside the megaphone goes with what it stopped: the megaphone has the cursor", async () => {
    await openAt("/prayers/hail-mary");
    await play("playing");
    await settle();
    quiet();
    await press("pray-along-stop");
    await settle();
    expect(screen.queryByTestId("pray-along-stop")).toBeNull();
    expect(landedOn()).toBe("pray-along-main");
    expect(said()).toEqual([en("site:prayAlong.status.stopped")]);
  });

  it("Stop on the Now praying bar takes the bar away: the page in front is named", async () => {
    await openAt("/saved/prayers-devotions");
    await play("playing");
    await settle();
    quiet();
    const bar = screen.getAllByTestId("now-praying").at(-1)!;
    await act(async () => bar.props.onAccessibilityAction({ nativeEvent: { actionName: "stop" } }));
    await settle();
    expect(screen.queryAllByTestId("now-praying")).toEqual([]);
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([en("site:prayAlong.status.stopped")]);
  });

  it("signed out, it ends without a word: the landing says what has happened", async () => {
    await openAt("/prayers/hail-mary");
    await play("playing");
    await settle();
    quiet();
    await act(async () => useAccount.setState({ user: null }));
    for (let i = 0; i < 5; i++) await settle();
    expect(usePlayer.getState().state).toBe("stopped");
    expect([landedOn(), said()]).toEqual(["landing-heading", []]);
  });

  it("how it goes on is said once, with its boxes on two pages or on none", async () => {
    site.prayerOfTheDay = prayed;
    await openAt("/prayers/hail-mary");
    const megaphones = screen.getAllByLabelText("Pray along: Hail Mary", {
      includeHiddenElements: true,
    });
    expect(megaphones).toHaveLength(2);
    quiet();
    await play("preparing");
    await spoken();
    await play("playing");
    await spoken();
    expect(said()).toEqual([
      t("site:prayAlong.preparing", { title: "Hail Mary" }),
      en("site:prayAlong.status.playing"),
    ]);
    await settle();
    await act(async () => router.back());
    await act(async () => router.navigate("/saved/prayers-devotions"));
    await settle();
    quiet();
    await act(async () => usePlayer.setState({ state: "error", error: "failed" }));
    await spoken();
    expect(said()).toEqual([en("site:prayAlong.status.error")]);
    quiet();
    // The same state, told again by the engine or in another language of the app, is no news.
    await act(async () => usePlayer.setState({ state: "error", error: "failed", index: 3 }));
    await act(async () => useSettings.setState({ locale: "es" }));
    await spoken();
    expect(said()).toEqual([]);
  });
});

describe("pressed twice at once", () => {
  const twice = (testID: string) =>
    act(async () => {
      const run = pressOf(screen.getByTestId(testID));
      run();
      run();
    });

  it("Favorite: it is a favorite, and nothing asks to take it back", async () => {
    await openAt("/prayers/hail-mary");
    quiet();
    await twice("favorite");
    await settle();
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    expect(said()).toEqual([t("item.favorited", { title: "Hail Mary" })]);
  });

  it("Pray this daily: one reminder, on the page where it was asked for", async () => {
    const app = await openAt("/prayers/hail-mary");
    quiet();
    await twice("pray-daily");
    await settle();
    expect(useReminders.getState().items).toHaveLength(1);
    expect(app.getPathname()).toBe("/prayers/hail-mary");
    expect(said()).toEqual([expect.stringMatching(/^Added to/)]);
  });
});

describe("the phone does not let the app remind", () => {
  const { getPermissionsAsync, requestPermissionsAsync } = jest.mocked(Notifications);
  const allow = (granted: boolean) => {
    getPermissionsAsync.mockResolvedValue({ granted } as never);
    requestPermissionsAsync.mockResolvedValue({ granted } as never);
  };
  let settings: jest.SpyInstance;
  beforeEach(() => {
    allow(false);
    settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    settings.mockClear();
  });
  afterEach(() => allow(true));

  it("Pray this daily says so, offers Settings, and adds nothing", async () => {
    await openAt("/prayers/hail-mary");
    await press("pray-daily");
    expect(question()).toEqual({
      title: en("reminders.denied"),
      body: "",
      buttons: [["Cancel", "cancel"], ["Open Settings"]],
    });
    expect(useReminders.getState().items).toEqual([]);
    await answer("Open Settings");
    expect(settings).toHaveBeenCalledTimes(1);
  });

  it("allowed in Settings meanwhile: the notice goes with its button, the page is named, and it is said", async () => {
    await act(async () =>
      useReminders.setState({
        items: [
          {
            id: "rem-1",
            kind: "prayer",
            enabled: true,
            hour: 8,
            minute: 0,
            repeat: { kind: "daily" },
            prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
          },
        ],
      }),
    );
    await openAt("/saved/prayers-devotions");
    expect(screen.getByTestId("praying-denied")).toHaveTextContent(
      new RegExp(`^${en("reminders.denied")}`),
    );
    // Nothing has changed for the member yet: it stands there, unspoken.
    expect(said()).toEqual([]);
    await press("praying-allow");
    expect(settings).toHaveBeenCalledTimes(1);
    quiet();
    await comeBack();
    await settle();
    // Not allowed after all.
    expect(screen.getByTestId("praying-denied")).toBeTruthy();
    expect([landedOn(), said()]).toEqual([undefined, []]);
    allow(true);
    await comeBack();
    await settle();
    expect(screen.queryByTestId("praying-denied")).toBeNull();
    expect(landedOn()).toBe("screen-title");
    expect(said()).toEqual([en("reminders.allowedNow")]);
  });
});

describe("My Parish without the internet", () => {
  it("Try again is answered each time; back online, the parish is named where it has no website", async () => {
    await act(async () => useSettings.setState({ myParish: PARISH as never }));
    site.answers["/items/parish/saint-1"] = { ...PARISH, type: "parish", body: { website: null } };
    site.failing = "offline";
    await internet(false);
    await openAt("/parish");
    expect(screen.getByTestId("parish-offline")).toHaveTextContent(
      new RegExp(`^${en("account.offline")}`),
    );
    expect(said()).toEqual([en("account.offline")]);
    quiet();
    await press("parish-retry");
    await settle();
    expect([landedOn(), said()]).toEqual([undefined, [en("account.offline")]]);
    quiet();
    site.failing = null;
    const answered = hold();
    await press("parish-retry");
    // The notice goes before the parish is here.
    await internet(true);
    await answered();
    expect(screen.queryByTestId("parish-offline")).toBeNull();
    expect(landedOn()).toBe("my-parish-title");
  });
});
