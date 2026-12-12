/**
 * 1.4: Add a prayer, and a prayer's reminder. What is missing is said where it is missing, with the
 * screen reader on it; the phone's refusal to remind offers its Settings; a press that comes twice,
 * or an answer that comes after the form was left, closes no page but the form; and an Hour that is
 * already prayed is never written over.
 */
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";
import { Linking, ScrollView, View } from "react-native";

import { translate } from "@/i18n";
import { useHours } from "@/hours/availability";
import { signedInForTests } from "@/onboarding/gate";
import { useFavorites } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import {
  answer,
  landedOn,
  listen,
  openAt,
  press,
  pressOf,
  question,
  quiet,
  said,
  settle,
} from "./support/app";
import { newSite } from "./support/site";

jest.mock("@/api/index", () => jest.requireActual("./support/site").api);
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

const en = (key: Parameters<typeof translate>[1], vars?: Record<string, string>) =>
  translate("en", key, vars);
const asked = jest.mocked(Notifications.requestPermissionsAsync);
const allowed = jest.mocked(Notifications.getPermissionsAsync);
const GRANTED = { granted: true } as Notifications.NotificationPermissionsStatus;
const REFUSED = { granted: false } as Notifications.NotificationPermissionsStatus;
const items = () => useReminders.getState().items;
const MEMORARE = {
  id: "memorare",
  type: "prayer",
  slug: "memorare",
  title: "Memorare",
  savedAt: "2026-12-01",
} as const;

const fresh = () => {
  useReminders.setState({ items: [] });
  useFavorites.setState({ items: [] });
  useHours.setState({ available: false });
};
beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  newSite();
  allowed.mockReset().mockResolvedValue(GRANTED);
  asked.mockReset().mockResolvedValue(GRANTED);
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
    fresh();
  });
});
afterEach(async () => {
  await act(async () => fresh());
  allowed.mockResolvedValue(GRANTED);
  asked.mockResolvedValue(GRANTED);
  jest.restoreAllMocks();
});

/** The form, opened from a page of the app, as it always is. */
async function openForm(url = "/reminders/edit") {
  const app = await openAt("/favorites");
  await act(async () => router.push(url as never));
  await settle();
  quiet();
  return app;
}

describe("what is missing", () => {
  it("no prayer chosen: the list says so, with the screen reader on it, each time", async () => {
    await act(async () => useFavorites.setState({ items: [MEMORARE] }));
    const app = await openForm();
    await press("kind-prayer");
    expect(screen.queryByTestId("reminder-unchosen")).toBeNull();
    for (let time = 0; time < 2; time++) {
      quiet();
      await press("reminder-save");
      await settle();
      expect(landedOn()).toBe("reminder-unchosen");
      expect(screen.getByTestId("reminder-unchosen")).toHaveProp(
        "accessibilityLabel",
        en("reminders.notChosen"),
      );
      // Heard where the screen reader stands, and not a second time.
      expect(said()).toEqual([]);
    }
    expect(items()).toEqual([]);
    // Chosen, it is right, and it is saved.
    await fireEvent.press(screen.getByRole("button", { name: "Memorare" }));
    expect(screen.queryByTestId("reminder-unchosen")).toBeNull();
    await press("reminder-save");
    await settle();
    expect(items()).toEqual([expect.objectContaining({ kind: "prayer" })]);
    expect(app.getPathname()).toBe("/favorites");
    expect(said()).toEqual([en("reminders.savedPrayer")]);
  });

  it("the page goes to those words at every press: Save stands far under them", async () => {
    // Where the words stand in the page, and where the page is asked to go.
    const { measureLayout } = View.prototype as unknown as { measureLayout: jest.Mock };
    const { scrollTo } = ScrollView.prototype as unknown as { scrollTo: jest.Mock };
    measureLayout.mockImplementation((_page: unknown, at: (x: number, y: number) => void) =>
      at(0, 700),
    );
    try {
      await openForm();
      await press("kind-prayer");
      for (let time = 0; time < 2; time++) {
        scrollTo.mockClear();
        await press("reminder-save");
        await settle();
        expect(scrollTo).toHaveBeenCalledTimes(1);
        const { y } = scrollTo.mock.calls[0][0] as { y: number };
        expect(y).toBeGreaterThan(600);
        expect(y).toBeLessThanOrEqual(700);
      }
    } finally {
      measureLayout.mockReset();
    }
  });

  it("another kind chosen instead needs no prayer, and says nothing of one", async () => {
    await openForm();
    await press("kind-prayer");
    await press("reminder-save");
    await settle();
    await press("kind-rosary");
    await press("kind-prayer");
    expect(screen.queryByTestId("reminder-unchosen")).toBeNull();
  });
});

