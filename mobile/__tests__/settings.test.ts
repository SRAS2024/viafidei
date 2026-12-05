import { DEFAULT_SETTINGS, migrateSettings, SETTINGS_VERSION } from "@/store/settings";
import { makeTheme, resolveScheme } from "@/theme";

it("a fresh install follows the device's look (DESIGN-1.1 §3.2); an upgrade from 1.0 keeps its own", () => {
  expect(DEFAULT_SETTINGS.appearance).toBe("system");
  expect(migrateSettings(undefined, SETTINGS_VERSION)).toEqual(DEFAULT_SETTINGS);
  // 1.0 stored no look for someone who never chose one: Light, 1.0's default, stays.
  expect(migrateSettings({}, 2).appearance).toBe("light");
  expect(migrateSettings(undefined, 1).appearance).toBe("light");
  expect(migrateSettings({ appearance: "dark" }, 2).appearance).toBe("dark");
  expect(migrateSettings({ appearance: "light" }, SETTINGS_VERSION).appearance).toBe("light");
});

it("keeps valid stored choices and drops anything else", () => {
  // A store from 1.0 (versions 1 and 2) is an upgrade: its first-open flow counts as done.
  const upgraded = { ...DEFAULT_SETTINGS, onboardingDone: true, appearance: "light" };
  expect(migrateSettings({ appearance: "system", locale: "la", apiBaseOverride: null }, 1)).toEqual(
    { ...upgraded, appearance: "system", locale: "la" },
  );
  expect(migrateSettings({ appearance: "neon", locale: "xx", apiBaseOverride: 5 }, 1)).toEqual(
    upgraded,
  );
});

it("1.1: the first-open flow is done after an upgrade from 1.0, never on a fresh install", () => {
  expect(SETTINGS_VERSION).toBe(3);
  expect(DEFAULT_SETTINGS.onboardingDone).toBe(false);
  expect(migrateSettings({}, 2).onboardingDone).toBe(true);
  expect(migrateSettings(undefined, 1).onboardingDone).toBe(true);
  expect(migrateSettings(undefined, SETTINGS_VERSION).onboardingDone).toBe(false);
  expect(migrateSettings({ onboardingDone: true }, SETTINGS_VERSION).onboardingDone).toBe(true);
  expect(migrateSettings({ onboardingDone: "yes" }, SETTINGS_VERSION).onboardingDone).toBe(false);
  // The steps answered so far: only known ones, each once.
  expect(
    migrateSettings(
      { onboardingAnswered: ["notifications", "x", "location", "location"] },
      SETTINGS_VERSION,
    ).onboardingAnswered,
  ).toEqual(["location", "notifications"]);
  expect(migrateSettings({ onboardingAnswered: "location" }, 3).onboardingAnswered).toEqual([]);
});

it("version 2 keeps the prayer language, voice, speed, Church and My parish; junk is dropped", () => {
  const parish = {
    id: "p1",
    slug: "blessed-trinity-catholic-church-jacksonville",
    title: "Blessed Trinity Catholic Church",
    designationLabel: "Parish",
    place: "Jacksonville, Florida",
    country: "United States",
    url: "https://etviafidei.com/parishes/blessed-trinity-catholic-church-jacksonville",
  };
  const kept = migrateSettings(
    { prayerLanguage: "la", voice: "male", rate: 1.5, church: "maronite", myParish: parish },
    2,
  );
  expect(kept).toMatchObject({
    prayerLanguage: "la",
    voice: "male",
    rate: 1.5,
    church: "maronite",
    myParish: parish,
  });
  const junk = migrateSettings(
    { prayerLanguage: "xx", voice: "robot", rate: 9, church: "nope", myParish: { slug: "../x" } },
    2,
  );
  expect(junk).toMatchObject({
    prayerLanguage: null,
    voice: "female",
    rate: 1,
    church: "roman",
    myParish: null,
  });
});

it("Same as phone follows the phone; Light and Dark ignore it", () => {
  expect(resolveScheme("system", "dark")).toBe("dark");
  expect(resolveScheme("system", null)).toBe("light");
  expect(resolveScheme("light", "dark")).toBe("light");
  expect(resolveScheme("dark", "light")).toBe("dark");
});

it("touch targets: 44 pt on iOS, 48 dp on Android", () => {
  expect(makeTheme("light", "ios").minTarget).toBe(44);
  expect(makeTheme("light", "android").minTarget).toBe(48);
});

it("favorites kept on the phone survive only when well formed", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { cleanFavorites } = require("@/store/favorites") as typeof import("@/store/favorites");
  expect(
    cleanFavorites({
      items: [
        { id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary", savedAt: "x" },
        { id: "p2", type: "prayer", slug: "../etc", title: "Bad" },
        "junk",
      ],
    }),
  ).toHaveLength(1);
  expect(cleanFavorites(null)).toEqual([]);
});
