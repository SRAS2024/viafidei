import { DEFAULT_SETTINGS, migrateSettings } from "@/store/settings";
import { makeTheme, resolveScheme } from "@/theme";

it("opens in the ivory light look by default", () => {
  expect(DEFAULT_SETTINGS.appearance).toBe("light");
  expect(migrateSettings(undefined, 0)).toEqual(DEFAULT_SETTINGS);
});

it("keeps valid stored choices and drops anything else", () => {
  expect(migrateSettings({ appearance: "system", locale: "la", apiBaseOverride: null }, 1)).toEqual(
    {
      appearance: "system",
      locale: "la",
      apiBaseOverride: null,
    },
  );
  expect(migrateSettings({ appearance: "neon", locale: "xx", apiBaseOverride: 5 }, 1)).toEqual(
    DEFAULT_SETTINGS,
  );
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
