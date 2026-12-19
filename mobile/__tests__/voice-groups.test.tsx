/**
 * The name of a group of choices is heard, once: TalkBack says a group's own name as the reader
 * goes into it, and VoiceOver, which knows no such group, reads the name that is drawn above it
 * (FieldLabel). Without it "1×, 1.25×, 1.5×" are figures of nothing.
 */
import { act, screen } from "expo-router/testing-library";

import { SUPPORTED_LOCALES, translatorFor, type Locale } from "@/i18n";
import { weekLabel } from "@/components/WeekStrip";
import { signedInForTests } from "@/onboarding/gate";
import { todayHere } from "@/reminders/useToday";
import { startOfWeek } from "@/screens/time";
import { useSettings } from "@/store/settings";

import { listen, onDevice, openAt, press } from "./support/app";
import { stopsIn } from "./support/reader";

jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  const offline = async () => {
    throw new Err("offline", 0);
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: offline,
      store: async () => undefined,
      send: offline,
    }),
    getAccountApi: () => ({ me: async () => null, logout: async () => undefined }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const speak = async (locale: Locale) =>
  act(async () => useSettings.setState({ locale, voice: "female", rate: 1 }));
beforeEach(async () => {
  listen();
  await speak("en");
  await act(async () => signedInForTests());
});
afterEach(async () => {
  await speak("en");
  jest.restoreAllMocks();
});

describe.each(["ios", "android"] as const)("%s", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);
  /** A group's name where it is heard: the drawn words on iOS, the group's own on Android. */
  const group = (name: string) => (os === "ios" ? name : `(${name})`);

  it.each(SUPPORTED_LOCALES)("%s: the voice and the speed of Pray along, in Settings", (locale) =>
    onPhone(async () => {
      await speak(locale);
      const t = translatorFor(locale);
      await openAt("/profile/settings");
      const stops = stopsIn(screen.getByTestId("group-audio"));
      const from = stops.indexOf(group(t("site:profile.settings.audio.voice")));
      expect(stops.slice(from, from + 5)).toEqual([
        group(t("site:profile.settings.audio.voice")),
        t("site:profile.settings.audio.female"),
        t("site:profile.settings.audio.male"),
        group(t("profile.speed")),
        t("profile.rate", { rate: "1" }),
      ]);
    }),
  );

  it("what to pray, how often and on which day, in the reminder's editor", () =>
    onPhone(async () => {
      const t = translatorFor("en");
      await openAt("/reminders/edit");
      const page = () => stopsIn(screen.getByTestId("screen-reminder-edit"));
      expect(page()).toEqual(expect.arrayContaining([group(t("myContent.what"))]));
      const often = page().indexOf(group(t("reminders.howOften")));
      expect(page().slice(often, often + 2)).toEqual([
        group(t("reminders.howOften")),
        t("reminders.daily"),
      ]);
      await press("repeat-weekly");
      // 1.5 round 4: the day's drawn name is read on both platforms, and its chips carry no name
      // of their own (TalkBack 15 never said a radio group's name: the Pixel check of 2e033ff9).
      const onDay = t("reminders.onDay");
      const day = page().indexOf(onDay);
      expect(page().slice(day, day + 2)).toEqual([onDay, "Sunday"]);
      expect(page().filter((s) => s === onDay || s === `(${onDay})`)).toEqual([onDay]);
    }));

  it("the week of the Calendar's days", () =>
    onPhone(async () => {
      const t = translatorFor("en");
      await openAt("/calendar");
      const stops = stopsIn(screen.getByTestId("calendar-panel"));
      const name = weekLabel(t, startOfWeek(todayHere(), 0));
      // Said once: between the arrows on iOS, going into the days on Android.
      expect(stops.filter((s) => s.includes(name))).toEqual([group(name)]);
    }));
});
