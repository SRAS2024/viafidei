import { DEFAULT_SETTINGS, migrateSettings } from "@/store/settings";
import { makeTheme, resolveScheme } from "@/theme";

it("opens in the ivory light look by default", () => {
  expect(DEFAULT_SETTINGS.appearance).toBe("light");
  expect(migrateSettings(undefined, 0)).toEqual(DEFAULT_SETTINGS);
});

it("keeps valid stored choices and drops anything else", () => {
  expect(migrateSettings({ appearance: "system", locale: "la", apiBaseOverride: null }, 1)).toEqual(
    { ...DEFAULT_SETTINGS, appearance: "system", locale: "la" },
  );
  expect(migrateSettings({ appearance: "neon", locale: "xx", apiBaseOverride: 5 }, 1)).toEqual(
    DEFAULT_SETTINGS,
  );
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
