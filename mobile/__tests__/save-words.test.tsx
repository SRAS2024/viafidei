/**
 * 1.5, "Save instead of Favorite" (v1.5-decisions.md): Favorite is retired as the save action.
 * The box that keeps a page says "Save", then "Saved", in all 12 languages, as the Save readings
 * box does; it is named by exactly the words it draws (Voice Control), says whether it is on, and
 * tells in its hint what a press does. What is said, asked and shown of what was kept calls it
 * saved content, never a favorite. Its test id, routes, storage keys and API keep "favorite", and
 * the journal's own star keeps its words.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo, Alert, type AlertButton } from "react-native";

import { forgetTheVoice } from "@/a11y/voice";
import { FavoriteBox } from "@/components/ItemActions";
import { SUPPORTED_LOCALES, translate, type Locale, type MessageKey } from "@/i18n";
import { APP_DICTIONARIES, type AppKey } from "@/i18n/app";
import { useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";

import { stands } from "./support/reader";
import { read, sources } from "./support/source";

/** "Favorite" as each language said it until 1.4 (and its other forms). */
const FAVORITE: Record<Locale, RegExp> = {
  en: /favou?rit/i,
  es: /favorit/i,
  fr: /favori/i,
  it: /preferit/i,
  de: /favorit/i,
  pt: /favorit/i,
  pl: /ulubion/i,
  la: /dilect/i,
  tl: /paborito/i,
  vi: /yêu thích/i,
  ko: /즐겨찾기/,
  zh: /收藏/,
};

/** The box's words: the website's own Save and Saved (common.saveItem, common.savedItem). */
const WORDS: Record<Locale, readonly [save: string, saved: string]> = {
  en: ["Save", "Saved"],
  es: ["Guardar", "Guardado"],
  fr: ["Enregistrer", "Enregistré"],
  it: ["Salva", "Salvato"],
  de: ["Speichern", "Gespeichert"],
  pt: ["Salvar", "Salvo"],
  pl: ["Zapisz", "Zapisano"],
  la: ["Serva", "Servatum"],
  tl: ["I-save", "Naka-save"],
  vi: ["Lưu", "Đã lưu"],
  ko: ["저장", "저장됨"],
  zh: ["保存", "已保存"],
};

/** Latin names the Saved tab ("Servata") as it falls after "in", as the Save readings hint does. */
const TAB_AFTER_IN: Partial<Record<Locale, string>> = { la: "Servatis" };

const APP_KEYS = Object.keys(APP_DICTIONARIES.en) as AppKey[];

/** Read as written: a word's own hyphen is drawn as one that never breaks ("I‑save"). */
const asWritten = { normalizer: (text: string) => text.replace(/\u2011/g, "-") };