describe("the phone does not let the app remind", () => {
  beforeEach(() => {
    allowed.mockResolvedValue(REFUSED);
    asked.mockResolvedValue(REFUSED);
  });

  it("a question says so and offers Settings; the form stays as it was", async () => {
    const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    const app = await openForm();
    await press("kind-rosary");
    await press("reminder-save");
    await settle();
    expect(question()).toMatchObject({ title: en("reminders.denied") });
    expect(app.getPathname()).toBe("/reminders/edit");
    expect(items()).toEqual([]);
    expect(screen.getByTestId("kind-rosary")).toBeSelected();
    await answer(en("parish.openSettings"));
    expect(settings).toHaveBeenCalledTimes(1);
    // Allowed there, the same press saves it.
    allowed.mockResolvedValue(GRANTED);
    await press("reminder-save");
    await settle();
    expect(items()).toEqual([expect.objectContaining({ kind: "rosary" })]);
    expect(app.getPathname()).toBe("/favorites");
  });

  it("without a notification it is saved, and nothing is asked", async () => {
    await openForm();
    await press("kind-rosary");
    await press("reminder-notify");
    await press("reminder-save");
    await settle();
    expect(asked).not.toHaveBeenCalled();
    expect(items()).toEqual([expect.objectContaining({ kind: "rosary", notify: false })]);
  });
});

describe("only the form closes", () => {
  /** The phone's own question is open, until it is answered. */
  const theQuestion = () => {
    let answered = (_: Notifications.NotificationPermissionsStatus) => undefined as void;
    allowed.mockResolvedValue(REFUSED);
    asked.mockImplementation(() => new Promise((resolve) => (answered = resolve)));
    return (now: Notifications.NotificationPermissionsStatus) => act(async () => answered(now));
  };

  it("Save pressed twice, also while the phone asks", async () => {
    const answers = theQuestion();
    const app = await openForm();
    await press("kind-rosary");
    const save = pressOf(screen.getByTestId("reminder-save"));
    await act(async () => {
      save();
      save();
    });
    await settle();
    await act(async () => save());
    await answers(GRANTED);
    await settle();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(items()).toHaveLength(1);
    expect(app.getPathname()).toBe("/favorites");
    expect(said()).toHaveLength(1);
  });

  it("the form was left before the phone had its answer: the page that is there stays", async () => {
    const answers = theQuestion();
    const app = await openForm();
    await press("kind-rosary");
    await press("reminder-save");
    await act(async () => router.back());
    await settle();
    await answers(GRANTED);
    await settle();
    // What was asked for is done.
    expect(items()).toEqual([expect.objectContaining({ kind: "rosary" })]);
    expect(app.getPathname()).toBe("/favorites");
  });

  it("Remove pressed twice", async () => {
    await act(async () =>
      useReminders.setState({
        items: [
          {
            id: "rem-1",
            kind: "rosary",
            enabled: true,
            hour: 8,
            minute: 0,
            repeat: { kind: "daily" },
          },
        ],
      }),
    );
    const app = await openForm("/reminders/edit?id=rem-1");
    const remove = pressOf(screen.getByTestId("reminder-delete"));
    await act(async () => {
      remove();
      remove();
    });
    await settle();
    expect(items()).toEqual([]);
    expect(app.getPathname()).toBe("/favorites");
    expect(said()).toEqual([en("saved.said.removed", { title: en("reminders.kind.rosary") })]);
  });
});

it("an Hour already prayed is not offered, and never written over", async () => {
  const morning = {
    id: "hour-morning",
    kind: "hour",
    hourKey: "morning",
    enabled: true,
    hour: 6,
    minute: 30,
    repeat: { kind: "daily" },
  } as const;
  await act(async () => {
    useHours.setState({ available: true });
    useReminders.setState({ items: [morning] });
  });
  await openForm();
  await press("kind-hour");
  expect(screen.queryByTestId("hour-morning")).toBeNull();
  // One of those that are offered is chosen, at its own time.
  expect(screen.getByTestId("hour-office-of-readings")).toBeSelected();
  await press("reminder-save");
  await settle();
  expect(items()).toEqual([
    morning,
    expect.objectContaining({ id: "hour-office-of-readings", hour: 6, minute: 0 }),
  ]);
});
