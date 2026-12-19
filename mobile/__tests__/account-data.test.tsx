/**
 * The account's data on this phone: My parish is sent only when the member changed it, the
 * account's "no longer listed" notice is shown and can be dismissed there too, and deleting
 * the account removes what was the member's from the phone (findings F6, the parish notices).
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import * as Notifications from "expo-notifications";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { AccountApi, ServerSettings } from "@/api/account";
import { ApiError } from "@/api/errors";
import { useFarewell } from "@/onboarding/farewell";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useLists } from "@/store/lists";
import { hourReminders, useReminders } from "@/store/reminders";
import { DEFAULT_SETTINGS, useSettings, type MyParish } from "@/store/settings";
import {
  applyWithoutSending,
  dismissParishNotice,
  resetSync,
  setAccountApi,
  startAccountSync,
  syncSettings,
} from "@/sync/account";

const mockDelete = jest.fn(async (_password: string) => undefined);
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
jest.mock("expo-router", () => ({
  useSegments: () => [],
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(run, [run]),
}));
jest.mock("@/api", () => ({
  getAccountApi: () => ({ deleteAccount: mockDelete, logout: async () => undefined }),
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));

// eslint-disable-next-line import/first
import { deleteAccount } from "@/account";
// eslint-disable-next-line import/first
import DeleteAccountScreen from "../app/account/delete";

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

const PARISH: MyParish = {
  id: "cmpnewparish0001",
  slug: "saint-new-parish",
  title: "Saint New Parish",
  designationLabel: "Parish",
  place: "Jacksonville",
  country: "United States",
  url: "https://etviafidei.com/parishes/saint-new-parish",
};

const GONE = { id: "cmpgoneparish001", name: "Saint Gone", nameOriginal: null, reason: "closed" };

describe("My parish and the account's notice", () => {
  const patches: Record<string, unknown>[] = [];
  let server: ServerSettings;
  let refuse: (patch: Record<string, unknown>) => ApiError | null = () => null;
  let stop: () => void = () => undefined;
  const fake = {
    settings: async () => server,
    patchSettings: async (p: Record<string, unknown>) => {
      patches.push(p);
      const e = refuse(p);
      if (e) throw e;
      return server;
    },
    favorites: async () => [],
    putFavorite: async () => null,
    deleteFavorite: async () => null,
  } as unknown as AccountApi;

  beforeAll(async () => {
    resetSync();
    server = {
      language: "en",
      prayerLanguage: null,
      theme: "light",
      audioVoice: "female",
      audioRate: 1,
      myParish: null,
      myParishWithdrawn: GONE,
    };
    useAccount.setState({
      user: {
        id: "u1",
        email: "emma@example.org",
        firstName: "Emma",
        lastName: "Dawson",
        emailVerified: true,
      },
      agreementRequired: false,
      syncedUserId: "u1",
      settingsUserId: "u1",
    });
    useSettings.setState({ myParish: null, parishNotice: null, locale: null, appearance: "light" });
    setAccountApi(fake);
    stop = startAccountSync();
    await wait(50);
  });
  afterAll(() => {
    stop();
    useAccount.setState({ user: null, syncedUserId: null });
  });
  beforeEach(() => {
    refuse = () => null;
  });

  it("two syncs asked at the same moment share one request (sign-up's and the sync's first run)", async () => {
    let asked = 0;
    const settings = fake.settings;
    (fake as unknown as { settings: () => Promise<ServerSettings | null> }).settings = async () => {
      asked++;
      return settings();
    };
    await act(async () => {
      await Promise.all([syncSettings(), syncSettings()]);
    });
    expect(asked).toBe(1);
    (fake as unknown as { settings: () => Promise<ServerSettings | null> }).settings = settings;
  });

  it("the account's notice is shown, and changing another setting never echoes My parish", async () => {
    await act(async () => syncSettings());
    expect(useSettings.getState().parishNotice).toEqual({ ...GONE, source: "account" });
    expect(useSettings.getState().myParish).toBeNull();
    patches.length = 0;
    await act(async () => useSettings.getState().setAppearance("dark"));
    await wait(900);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({ theme: "dark" });
    expect(patches[0]).not.toHaveProperty("myParish");
    expect(patches[0]).not.toHaveProperty("myParishWithdrawn");
  });

  it("Dismiss clears it here and tells the account once (myParishWithdrawn: null)", async () => {
    patches.length = 0;
    await act(async () => dismissParishNotice());
    expect(useSettings.getState().parishNotice).toBeNull();
    await wait(900);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({ myParishWithdrawn: null });
    expect(patches[0]).not.toHaveProperty("myParish");
    // The account has cleared it: the next sync keeps it cleared.
    server = { ...server, myParishWithdrawn: null };
    await act(async () => syncSettings());
    expect(useSettings.getState().parishNotice).toBeNull();
  });

  it("choosing a parish sends it, and ends a notice", async () => {
    useSettings.setState({ parishNotice: { ...GONE, source: "account" } });
    patches.length = 0;
    await act(async () => useSettings.getState().setMyParish(PARISH));
    expect(useSettings.getState().parishNotice).toBeNull();
    await wait(900);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({ myParish: { id: PARISH.id } });
  });

  it("a parish that moved, or that this phone found withdrawn, is never sent", async () => {
    patches.length = 0;
    await act(async () =>
      applyWithoutSending(() =>
        useSettings.setState({
          myParish: { ...PARISH, id: "cmpsuccessor0001", slug: "saint-kept" },
        }),
      ),
    );
    await wait(900);
    expect(patches).toHaveLength(0);
  });

  it("a parish the account refuses (422) is said as no longer listed, and stays said", async () => {
    server = { ...server, myParishWithdrawn: null, myParish: null };
    useSettings.setState({ parishNotice: null });
    refuse = (p) => ("myParish" in p ? new ApiError("unprocessable", 422) : null);
    patches.length = 0;
    await act(async () => {
      useSettings.getState().setMyParish(PARISH);
      useSettings.getState().setVoice("male");
    });
    await wait(900);
    // Refused, then the rest saved without it.
    expect(patches).toEqual([
      { audioVoice: "male", myParish: { id: PARISH.id } },
      { audioVoice: "male" },
    ]);
    expect(useSettings.getState().myParish).toBeNull();
    expect(useSettings.getState().parishNotice).toEqual({
      id: PARISH.id,
      name: PARISH.title,
      nameOriginal: null,
      reason: null,
      source: "phone",
    });
    // The account has no parish and no notice: the next sync does not erase what was said.
    refuse = () => null;
    await act(async () => syncSettings());
    expect(useSettings.getState().parishNotice?.id).toBe(PARISH.id);
    useSettings.setState({ parishNotice: null });
  });

  it("a server from before the notice refuses the dismissal (400): the rest is still saved", async () => {
    server = { ...server, myParishWithdrawn: GONE, myParish: null };
    await act(async () => syncSettings());
    expect(useSettings.getState().parishNotice).not.toBeNull();
    refuse = (p) => ("myParishWithdrawn" in p ? new ApiError("invalid_request", 400) : null);
    patches.length = 0;
    await act(async () => {
      dismissParishNotice();
      useSettings.getState().setRate(1.5);
    });
    await wait(900);
    expect(patches).toEqual([{ audioRate: 1.5, myParishWithdrawn: null }, { audioRate: 1.5 }]);
    // Alone, there is nothing left to send; and it does not wait for ever.
    useSettings.setState({ parishNotice: { ...GONE, source: "account" } });
    patches.length = 0;
    await act(async () => dismissParishNotice());
    await wait(900);
    expect(patches).toEqual([{ myParishWithdrawn: null }]);
    expect(useAccount.getState().unsent.notice).toBeNull();
  });
});

describe("deleting the account clears the member's data on this phone", () => {
  const seed = () => {
    useAccount.setState({
      user: {
        id: "u1",
        email: "emma@example.org",
        firstName: "Emma",
        lastName: "Dawson",
        emailVerified: true,
      },
      agreementRequired: false,
      syncedUserId: "u1",
      settingsUserId: "u1",
    });
    useFavorites.setState({
      items: [
        {
          id: "p1",
          type: "prayer",
          slug: "hail-mary",
          title: "Hail Mary",
          savedAt: "2026-12-01T00:00:00Z",
        },
      ],
      pending: [{ op: "put", type: "prayer", slug: "hail-mary" }],
      synced: ["prayer:hail-mary"],
    });
    useSettings.setState({
      appearance: "dark",
      locale: "es",
      church: "byzantine",
      prayerLanguage: "la",
      voice: "male",
      rate: 1.5,
      myParish: PARISH,
      parishNotice: { ...GONE, source: "account" },
    });
    useReminders.setState({
      items: [
        ...hourReminders().map((h) => (h.hourKey === "evening" ? { ...h, enabled: true } : h)),
        {
          id: "r1",
          kind: "prayer",
          enabled: true,
          hour: 7,
          minute: 30,
          repeat: { kind: "daily" },
          prayer: { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
        },
      ],
      readings: {
        enabled: true,
        days: [{ date: "2026-12-05", celebration: "Saturday" }],
        church: "roman",
        unavailable: false,
      },
      scheduledTz: "America/New_York",
    });
    useLists.setState({ lists: { prayers: { filter: null, q: "rosary" } } });
  };

  beforeEach(() => {
    mockDelete.mockClear();
    (Notifications.cancelAllScheduledNotificationsAsync as jest.Mock).mockClear();
    (Notifications.dismissAllNotificationsAsync as jest.Mock).mockClear();
  });

  it("favorites, My parish, the Church, reminders and their notifications, prayer and audio settings go", async () => {
    seed();
    await act(async () => deleteAccount("correct horse"));
    expect(mockDelete).toHaveBeenCalledWith("correct horse");
    expect(useAccount.getState().user).toBeNull();
    expect(useFavorites.getState()).toMatchObject({ items: [], pending: [], synced: [] });
    expect(useSettings.getState()).toMatchObject({
      myParish: null,
      parishNotice: null,
      // What says something about her is as on a phone that nobody used.
      church: DEFAULT_SETTINGS.church,
      prayerLanguage: null,
      voice: "female",
      rate: 1,
      // The look and the language stay, as the page says.
      appearance: "dark",
      locale: "es",
    });
    const r = useReminders.getState();
    expect(r.items).toEqual(hourReminders());
    expect(r.items.every((x) => !x.enabled)).toBe(true);
    expect(r.readings).toEqual({ enabled: false, days: [], church: null, unavailable: false });
    expect(useLists.getState().lists).toEqual({});
    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
  });

  it("a refused deletion (wrong password) changes nothing on the phone", async () => {
    seed();
    mockDelete.mockImplementationOnce(async () => {
      throw new ApiError("unauthorized", 401, { reason: "wrong_password" });
    });
    await expect(deleteAccount("wrong")).rejects.toBeInstanceOf(ApiError);
    expect(useFavorites.getState().items).toHaveLength(1);
    expect(useSettings.getState().myParish).toEqual(PARISH);
    expect(useReminders.getState().readings.enabled).toBe(true);
    expect(Notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  });

  it("the delete screen says so before, and leaves the landing to say it after", async () => {
    seed();
    useSettings.setState({ locale: null });
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <DeleteAccountScreen />
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId("delete-on-this-phone")).toHaveTextContent(
      "On this device, Via Fidei also removes your saved content, your parish, your reminders and notifications, the prayers you marked as prayed, your prayer streak, and your prayer language, voice and speed. Your appearance, language and downloads stay.",
    );
    await fireEvent.changeText(screen.getByTestId("delete-password"), "correct horse");
    // "Are you sure?" was asked before this screen opened (Profile's alert): one press deletes.
    await act(async () => fireEvent.press(screen.getByTestId("delete-submit")));
    expect(mockDelete).toHaveBeenCalledWith("correct horse");
    // 1.4: a page of the landing goes back to it, once (over the tabs the sign-in wall does:
    // useSignOutExit, tested through this page in onboarding.test.tsx), and the landing says
    // what happened (farewell.test.tsx); the page itself says it nowhere.
    expect(mockRouter.dismissTo.mock.calls).toEqual([["/landing"]]);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(useFarewell.getState()).toEqual({ line: "account.deleted", said: false });
    await wait(1200);
    expect(said.mock.calls.map(([text]) => text)).toEqual(["Deleting…"]);
    expect(useFavorites.getState().items).toEqual([]);
  });
});