/** Every word of the website's that the app's code names ("site:…"). */
const SITE_KEYS = [
  ...new Set(
    sources(/\.tsx?$/)
      .filter((file) => !file.startsWith("src/i18n/"))
      .flatMap((file) =>
        [...read(file).matchAll(/["'`]site:([\w.-]+)["'`]/g)].map(
          (found) => `site:${found[1]}` as MessageKey,
        ),
      ),
  ),
];

/**
 * The website's own paragraph on Delete account (DeleteAccount.tsx) lists what deleting erases.
 * The website's 1.5 calls it saved content there too, and the app has those words once its copy
 * of the website's words is brought over (npm run i18n:sync; i18n:check fails until it is).
 */
const THE_WEBSITES_TO_COME = new Set<MessageKey>(["site:account.delete.body"]);

describe("no word calls what is kept a favorite", () => {
  it.each(SUPPORTED_LOCALES)("%s: not one of the app's own words", (locale) => {
    expect(APP_KEYS.length).toBeGreaterThan(1000);
    const found = APP_KEYS.filter((key) => FAVORITE[locale].test(translate(locale, key)));
    expect(found).toEqual([]);
  });

  it.each(SUPPORTED_LOCALES)("%s: nor a word of the website's that the app shows", (locale) => {
    expect(SITE_KEYS.length).toBeGreaterThan(100);
    const found = SITE_KEYS.filter((key) => !THE_WEBSITES_TO_COME.has(key)).filter((key) =>
      FAVORITE[locale].test(translate(locale, key)),
    );
    expect(found).toEqual([]);
  });
});

describe("the words of Save and of what was saved", () => {
  it.each(SUPPORTED_LOCALES)("%s: Save and Saved are the Save readings box's words", (locale) => {
    expect([
      translate(locale, "site:common.saveItem"),
      translate(locale, "site:common.savedItem"),
    ]).toEqual(WORDS[locale]);
  });

  it.each(SUPPORTED_LOCALES)("%s: each hint names the Saved tab as the tab is called", (locale) => {
    const tab = TAB_AFTER_IN[locale] ?? translate(locale, "tabs.saved");
    for (const hint of ["item.favoriteHint", "item.savedHint", "savedReadings.saveHint"] as const) {
      expect(translate(locale, hint)).toContain(tab);
    }
  });

  it.each(SUPPORTED_LOCALES)(
    "%s: All saved content is called as the row in Saved that opens it, less its number",
    (locale) => {
      const row = translate(locale, "saved.all", { count: 7 });
      expect(row).not.toBe(translate(locale, "saved.allTitle"));
      expect(row.replace(/\s*[(（]7[)）]$/u, "")).toBe(translate(locale, "saved.allTitle"));
    },
  );

  it.each(SUPPORTED_LOCALES)(
    "%s: what is said and asked names the page and nothing else",
    (locale) => {
      const title = "Hail Mary";
      for (const key of [
        "item.favorited",
        "item.unfavorited",
        "favorites.removed",
        "favorites.removeNamed",
      ] as const) {
        expect(translate(locale, key, { title })).toContain(title);
      }
      expect(translate(locale, "item.removeAsk")).toMatch(/[?？]$/u);
    },
  );
});

describe("the Save box", () => {
  const HAIL_MARY = { id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" } as const;
  let said: jest.SpyInstance;
  let asked: jest.SpyInstance;

  beforeEach(async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 14, 12, 0) });
    forgetTheVoice();
    said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    asked = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => useFavorites.setState({ items: [] }));
  });

  afterEach(async () => {
    await cleanup();
    said.mockRestore();
    asked.mockRestore();
    await act(async () => useSettings.setState({ locale: null }));
    jest.useRealTimers();
  });

  /** What the screen reader was given to say since the last look (it is said on the next tick). */
  const heard = async (): Promise<string[]> => {
    await act(async () => jest.advanceTimersByTimeAsync(1));
    const words = said.mock.calls.map(([text]) => String(text));
    said.mockClear();
    return words;
  };
  /** A second press, a moment after the first (one in the same moment is the same press). */
  const aMomentLater = () => act(async () => jest.advanceTimersByTimeAsync(700));

  it.each(SUPPORTED_LOCALES)(
    "%s: Save, then Saved: named by its drawn words, on or off, its hint, what is said and asked",
    async (locale) => {
      const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
      const [save, saved] = WORDS[locale];
      await act(async () => useSettings.setState({ locale }));
      await render(<FavoriteBox item={HAIL_MARY} />);

      // Off: a toggle named exactly by what it draws ("Tap Save" finds it), and off.
      const off = screen.getByRole("togglebutton", { name: save });
      expect(off.props.testID).toBe("favorite");
      expect(stands(off)).toMatchObject({ checked: false });
      expect(off.props.accessibilityValue).toEqual({ text: t("a11y.off") });
      expect(off.props.accessibilityHint).toBe(t("item.favoriteHint"));
      expect(within(off).getByText(save, asWritten)).toBeTruthy();
      await fireEvent.press(off);
      expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
      expect(await heard()).toEqual([t("item.favorited", { title: "Hail Mary" })]);

      // On: "Saved", on, and its hint says that a press takes it away, after asking.
      const on = screen.getByRole("togglebutton", { name: saved });
      expect(stands(on)).toMatchObject({ checked: true });
      expect(on.props.accessibilityValue).toEqual({ text: t("a11y.on") });
      expect(on.props.accessibilityHint).toBe(t("item.savedHint"));
      expect(within(on).getByText(saved, asWritten)).toBeTruthy();
      expect(screen.queryByRole("togglebutton", { name: save })).toBeNull();
      await aMomentLater();
      await fireEvent.press(on);
      // Nothing goes before the answer.
      expect(useFavorites.getState().items).toHaveLength(1);
      expect(asked).toHaveBeenCalledTimes(1);
      const [question, body, answers] = asked.mock.calls[0] as [
        string,
        string | undefined,
        AlertButton[],
      ];
      expect(question).toBe(t("item.removeAsk"));
      expect(body).toBeUndefined();
      expect(answers.map((a) => [a.text, a.style])).toEqual([
        [t("site:common.cancel"), "cancel"],
        [t("site:save.remove"), "destructive"],
      ]);
      await act(async () => answers[1]!.onPress?.());
      expect(useFavorites.getState().items).toEqual([]);
      expect(await heard()).toEqual([t("item.unfavorited", { title: "Hail Mary" })]);
      expect(stands(screen.getByRole("togglebutton", { name: save }))).toMatchObject({
        checked: false,
      });

      // Nothing it draws, names, hints, asks or says is a favorite.
      for (const words of [
        save,
        saved,
        t("item.favoriteHint"),
        t("item.savedHint"),
        question,
        t("site:save.remove"),
        t("item.favorited", { title: "Hail Mary" }),
        t("item.unfavorited", { title: "Hail Mary" }),
      ]) {
        expect(words).not.toMatch(FAVORITE[locale]);
      }
    },
  );

  it("Cancel keeps it saved, and nothing is said", async () => {
    await act(async () => useSettings.setState({ locale: "en" }));
    await render(<FavoriteBox item={HAIL_MARY} />);
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Save" }));
    await heard();
    await aMomentLater();
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Saved" }));
    const answers = asked.mock.calls[0]![2] as AlertButton[];
    await act(async () => answers[0]!.onPress?.());
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    expect(await heard()).toEqual([]);
    expect(stands(screen.getByRole("togglebutton", { name: "Saved" }))).toMatchObject({
      checked: true,
    });
  });
});
