/**
 * 1.4 polish, on the pages themselves: what the API sends in English (the Rosary's sets and
 * days, a novena's parts, a saint's feast, a filter, a search result's kind, the Church's
 * history) is drawn and said in the reader's language, in whole pages of the app against the
 * answers the website gives (design section 5, flaws 1 to 3).
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import { AccessibilityInfo } from "react-native";

import { ApiError } from "@/api/errors";
import { translate, type Locale } from "@/i18n";
import { useDownloads } from "@/offline/downloads";
import { signedInForTests } from "@/onboarding/gate";
import { useFavorites } from "@/store/favorites";
import { useLists } from "@/store/lists";
import { useSettings } from "@/store/settings";

const NB = "\u00a0";
const NN = "\u202f";

const page = (total: number) => ({ number: 1, size: 30, total, count: 1 });
const GUIDE = {
  id: "g1",
  type: "guide",
  slug: "how-to-pray-the-rosary",
  title: "How to Pray the Rosary",
  url: "https://etviafidei.com/guides/how-to-pray-the-rosary",
  body: {
    kind: "rosary",
    lede: "Pray the Rosary step by step.",
    stepCount: 1,
    durationLabel: "About 20 minutes",
    outline: [
      { id: "guide-steps", title: "Steps" },
      { id: "guide-mysteries", title: "The Mysteries" },
      { id: "guide-prayers", title: "Prayers of this guide" },
    ],
    sections: [
      {
        id: "guide-steps",
        heading: "Steps",
        headingLang: "en",
        content: { kind: "steps", steps: [{ order: 1, title: "Begin", body: [] }] },
      },
    ],
    rosary: {
      todaySet: "joyful",
      sets: [
        {
          key: "joyful",
          name: "Joyful Mysteries",
          days: "Monday & Saturday",
          mysteries: [{ number: 1, name: "The Annunciation", scripture: "Luke 1:26–38" }],
        },
        {
          key: "glorious",
          name: "Glorious Mysteries",
          days: "Sunday & Wednesday",
          mysteries: [
            {
              number: 1,
              name: "The Resurrection",
              scripture: "Luke 24:1–12",
              fruit: "Faith",
            },
          ],
        },
      ],
    },
    prayers: [
      {
        slug: "hail-mary",
        title: "Hail Mary",
        url: "",
        shown: "en",
        variants: [
          {
            code: "en",
            label: "English",
            lang: "en",
            status: "received",
            text: "Hail Mary, full of grace",
            stanzas: [],
          },
        ],
      },
    ],
    prayersHeading: "Prayers of this guide",
  },
  prayAlong: { kind: "guide", slug: "how-to-pray-the-rosary", set: "joyful" },
};

const NOVENA = {
  id: "n1",
  type: "novena",
  slug: "saint-dominic-novena",
  title: "Saint Dominic Novena",
  subtitle: "Nine-day novena · begins 30 July, ending on the eve of his feast",
  url: "https://etviafidei.com/novenas/saint-dominic-novena",
  body: {
    facts: [
      { label: "Commence", value: "July 30", valueLang: "en" },
      { label: "Se termine", value: "The eve of his feast, 8 August", valueLang: "en" },
      { label: "Sous le patronage de", value: "Saint Dominic", valueLang: "en" },
      { label: "Tradition", value: "Une pratique de toute l’Église", valueLang: "fr" },
    ],
    sections: [
      {
        id: "days",
        heading: "Days",
        headingLang: "en",
        content: {
          kind: "disclosures",
          items: [{ eyebrow: "Day 1", title: "His zeal", body: [{ kind: "text", text: "O God" }] }],
        },
      },
    ],
    prayers: [],
  },
};

const FIXTURES: Record<string, (q: Record<string, unknown>) => unknown> = {
  "/catalog": () => ({
    sections: [
      {
        key: "saints",
        title: "Saints",
        url: "",
        types: ["saint"],
        count: 2,
        filters: [
          { key: "martyrs", label: "Martyrs", count: 1200 },
          { key: "apostles", label: "Apostles & Evangelists", count: 14 },
          { key: "popes", label: "Popes", count: 80 },
          { key: "virgins", label: "Virgins", count: 90 },
        ],
      },
      { key: "history", title: "History", url: "", types: ["history-event"], count: 1 },
    ],
  }),
  "/items/guide/how-to-pray-the-rosary": () => GUIDE,
  "/items/novena/saint-dominic-novena": () => NOVENA,
  "/sections/saints/items": () => ({
    section: "saints",
    filter: null,
    q: "",
    items: [
      {
        id: "s1",
        type: "saint",
        slug: "our-lady-of-guadalupe",
        title: "Saint Rose of Lima",
        subtitle: "Virgin, patron of the Americas · Feast August 23",
        url: "",
      },
    ],
    page: page(1),
  }),
  "/search": () => ({
    q: "rosa",
    items: [
      {
        id: "g1",
        type: "guide",
        slug: "how-to-pray-the-rosary",
        title: "Rosary",
        typeLabel: "Guide",
        subtitle: "How to pray the Rosary · 6 steps",
        url: "",
      },
      {
        id: "n1",
        type: "novena",
        slug: "saint-dominic-novena",
        title: "Saint Dominic Novena",
        typeLabel: "Novena",
        subtitle: "Nine-day novena · begins 30 July, ending on the eve of his feast",
        url: "",
      },
    ],
    page: page(2),
  }),
  "/history/events": () => ({
    theme: "all",
    era: null,
    items: [
      {
        slug: "first-council-of-nicaea",
        type: "history-event",
        title: "First Council of Nicaea",
        year: 325,
        dateLabel: "May 20, 325",
        kind: "council",
        kindLabel: "Council",
        era: "early-church",
        eraLabel: "Early Church",
        location: "Nicaea",
        context: "The bishops profess the Son consubstantial with the Father.",
        document: { title: "The Nicene Creed", url: "https://etviafidei.com/documents/creed" },
        links: [
          {
            label: "Read the document",
            url: "https://etviafidei.com/documents/creed",
            external: false,
          },
          { label: "Official text", url: "https://www.vatican.va/creed", external: true },
        ],
        url: "",
      },
    ],
    page: page(1),
  }),
};

jest.mock("@/api/index", () => {
  const { ApiError: Failure } = jest.requireActual("@/api/errors") as { ApiError: typeof ApiError };
  const get = async (p: string, opts: { query?: Record<string, unknown> } = {}) => {
    const f = FIXTURES[p];
    if (!f) throw new Failure("not_found", 404);
    return { data: f(opts.query ?? {}), source: "network", stale: false };
  };
  return {
    getApiClient: () => ({ cached: async () => null, get, store: async () => undefined }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");
const open = async (locale: Locale, initialUrl: string) => {
  await act(async () => useSettings.setState({ locale }));
  await renderRouter(APP, { initialUrl });
};

beforeEach(async () => {
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: null, church: "roman", myParish: null });
    useFavorites.setState({ items: [] });
    useLists.setState({ lists: {} });
    signedInForTests();
  });
});

describe("the Rosary's page", () => {
  // A Monday, whose own mysteries are the Joyful: the page opens on the day's.
  beforeEach(() => jest.useFakeTimers({ now: Date.parse("2026-12-14T17:00:00.000Z") }));

  it("in Spanish: its parts, its sets, their days and its length are all Spanish", async () => {
    await open("es", "/guides/how-to-pray-the-rosary");
    const sets = await screen.findByText("Los misterios gozosos se rezan los lunes y los sábados.");
    expect(sets).toBeTruthy();
    // The links under the title are named as the parts they lead to are headed.
    const jump = within(screen.getByTestId("jump-links"));
    const title = translate("es", "rosary.mysteries");
    for (const name of [
      translate("es", "heading.steps"),
      title,
      translate("es", "heading.prayersOfGuide"),
    ]) {
      expect(jump.getByRole("link", { name })).toBeTruthy();
      expect(screen.getByRole("header", { name })).toBeTruthy();
    }
    expect(screen.queryByText("The Mysteries")).toBeNull();
    expect(screen.queryByText("Steps")).toBeNull();
    expect(screen.getByText(`1 paso · Unos 20${NB}minutos`)).toBeTruthy();
    // The other set: its name on the chip, its sentence, and the pray-along that prays it.
    await fireEvent.press(screen.getByRole("button", { name: "Misterios gloriosos" }));
    expect(
      screen.getByText("Los misterios gloriosos se rezan los domingos y los miércoles."),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: translate("es", "site:prayAlong.play", {
          title: "How to Pray the Rosary, Misterios gloriosos",
        }),
      }),
    ).toBeTruthy();
    // Each mystery too, in the words of the Church in Spain; one label says the whole of it.
    const mystery = screen.getByText("La Resurrección del Hijo de Dios");
    expect(mystery.props.accessibilityLanguage).toBeUndefined();
    expect(
      screen.getByLabelText(
        "Misterio 1: La Resurrección del Hijo de Dios. Lucas 24,1–12. Fruto: la fe",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Resurrection|Luke|Faith/)).toBeNull();
  });

  it("in English the sentence is whole too, and the website's names stand", async () => {
    await open("en", "/guides/how-to-pray-the-rosary");
    expect(
      await screen.findByText("The Joyful Mysteries are prayed on Mondays and Saturdays."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Joyful Mysteries (today)" })).toBeSelected();
    expect(screen.getByText("1 step · About 20 minutes")).toBeTruthy();
    expect(screen.getByText("The Annunciation").props.accessibilityLanguage).toBeUndefined();
  });
});

describe("a novena's page in French", () => {
  it("its dates, its “Days” and each day are French; a name stays and is marked English", async () => {
    await open("fr", "/novenas/saint-dominic-novena");
    expect(await screen.findByRole("header", { name: "Jours" })).toBeTruthy();
    // The colon has its narrow no-break space, and the last day is the day itself (7 August).
    expect(screen.getByLabelText(`Commence${NN}: 30${NB}juillet`)).toBeTruthy();
    expect(screen.getByLabelText(`Se termine${NN}: 7${NB}août`)).toBeTruthy();
    expect(screen.getByLabelText(`Sous le patronage de${NN}: Saint Dominic`)).toBeTruthy();
    expect(screen.getByText("Saint Dominic").props.accessibilityLanguage).toBe("en-US");
    // Translated by the website, it is read in the reader's voice, never in an English one.
    const translated = screen.getByText("Une pratique de toute l’Église");
    expect(translated.props.accessibilityLanguage).toBeUndefined();
    // The day's fold-out: "Jour 1 : His zeal", its eyebrow drawn "Jour 1".
    expect(screen.getByRole("button", { name: `Jour 1${NN}: His zeal` })).toBeTruthy();
    expect(screen.queryByText("Days")).toBeNull();
    expect(screen.queryByText("Day 1")).toBeNull();
  });
});

describe("the saints in Korean", () => {
  it("a card's lines and the filter are Korean, with the figures of the language", async () => {
    await open("ko", "/explore/saints");
    const card = await screen.findByRole("link", { name: /^Saint Rose of Lima/ });
    expect(card.props.accessibilityLabel).toContain("수호성인: the Americas");
    expect(card.props.accessibilityLabel).toContain(`축일: 8월${NB}23일`);
    // The folded filter and its choices.
    const filter = screen.getByTestId("filter-trigger");
    expect(filter.props.accessibilityLabel).not.toMatch(/Martyrs|Apostles|All/);
    await fireEvent.press(filter);
    const martyrs = translate("ko", "filter.saints.martyrs");
    expect(await screen.findByRole("button", { name: new RegExp(martyrs) })).toBeTruthy();
    expect(screen.queryByText("Martyrs")).toBeNull();
    expect(screen.getByText("1,200")).toBeTruthy();
  });
});

describe("search in German", () => {
  it("counts its results in the German plural; each result's kind is German, said once", async () => {
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    await open("de", "/search?q=rosa");
    const guide = translate("de", "site:search.type.guide");
    const rosary = translate("de", "site:label.guide.rosary");
    expect(
      await screen.findByRole("link", { name: `Rosary, ${guide}, ${rosary}, 6 Schritte` }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: `Saint Dominic Novena, Novene, Beginnt am 30.${NB}Juli` }),
    ).toBeTruthy();
    // Said once the results are there, with the count first.
    await waitFor(() =>
      expect(said.mock.calls.map(([text]) => text)).toContain("2 Ergebnisse für „rosa“"),
    );
    said.mockRestore();
  });
});

describe("the Church's history in Italian", () => {
  it("an event's date, kind and links are Italian; its document is linked once", async () => {
    await open("it", "/explore/history");
    const row = await screen.findByRole("button", {
      name: "20 maggio 325: First Council of Nicaea",
    });
    await fireEvent.press(row);
    expect(screen.getByText(/^20 maggio 325 · Concilio · Nicaea/)).toBeTruthy();
    expect(screen.queryByText("Read the document")).toBeNull();
    expect(screen.queryByText("Official text")).toBeNull();
    expect(
      screen.getByRole("link", { name: translate("it", "history.officialText") }),
    ).toBeTruthy();
  });
});

describe("Downloads in French", () => {
  it("counts in the singular and weighs in octets", async () => {
    await act(async () =>
      useDownloads.setState({
        items: [
          {
            type: "prayer",
            slug: "hail-mary",
            title: "Hail Mary",
            url: "",
            at: 1,
            bytes: 1_234_567,
            complete: true,
          },
        ],
      } as never),
    );
    await open("fr", "/downloads");
    await waitFor(() =>
      expect(screen.getByTestId("downloads-total")).toHaveTextContent(
        "1 téléchargé, 1,2 Mo au total",
      ),
    );
    await act(async () => useDownloads.setState({ items: [] } as never));
  });
});
