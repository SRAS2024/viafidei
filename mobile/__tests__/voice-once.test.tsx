/**
 * What a page is, said once: "Saint Mary Magdalene, Saint, patron of converts", not "Saint, Saint".
 * A search's result and a favorite put the kind of page before the website's own line, and that
 * line often begins with it. The parts of a time likewise: several languages have one word for the
 * time and its hour. And a page that is still coming is "Loading", not "Loading Loading".
 */
import { router } from "expo-router";
import { act, screen } from "expo-router/testing-library";

import type { ItemType } from "@/api/types";
import { SUPPORTED_LOCALES, translatorFor, type Locale } from "@/i18n";
import { saysItsKind } from "@/i18n/content";
import { signedInForTests } from "@/onboarding/gate";
import { useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";

import { listen, onDevice, openAt, settle } from "./support/app";

/** A kind as the API names it, and a line as the website writes it. */
const SEARCHED = [
  ["Saint", "Saint Mary Magdalene", "Saint, patron of converts · Feast July 22"],
  ["Saint", "Blasa of Mary", "Blessed · Saint · Feast November 6"],
  ["Saint", "Agnes of Rome", "Virgin, patron of girls · Feast January 21"],
  ["Sacrament", "Penance", "Sacrament of Healing"],
  ["Pope", "John Paul II", "Pope from 1978 to 2005"],
  ["Doctor of the Church", "Thomas Aquinas", "Priest · Doctor of the Church — Angelic Doctor"],
  ["Prayer", "To Saint Joseph", "Prayer of intercession"],
  ["Devotion", "The Holy Face", "Devotion to Christ"],
  ["Litany", "The Holy Name", "Litany — invocations and responses"],
  ["Novena", "Saint Dominic", "Nine-day novena · begins 30 July, ending on the eve of his feast"],
  ["Parish", "Rosary Chapel", "Paducah, KY, United States"],
] as const;

jest.mock("@/api/index", () => {
  const { ApiError: Failure } = jest.requireActual("@/api/errors");
  const page = { page: 1, pageSize: 30, total: 11, totalPages: 1, hasMore: false };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (path: string) => {
        // A page that does not come.
        if (path.startsWith("/items/")) return new Promise(() => undefined);
        if (path !== "/search") throw new Failure("not_found", 404);
        const items = SEARCHED.map(([typeLabel, title, subtitle], i) => ({
          id: `r${i}`,
          type: "saint",
          slug: `r-${i}`,
          url: "",
          typeLabel,
          title,
          subtitle,
        }));
        return { data: { q: "saint", items, page }, source: "network", stale: false };
      },
      store: async () => undefined,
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

jest.setTimeout(60_000);

const speak = async (locale: Locale) => act(async () => useSettings.setState({ locale }));
beforeEach(async () => {
  listen();
  await speak("en");
  await act(async () => {
    useFavorites.setState({ items: [] });
    signedInForTests();
  });
});
afterEach(async () => {
  await speak("en");
  jest.restoreAllMocks();
});

const kept = (type: ItemType, title: string, subtitle: string) => ({
  id: title,
  type,
  slug: title.toLowerCase().replace(/ /g, "-"),
  title,
  subtitle,
  savedAt: "2026-12-12",
});
const words = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .split(/\s*[·,，:：—]\s*/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
/** The parts of a line that begin with the part before them, as whole words. */
const twice = (text: string) =>
  words(text).filter((w, i, all) => {
    const before = all[i - 1];
    return before !== undefined && (w === before || w.startsWith(`${before} `));
  });

describe.each(["ios", "android"] as const)("%s", (os) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);
  const named = () =>
    screen.getAllByRole("link").map((l) => String(l.props.accessibilityLabel ?? ""));

  it("a search: the kind where the line does not say it, and never beside itself", () =>
    onPhone(async () => {
      await openAt("/search?q=saint");
      const rows = named();
      for (const row of [
        "Saint Mary Magdalene, Saint, patron of converts, Feast July 22",
        "Blasa of Mary, Blessed, Saint, Feast November 6",
        "Agnes of Rome, Saint, Virgin, patron of girls, Feast January 21",
        "Penance, Sacrament of Healing",
        "John Paul II, Pope from 1978 to 2005",
        "Thomas Aquinas, Priest, Doctor of the Church: Angelic Doctor",
        "To Saint Joseph, Prayer of intercession",
        "Rosary Chapel, Parish, Paducah, KY, United States",
      ]) {
        expect(rows).toContain(row);
      }
    }));

  it.each(SUPPORTED_LOCALES)("%s: nothing in a search's results is said twice", (locale) =>
    onPhone(async () => {
      await speak(locale);
      await openAt("/search?q=saint");
      const rows = named().filter((n) => SEARCHED.some(([, title]) => n.startsWith(title)));
      expect(rows).toHaveLength(SEARCHED.length);
      expect(rows.map((row) => twice(row)).flat()).toEqual([]);
    }),
  );

  it.each(SUPPORTED_LOCALES)("%s: the parts of a time, also where one word is both", (locale) =>
    onPhone(async () => {
      await speak(locale);
      await openAt("/reminders/edit");
      const t = translatorFor(locale);
      const parts = ["time-hour", "time-minute"].map((id) =>
        words(String(screen.getByTestId(id).props.accessibilityLabel)),
      );
      const [field, hour, minutes] = [t("reminders.time"), t("time.hour"), t("time.minutes")].map(
        (w) => w.toLowerCase(),
      );
      // "Time, Hour" and "Time, Minutes"; in Spanish "Hora" and "Hora, Minutos".
      expect(parts).toEqual([field === hour ? [hour] : [field, hour], [field, minutes]]);
    }),
  );

  it.each(SUPPORTED_LOCALES)("%s: a page that is coming, by its name once it has one", (locale) =>
    onPhone(async () => {
      await speak(locale);
      const t = translatorFor(locale);
      const coming = () => screen.getByRole("progressbar").props.accessibilityLabel as string;
      await openAt("/i/cmpjatwa");
      expect(coming()).toBe(t("site:common.loading"));
      await act(async () => router.replace("/prayers/hail-mary"));
      await settle(1000);
      expect(coming()).toBe(t("site:common.loading"));
      // A favorite's name is known before its page is here.
      await act(async () =>
        useFavorites.setState({ items: [kept("prayer", "Hail Mary", "Marian prayer")] }),
      );
      expect(coming()).toBe(t("loading.what", { what: "Hail Mary" }));
    }),
  );

  it("a favorite: the same", () =>
    onPhone(async () => {
      await act(async () =>
        useFavorites.setState({
          items: [
            kept("sacrament", "Baptism", "Sacrament of Christian Initiation"),
            kept("pope", "Francis", "Pope from 2013 to 2025"),
            kept("devotion", "The Three Hail Marys", "Marian devotion"),
          ],
        }),
      );
      await openAt("/favorites");
      // The name and its value as they are spoken: on Android the app writes both as one name.
      const said = screen
        .getAllByRole("link")
        .map(({ props }) =>
          [props.accessibilityLabel, props.accessibilityValue?.text].filter(Boolean).join(", "),
        );
      expect(said).toContain("Baptism, Sacrament of Christian Initiation");
      expect(said).toContain("Francis, Pope from 2013 to 2025");
      expect(said).toContain("The Three Hail Marys, Devotion. Marian devotion");
    }));
});

describe("a line that says its kind", () => {
  it.each([
    ["Saint, patron of converts · Feast July 22", "Saint"],
    ["Blessed · Saint", "Saint"],
    ["Santo，圣人", "santo"],
    ["Sacrement de guérison", "Sacrement"],
    ["Novena · Comienza el 13 de julio", "Novena"],
  ])("%s: %s", (line, kind) => expect(saysItsKind(line, kind)).toBe(true));

  it.each([
    ["Saint-Denis, France", "Saint"],
    ["Saints of the East", "Saint"],
    ["Marian prayer", "Prayer"],
    ["Paducah, KY", "Parish"],
    ["", "Saint"],
    ["Saint", ""],
  ])("%s is not %s", (line, kind) => expect(saysItsKind(line, kind)).toBe(false));
});
