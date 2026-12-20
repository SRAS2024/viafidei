/**
 * The sacraments a member received (1.5), through the whole app as the screen reader meets it:
 * the box that takes Favorite's place on each of the seven sacrament pages (and Holy Orders'
 * choice of the three orders), with and without the internet, the Terms & Conditions or a website
 * from before 1.5; Saved › Sacraments, the owner's medallions and the gold-rimmed card of what
 * the Church teaches; and the line of medallions under the member's name in Profile.
 */
import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Image, Platform, StyleSheet, Text as RNText, View } from "react-native";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import { resetAgreementPrompt } from "@/account/agreementPrompt";
import { Icon } from "@/components/Icon";
import { translate, type MessageKey } from "@/i18n";
import { resetMilestonesForTests } from "@/milestones/actions";
import { OFFLINE_AFTER_MS } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { captionFloor, captionSize } from "@/sacraments/captionFit";
import { SACRAMENT_ICONS } from "@/sacraments/icons";
import { SacramentBox } from "@/sacraments/SacramentBox";
import { CARD_MAX, cardMaxWidth } from "@/sacraments/SacramentCard";
import { CAPTION_WIDTH } from "@/sacraments/SacramentTile";
import { useAccount } from "@/store/account";
import { SACRAMENT_CARDS } from "@/screens/sections";
import { useFavorites } from "@/store/favorites";
import { forgetMilestones, milestonesHere, useMilestones } from "@/store/milestones";
import { useSettings } from "@/store/settings";
import { resetSync, startAccountSync } from "@/sync/account";
import { MilestonesServer, OFFLINE } from "./milestonesServer";
import {
  answer,
  heardAll,
  landedOn,
  listen,
  onDevice,
  openAt,
  press,
  question,
  quiet,
  said,
  settle,
  stayedInTheApp,
} from "./support/app";
import { internet } from "./support/network";
import { choicesIn, readIn, stands } from "./support/reader";
import { routesOn } from "./support/routes";
// The phone stays online where only the website is down: Via Fidei gives no answer (round 4,
// round 2), and the words say so.
import { SAVED_NO_ANSWER as SAVED } from "./support/waits";

jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
let mockServer: MilestonesServer;
/** The website's pages, what this phone keeps of them, and whether it is reached. */
const mockSite = {
  pages: new Map<string, unknown>(),
  kept: new Map<string, unknown>(),
  offline: false,
};
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const base = jest.requireActual("./milestonesServer").apiOf(() => mockServer);
  return {
    ...base,
    getApiClient: () => ({
      ...base.getApiClient(),
      cached: async (p: string) => mockSite.kept.get(p) ?? null,
      get: async (p: string, opts: { keep?: boolean } = {}) => {
        if (mockSite.offline) {
          const kept = mockSite.kept.get(p);
          if (kept) {
            return { data: kept, source: "cache", stale: true, why: new ApiError("offline", 0) };
          }
          throw new ApiError("offline", 0);
        }
        const page = mockSite.pages.get(p);
        if (!page) throw new ApiError("not_found", 404);
        if (opts.keep) mockSite.kept.set(p, page);
        return { data: page, source: "network", stale: false };
      },
      keep: async () => undefined,
    }),
  };
});

jest.setTimeout(60_000);

const en = (key: MessageKey, vars?: Record<string, string | number>) => translate("en", key, vars);
const ADD_HINT = en("sacraments.addHint");
const RECEIVED_HINT = en("sacraments.receivedHint");

/**
 * One of the seven pages as the API gives it: its teaching first (docs/api-v1.md §5).
 * `teachingLang`: the language a 1.5 website names for the teaching (an older one names none).
 */
const sacrament = (
  slug: string,
  title: string,
  teaching: string,
  language = { requested: "en", shown: "en", machineTranslated: false },
  teachingLang?: string,
) => ({
  id: `c-${slug}`,
  type: "sacrament",
  slug,
  title,
  url: `https://etviafidei.com/sacraments/${slug}`,
  language,
  body: {
    eyebrow: "Sacrament",
    sections: [
      {
        id: "theologicalOverview",
        heading: "What the Church teaches",
        headingLang: "en",
        ...(teachingLang ? { lang: teachingLang } : null),
        content: { kind: "blocks", blocks: [{ kind: "text", text: teaching }] },
      },
      {
        id: "effects",
        heading: "Effects",
        content: { kind: "list", ordered: false, items: ["Grace"] },
      },
    ],
  },
});
/** The seven, by the slug of their page, with the words their box draws. */
const SEVEN = [
  ["baptism", "Baptism", "Baptism"],
  ["confirmation", "Confirmation", "Confirmation"],
  ["eucharist", "The Holy Eucharist", "First Holy Communion"],
  ["reconciliation", "Reconciliation", "First Confession"],
  ["anointing-of-the-sick", "The Anointing of the Sick", "Received Anointing of the Sick"],
  ["holy-orders", "Holy Orders", "Holy Orders"],
  ["matrimony", "Matrimony", "Matrimony"],
] as const;
const TEACHES = (title: string) => `${title} is a sacrament of the Church.`;
const SAINT = {
  id: "s-agnes",
  type: "saint",
  slug: "saint-agnes",
  title: "Saint Agnes",
  url: "https://etviafidei.com/saints/saint-agnes",
  body: { sections: [] },
};

let stopSync: () => void;
beforeEach(async () => {
  mockServer = new MilestonesServer();
  mockSite.pages = new Map<string, unknown>([
    ...SEVEN.map(
      ([slug, title]) =>
        [`/items/sacrament/${slug}`, sacrament(slug, title, TEACHES(title))] as const,
    ),
    ["/items/saint/saint-agnes", SAINT],
  ]);
  mockSite.kept = new Map();
  mockSite.offline = false;
  resetAgreementPrompt();
  resetMilestonesForTests();
  listen();
  await act(async () => {
    useSettings.setState({ locale: null, appearance: "light", church: "roman" });
    signedInForTests();
    useAccount.setState({ previous: null });
    forgetMilestones();
    useFavorites.setState({ items: [] });
    resetSync();
    stopSync = startAccountSync();
  });
});
afterEach(async () => {
  stopSync();
  await act(async () => {
    forgetMilestones();
    useAccount.setState({ user: null, previous: null, agreementRequired: false });
    useFavorites.setState({ items: [] });
  });
  jest.restoreAllMocks();
});

type Shown = ReturnType<typeof screen.getByTestId>;
type Fiber = {
  type: unknown;
  memoizedProps: Record<string, unknown> | null;
  child: Fiber | null;
  sibling: Fiber | null;
};
/** What is drawn inside `el` of `kind` (an icon, a picture: what the eye alone meets), by props. */
function partsIn(el: Shown, kind: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const walk = (f: Fiber | null): void => {
    for (; f; f = f.sibling) {
      if (f.type === kind && f.memoizedProps) found.push(f.memoizedProps);
      walk(f.child);
    }
  };
  walk((el as unknown as { unstable_fiber?: Fiber }).unstable_fiber?.child ?? null);
  return found;
}
/** The box on the page in front. */
const box = (slug: string) => screen.getByTestId(`received-${slug}`);
/** The icon a box draws before its words. */
const drawnIcon = (el: Shown) => partsIn(el, Icon)[0]?.name;
/** The window a card or a sheet stands in. */
function windowOf(el: Shown): Shown {
  let at: Shown | null = el;
  while (at && at.type !== "Modal") at = at.parent as Shown | null;
  if (!at) throw new Error("It stands in no window of its own.");
  return at;
}
const recorded = () => mockServer.items.map((m) => m.slug).sort();

describe("each sacrament's page: the box in Favorite's place", () => {
  it.each(SEVEN.map(([slug, , words]) => [slug, words] as const))(
    "/sacraments/%s: a drawn plus and “%s”, after Share, and no Favorite",
    async (slug, words) => {
      await openAt(`/sacraments/${slug}`);
      const control = await screen.findByTestId(`received-${slug}`);
      expect(screen.queryByTestId("favorite")).toBeNull();
      // Named as drawn (Voice Control), what it does in its hint.
      expect(control.props.accessibilityLabel).toBe(words);
      expect(drawnIcon(control)).toBe("plus");
      expect(within(control).getByText(words)).toBeTruthy();
      if (slug === "holy-orders") {
        expect(control.props.accessibilityRole).toBe("button");
        expect(control.props.accessibilityHint).toBe(en("sacraments.orders.addHint"));
      } else {
        expect(control.props.accessibilityRole).toBe("togglebutton");
        expect(control.props.accessibilityHint).toBe(ADD_HINT);
        expect(stands(control)).toMatchObject({ checked: false });
      }
      // In the row of boxes where Favorite stood: Share, then it.
      const row = screen.getByTestId("item-actions-row");
      const boxes = within(row)
        .getAllByRole(/^(button|togglebutton)$/)
        .map((b) => b.props.testID as string);
      expect(boxes.slice(-2)).toEqual(["share", `received-${slug}`]);
      // The page itself is as it was, and the account was asked how the box stands.
      const title = SEVEN.find(([s]) => s === slug)![1];
      expect(screen.getByText(TEACHES(title))).toBeTruthy();
      expect(mockServer.asked).toContain("GET /me/milestones");
      stayedInTheApp();
    },
  );

  it("r4 sac (Pixel F11): a sacrament's group over its title is in sentence case, as its kin are, never in capitals alone", async () => {
    const healing = sacrament("reconciliation", "Reconciliation", TEACHES("Reconciliation"));
    mockSite.pages.set("/items/sacrament/reconciliation", {
      ...healing,
      body: { ...healing.body, eyebrow: "Sacrament of Healing" },
    });
    await openAt("/sacraments/reconciliation");
    const eyebrow = await screen.findByTestId("item-header-eyebrow");
    const drawn = StyleSheet.flatten(eyebrow.props.style);
    // 20 characters: by its length alone it stood in spaced capitals ("SACRAMENT OF HEALING").
    expect(drawn.textTransform).toBeUndefined();
    expect(eyebrow.props.accessibilityLabel).toBeUndefined();
    const initiation = sacrament("baptism", "Baptism", TEACHES("Baptism"));
    mockSite.pages.set("/items/sacrament/baptism", {
      ...initiation,
      body: { ...initiation.body, eyebrow: "Sacrament of Christian Initiation" },
    });
    await act(async () => router.navigate("/sacraments/baptism"));
    await settle();
    const kin = await screen.findByTestId("item-header-eyebrow");
    expect(StyleSheet.flatten(kin.props.style).textTransform).toBeUndefined();
    expect(StyleSheet.flatten(kin.props.style).fontSize).toBe(drawn.fontSize);
  });

  it("every other page keeps Favorite", async () => {
    await openAt("/saints/saint-agnes");
    expect(await screen.findByTestId("favorite")).toBeTruthy();
    expect(screen.queryByTestId(/^received-/)).toBeNull();
  });

  it("in the reader's language: the name of the sacrament, and what it does", async () => {
    await act(async () => useSettings.setState({ locale: "es" }));
    await openAt("/sacraments/anointing-of-the-sick");
    const control = await screen.findByTestId("received-anointing-of-the-sick");
    expect(control.props.accessibilityLabel).toBe("Unción de los enfermos recibida");
    expect(control.props.accessibilityHint).toBe(translate("es", "sacraments.addHint"));
  });
});

describe("a sacrament's page half translated (1.5)", () => {
  it("each part is read in the language it is in, though the page says it is the reader's", async () => {
    await act(async () => useSettings.setState({ locale: "ko" }));
    // The website in Korean today: the title and one part translated, the page said to be
    // Korean, "What the Church teaches" and the lede still English, each marked as such; one
    // part from before the marks takes the page's.
    mockSite.pages.set("/items/sacrament/baptism", {
      ...sacrament(
        "baptism",
        "세례성사",
        "Baptism is the basis of the whole Christian life.",
        { requested: "ko", shown: "ko", machineTranslated: false },
        "en",
      ),
      body: {
        lede: "The gateway to the other sacraments.",
        ledeLang: "en",
        sections: [
          {
            id: "theologicalOverview",
            heading: "What the Church teaches",
            headingLang: "en",
            lang: "en",
            content: {
              kind: "blocks",
              blocks: [{ kind: "text", text: "Baptism is the basis of the whole Christian life." }],
            },
          },
          {
            id: "effects",
            heading: "효과",
            headingLang: "ko",
            lang: "ko",
            content: { kind: "list", items: ["원죄의 용서"] },
          },
          {
            id: "preparation",
            heading: "준비",
            headingLang: "ko",
            content: { kind: "list", items: ["교리 교육"] },
          },
        ],
      },
    });
    await openAt("/sacraments/baptism");
    await screen.findByTestId("received-baptism");
    const voice = new Map(readIn(screen.root).map(({ name, language }) => [name, language]));
    expect(String(voice.get("Baptism is the basis of the whole Christian life."))).toMatch(/^en/);
    expect(String(voice.get("The gateway to the other sacraments."))).toMatch(/^en/);
    // In the reader's own voice: the translated part, and the unmarked one, as the page says.
    expect([voice.has("원죄의 용서"), voice.get("원죄의 용서")]).toEqual([true, undefined]);
    expect([voice.has("교리 교육"), voice.get("교리 교육")]).toEqual([true, undefined]);
    expect([voice.has("세례성사"), voice.get("세례성사")]).toEqual([true, undefined]);
  });
});

describe("one of the six, added and removed", () => {
  it("one press adds it: the plus becomes a check, the account has it, and it is said", async () => {
    await openAt("/sacraments/reconciliation");
    quiet();
    await press("received-reconciliation");
    await settle();
    expect(recorded()).toEqual(["reconciliation"]);
    // Stored as the website stores it; shown as First Confession.
    expect(mockServer.items[0]!.title).toBe("First Reconciliation");
    const control = box("reconciliation");
    expect(stands(control)).toMatchObject({ checked: true });
    expect(drawnIcon(control)).toBe("check");
    expect(control.props.accessibilityLabel).toBe("First Confession");
    expect(control.props.accessibilityHint).toBe(RECEIVED_HINT);
    expect(said()).toEqual(["Added to your sacraments: First Confession."]);
    // The screen reader stays on the box.
    expect(landedOn()).toBeUndefined();
  });

  it("taking it away asks first; Cancel leaves it, Remove takes it from the account and says so", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await openAt("/sacraments/baptism");
    await waitFor(() => expect(stands(box("baptism"))).toMatchObject({ checked: true }));
    quiet();
    await press("received-baptism");
    expect(question()).toEqual({
      title: "Remove “Baptism” from your sacraments?",
      body: "",
      buttons: [
        ["Cancel", "cancel"],
        ["Remove", "destructive"],
      ],
    });
    await answer("Cancel");
    await settle();
    expect(recorded()).toEqual(["baptism"]);
    await press("received-baptism");
    await answer("Remove");
    await settle();
    expect(recorded()).toEqual([]);
    expect(stands(box("baptism"))).toMatchObject({ checked: false });
    expect(drawnIcon(box("baptism"))).toBe("plus");
    expect(said()).toEqual(["Removed from your sacraments: Baptism."]);
  });

  it("without the internet it waits on this phone, the box is on, and it goes by itself", async () => {
    await openAt("/sacraments/matrimony");
    quiet();
    mockServer.down = OFFLINE;
    await press("received-matrimony");
    await settle();
    expect(said()).toEqual([`Added to your sacraments: Matrimony. ${SAVED}`]);
    expect(stands(box("matrimony"))).toMatchObject({ checked: true });
    expect(recorded()).toEqual([]);
    mockServer.down = null;
    await internet(true);
    await settle(3000);
    expect(recorded()).toEqual(["matrimony"]);
    expect(stands(box("matrimony"))).toMatchObject({ checked: true });
  });

  it("held for the Terms & Conditions: they open; accepted, it is added without another press", async () => {
    const app = await openAt("/sacraments/confirmation");
    quiet();
    mockServer.agreed = false;
    await press("received-confirmation");
    await settle(3000);
    await waitFor(() => expect(app.getPathname()).toBe("/account/agreement"));
    expect(said()).toContain(en("milestones.held"));
    await fireEvent.press(await screen.findByTestId("check-agreement"));
    await fireEvent.press(screen.getByTestId("agreement-submit"));
    await waitFor(() => expect(app.getPathname()).toBe("/sacraments/confirmation"));
    await settle(2000);
    await settle(2000);
    expect(recorded()).toEqual(["confirmation"]);
    expect(said()).toContain("Added to your sacraments: Confirmation.");
    // Back on the box that was pressed, which says it is added.
    expect(landedOn()).toBe("received-confirmation");
    expect(stands(box("confirmation"))).toMatchObject({ checked: true });
  });

  it("while it goes, the box is busy, and a second press does nothing", async () => {
    await openAt("/sacraments/baptism");
    quiet();
    let arrive: () => void = () => undefined;
    mockServer.wait = (method) =>
      method === "POST" ? new Promise<void>((go) => (arrive = go)) : undefined;
    await press("received-baptism");
    expect(stands(box("baptism"))).toMatchObject({ busy: true });
    await press("received-baptism");
    await act(async () => arrive());
    await settle();
    expect(mockServer.asked.filter((a) => a === "POST /me/milestones")).toHaveLength(1);
    expect(stands(box("baptism"))).toMatchObject({ checked: true });
  });
});

describe("Holy Orders: one of the three orders", () => {
  const orders = () => within(screen.getByTestId("orders-sheet"));

  it("the box opens the three orders as one choice; chosen, it reads Change Ordination and says the order", async () => {
    await openAt("/sacraments/holy-orders");
    quiet();
    await press("received-holy-orders");
    await settle();
    const sheet = screen.getByTestId("orders-sheet");
    expect(sheet.props.accessibilityViewIsModal).toBe(true);
    expect(orders().getByRole("header", { name: "Holy Orders" })).toBeTruthy();
    expect(orders().getByText("Which order did you receive?")).toBeTruthy();
    const group = orders().getByLabelText("Which order did you receive?");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    const choices = choicesIn(orders());
    expect(choices.map((c) => [c.props.accessibilityLabel, stands(c).selected])).toEqual([
      ["Deacon", false],
      ["Priest", false],
      ["Bishop", false],
    ]);
    // Nothing to remove yet.
    expect(orders().queryByTestId("orders-remove")).toBeNull();

    await press("orders-priest");
    await settle();
    expect(screen.queryByTestId("orders-sheet")).toBeNull();
    expect(recorded()).toEqual(["holy-orders-priest"]);
    expect(mockServer.items[0]!.title).toBe("Holy Orders (Priest)");
    const control = box("holy-orders");
    // Named as drawn; the order is its value.
    expect(control.props.accessibilityLabel).toBe("Change Ordination");
    expect(control.props.accessibilityValue).toEqual({ text: "Priest" });
    expect(control.props.accessibilityHint).toBe(en("sacraments.orders.changeHint"));
    expect(drawnIcon(control)).toBe("check");
    expect(within(control).getByText("Change Ordination")).toBeTruthy();
    // Back on the box as the sheet closes, then what happened.
    expect(landedOn()).toBe("received-holy-orders");
    expect(said()).toEqual(["Added to your sacraments: Holy Orders: Priest."]);
  });

  it("r4 sac (Pixel F5), Android: TalkBack starts on the sheet's title, a heading, by itself, and nothing moves it (round 3); each order says one state, checked", async () => {
    mockServer.add("sacrament", "holy-orders-priest", "Holy Orders (Priest)");
    await onDevice({ os: "android", width: 411, height: 914 }, async () => {
      await openAt("/sacraments/holy-orders");
      await waitFor(() =>
        expect(box("holy-orders").props.accessibilityLabel).toBe("Change Ordination, Priest"),
      );
      quiet();
      await press("received-holy-orders");
      await settle();
      // The window's first text, TalkBack's title for the window, is a word joiner it does not
      // hear; so TalkBack starts on the first stop that does not say it, the title, a heading
      // (round 3). With the title as the window's (round 2), it passed over the heading and
      // started on Close; moved to the title after that, it was cut off at faster speech.
      const sheet = screen.getByTestId("orders-sheet");
      const heading = screen.getByTestId("orders-sheet-heading");
      const all = { includeHiddenElements: true } as const;
      const [first] = within(sheet).getAllByText(/./, all);
      // Where TalkBack starts (support/reader.ts, talkBackStartIn): the first stop that does not
      // say the window's title, its first text.
      const stops = readIn(sheet).map((stop) => stop.name);
      expect(stops.find((name) => name !== first!.props.children)).toBe("Holy Orders");
      expect(stops.slice(0, 3)).toEqual(["Holy Orders", "Close", "Which order did you receive?"]);
      expect(first).toBe(screen.getByTestId("orders-sheet-window-title", all));
      expect(first!.props.children).toBe("\u2060");
      expect([heading.props.accessibilityRole, heading.props.children]).toEqual([
        "header",
        "Holy Orders",
      ]);
      await act(async () => {
        (windowOf(sheet).props.onShow as (() => void) | undefined)?.();
      });
      await settle(3000);
      expect(heardAll().filter((h) => h.startsWith("focus:"))).toEqual([]);
      // "checked. Priest. Radio button", no "selected." besides.
      const state = (id: string) => {
        const given = screen.getByTestId(id).props.accessibilityState as Record<string, unknown>;
        return [given.checked, given.selected];
      };
      expect(["orders-deacon", "orders-priest", "orders-bishop"].map(state)).toEqual([
        [false, undefined],
        [true, undefined],
        [false, undefined],
      ]);
    });
  });

  it("the highest order wins; another order takes the place of the one before, and Remove asks first", async () => {
    mockServer.add("sacrament", "holy-orders-deacon", "Holy Orders (Deacon)");
    mockServer.add("sacrament", "holy-orders-priest", "Holy Orders (Priest)");
    await openAt("/sacraments/holy-orders");
    await waitFor(() =>
      expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Priest" }),
    );
    await press("received-holy-orders");
    await settle();
    expect(choicesIn(orders()).map((c) => stands(c).selected)).toEqual([false, true, false]);
    quiet();
    await press("orders-bishop");
    await settle();
    // Recorded first, then the others go.
    expect(recorded()).toEqual(["holy-orders-bishop"]);
    expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Bishop" });
    expect(said()).toEqual(["Ordination changed: Bishop."]);

    // The same order again: nothing changes.
    await press("received-holy-orders");
    await settle();
    quiet();
    await press("orders-bishop");
    await settle();
    expect(mockServer.asked.filter((a) => a.startsWith("POST"))).toHaveLength(1);
    expect(said()).toEqual([]);

    await press("received-holy-orders");
    await settle();
    quiet();
    await press("orders-remove");
    expect(question().title).toBe("Remove “Holy Orders: Bishop” from your sacraments?");
    await answer("Remove");
    await settle();
    expect(recorded()).toEqual([]);
    const control = box("holy-orders");
    expect(control.props.accessibilityLabel).toBe("Holy Orders");
    expect(control.props.accessibilityValue?.text).toBeUndefined();
    expect(drawnIcon(control)).toBe("plus");
    expect(said()).toEqual(["Removed from your sacraments: Holy Orders: Bishop."]);
  });

  it("1.4's Holy Orders without its order: Change Ordination, no order chosen; an order takes its place", async () => {
    mockServer.add("sacrament", "holy-orders", "Holy Orders");
    await openAt("/sacraments/holy-orders");
    await waitFor(() =>
      expect(box("holy-orders").props.accessibilityLabel).toBe("Change Ordination"),
    );
    expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Holy Orders" });
    await press("received-holy-orders");
    await settle();
    expect(choicesIn(orders()).map((c) => stands(c).selected)).toEqual([false, false, false]);
    quiet();
    await press("orders-deacon");
    await settle();
    expect(recorded()).toEqual(["holy-orders-deacon"]);
    expect(said()).toEqual(["Ordination changed: Deacon."]);
  });

  it.each([
    ["es", "Orden sagrado", "Diácono", "Orden sacerdotal"],
    ["pl", "Sakrament święceń", "Diakon", "Kapłaństwo"],
  ] as const)(
    "in “%s” it has one name, the one its orders begin with (“%s”): the box, the sheet, what is said",
    async (locale, name, deacon, sacramentsTitle) => {
      await act(async () => useSettings.setState({ locale }));
      await openAt("/sacraments/holy-orders");
      const control = await screen.findByTestId("received-holy-orders");
      // Named as drawn (Voice Control): never “Priesthood” for a deacon to press.
      expect(control.props.accessibilityLabel).toBe(name);
      expect(within(control).getByText(name)).toBeTruthy();
      quiet();
      await press("received-holy-orders");
      await settle();
      expect(orders().getByRole("header", { name })).toBeTruthy();
      await press("orders-deacon");
      await settle();
      expect(said()).toEqual([
        translate(locale, "sacraments.said.added", { title: `${name}: ${deacon}` }),
      ]);
      expect(box("holy-orders").props.accessibilityValue).toEqual({ text: deacon });
      // The Sacraments page keeps its own title for it, as the owner asked.
      expect(translate(locale, SACRAMENT_CARDS.HOLY_ORDERS.title)).toBe(sacramentsTitle);
    },
  );

  it("1.4's Holy Orders without its order is called by that one name too, on the box, in Saved and in Profile", async () => {
    mockServer.add("sacrament", "holy-orders", "Holy Orders");
    await act(async () => useSettings.setState({ locale: "es" }));
    await openAt("/sacraments/holy-orders");
    await waitFor(() =>
      expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Orden sagrado" }),
    );
    expect(box("holy-orders").props.accessibilityLabel).toBe("Cambiar ordenación");
    await act(async () => router.push("/saved/sacraments"));
    await settle();
    expect(screen.getByTestId("sacrament-tile-deacon").props.accessibilityLabel).toBe(
      "Orden sagrado",
    );
    await act(async () => router.navigate("/profile"));
    await settle();
    expect(screen.getByTestId("profile-sacraments").props.accessibilityLabel).toBe(
      translate("es", "profile.sacraments.spoken", { list: "Orden sagrado" }),
    );
  });

  it("a website from before 1.5 refuses the order: it is said, and the Holy Orders recorded before stays", async () => {
    mockServer.before15 = true;
    mockServer.add("sacrament", "holy-orders", "Holy Orders");
    await openAt("/sacraments/holy-orders");
    await waitFor(() =>
      expect(box("holy-orders").props.accessibilityLabel).toBe("Change Ordination"),
    );
    await press("received-holy-orders");
    await settle();
    quiet();
    await press("orders-priest");
    await settle();
    expect(said()).toEqual([en("milestones.recordFailed")]);
    expect(recorded()).toEqual(["holy-orders"]);
    // Still the Holy Orders of before: the refused order is not received.
    expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Holy Orders" });
  });

  it("without the internet the order waits here, and the one before goes once it is online", async () => {
    mockServer.add("sacrament", "holy-orders-deacon", "Holy Orders (Deacon)");
    await openAt("/sacraments/holy-orders");
    await waitFor(() =>
      expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Deacon" }),
    );
    await press("received-holy-orders");
    await settle();
    quiet();
    mockServer.down = OFFLINE;
    await press("orders-priest");
    await settle();
    // The new order stands here at once; the one before could not be removed yet.
    expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Priest" });
    expect(said()).toEqual([
      `Ordination changed: Priest. ${SAVED} ${en("noAnswer.nothingChanged")}`,
    ]);
    mockServer.down = null;
    await internet(true);
    await settle(3000);
    expect(recorded()).toEqual(["holy-orders-deacon", "holy-orders-priest"]);
    // The highest wins wherever both stand (the website too), until the deacon is removed.
    expect(box("holy-orders").props.accessibilityValue).toEqual({ text: "Priest" });
  });
});

/** A page as the app's pages are: the screen reader is put on its heading as it opens. */
function Page({ name }: { name: string }) {
  const heading = useRef<ViewRef>(null);
  useEffect(() => focusScreenReaderOn(heading, 450), []);
  return (
    <View ref={heading} accessible accessibilityRole="header" testID={`${name}-page`}>
      <RNText>{name}</RNText>
    </View>
  );
}

describe("nobody logged in", () => {
  it("the box opens a sheet to log in or create an account; Log in opens its page", async () => {
    await act(async () => useAccount.setState({ user: null }));
    const app = await renderRouter(
      {
        index: () => <SacramentBox sacrament="BAPTISM" />,
        "account/sign-in": () => <Page name="sign-in" />,
        "account/sign-up": () => <Page name="sign-up" />,
      },
      { initialUrl: "/" },
    );
    quiet();
    await press("received-baptism");
    await settle();
    const sheet = within(screen.getByTestId("sacraments-sign-in"));
    expect(sheet.getByRole("header", { name: "Your sacraments" })).toBeTruthy();
    expect(sheet.getByText(en("sacraments.signIn"))).toBeTruthy();
    expect(sheet.getByRole("button", { name: "Create account" })).toBeTruthy();
    // Nothing was sent.
    expect(mockServer.asked.filter((a) => a.startsWith("POST"))).toEqual([]);
    await press("sacraments-sign-in-login");
    await settle();
    await waitFor(() => expect(app.getPathname()).toBe("/account/sign-in"));
    await settle();
    // The page that opened has the screen reader; it is not put back on the box behind it.
    expect(landedOn()).toBe("sign-in-page");
  });
});

describe("Saved › Sacraments", () => {
  /** Saved › Sacraments, as its card on Saved opens it. */
  async function openSaved() {
    const app = await openAt("/my-content");
    await act(async () => router.push("/saved/sacraments"));
    await settle();
    quiet();
    return app;
  }
  const tiles = () =>
    screen.queryAllByTestId(/^sacrament-tile-/).map((t) => t.props.testID as string);

  it("the sacraments received as the owner's medallions, their names under them, in the Catechism's order", async () => {
    mockServer.add("sacrament", "matrimony", "Matrimony");
    mockServer.add("spiritual", "pilgrimage", "Pilgrimage");
    mockServer.add("sacrament", "holy-orders-priest", "Holy Orders (Priest)");
    mockServer.add("sacrament", "reconciliation", "First Reconciliation");
    mockServer.add("sacrament", "holy-orders", "Holy Orders");
    mockServer.add("sacrament", "baptism", "Baptism");
    // A sacrament page saved as a favorite is not a sacrament received.
    await act(async () =>
      useFavorites.setState({
        items: [
          {
            id: "c-confirmation",
            type: "sacrament",
            slug: "confirmation",
            title: "Confirmation",
            savedAt: "2026-12-01",
          },
        ],
      }),
    );
    await openSaved();
    expect(screen.getByRole("header", { name: "Sacraments" })).toBeTruthy();
    expect(tiles()).toEqual([
      "sacrament-tile-baptism",
      "sacrament-tile-confession",
      "sacrament-tile-priest",
      "sacrament-tile-matrimony",
    ]);
    const baptism = screen.getByTestId("sacrament-tile-baptism");
    // One stop each: a button named as its caption, what it does in its hint.
    expect(baptism.props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Baptism",
      accessibilityHint: "Shows what the Church teaches about it.",
    });
    expect(tiles().map((id) => screen.getByTestId(id).props.accessibilityLabel as string)).toEqual([
      "Baptism",
      "First Confession",
      "Holy Orders: Priest",
      "Matrimony",
    ]);
    // The medallion is the picture only: 96 points, never a stop of its own.
    const [medallion] = partsIn(baptism, Image);
    expect(medallion).toMatchObject({
      source: SACRAMENT_ICONS.baptism.large,
      accessible: false,
      importantForAccessibility: "no-hide-descendants",
    });
    expect(StyleSheet.flatten(medallion!.style as object)).toMatchObject({ width: 96, height: 96 });
    expect(within(baptism).getByText("Baptism")).toBeTruthy();
    // Centred in rows.
    expect(StyleSheet.flatten(screen.getByTestId("sacrament-tiles").props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
    });
    expect(screen.queryByTestId(/^favorite-/)).toBeNull();
    expect(useFavorites.getState().items).toHaveLength(1);
  });

  it("r4 sac (iPhone F2 / Pixel F9): at the largest text size the captions are one size and the tiles one width, as wide as the widest broken word needs", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "reconciliation", "First Reconciliation");
    mockServer.add("sacrament", "matrimony", "Matrimony");
    await onDevice({ os: "ios", width: 375, height: 812, fontScale: 3.1 }, async () => {
      await openSaved();
      // The row as the phone lays it out: 375 points wide, its margins inside it.
      await act(async () => {
        const list = screen.getByTestId("sacrament-tiles");
        (list.props.onLayout as ((e: unknown) => void) | undefined)?.({
          nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 600 } },
        });
      });
      const TILES = [
        ["baptism", "Baptism"],
        ["confession", "First Confession"],
        ["matrimony", "Matrimony"],
      ] as const;
      const caption = (icon: string, name: string) =>
        within(screen.getByTestId(`sacrament-tile-${icon}`)).getByText(name);
      // As the engine lays them out at 2.6 times, 128 points wide: each has a word cut.
      const LINES: Record<string, { text: string; width: number }[]> = {
        baptism: [
          { text: "Baptis", width: 128 },
          { text: "m", width: 25 },
        ],
        confession: [
          { text: "First ", width: 80 },
          { text: "Confessio", width: 128 },
          { text: "n", width: 20 },
        ],
        matrimony: [
          { text: "Matrimon", width: 128 },
          { text: "y", width: 18 },
        ],
      };
      for (const [icon, name] of TILES) {
        await act(async () => {
          (caption(icon, name).props.onTextLayout as (e: unknown) => void)({
            nativeEvent: { lines: LINES[icon] },
          });
        });
      }
      await settle();
      const sizes = TILES.map(
        ([icon, name]) => StyleSheet.flatten(caption(icon, name).props.style).fontSize,
      );
      expect(new Set(sizes).size).toBe(1);
      const widths = TILES.map(
        ([icon]) =>
          StyleSheet.flatten(
            (screen.getByTestId(`sacrament-tile-${icon}`).parent as Shown).props.style,
          ).width as number,
      );
      expect(new Set(widths).size).toBe(1);
      expect(widths[0]).toBeGreaterThan(CAPTION_WIDTH);
      expect(widths[0]).toBeLessThanOrEqual(375 - 32);
    });
  });

  it("r4 sac (Pixel F9, heard and seen on the Pixel): laid out before the row is measured, as the phone does, the tiles widen until no word is cut", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "reconciliation", "First Reconciliation");
    mockServer.add("sacrament", "matrimony", "Matrimony");
    await onDevice({ os: "android", width: 411, height: 914, fontScale: 2 }, async () => {
      await openSaved();
      const TILES = [
        ["baptism", "Baptism"],
        ["confession", "First Confession"],
        ["matrimony", "Matrimony"],
      ] as const;
      const caption = (icon: string, name: string) =>
        within(screen.getByTestId(`sacrament-tile-${icon}`)).getByText(name);
      const tileWidth = (icon: string) =>
        StyleSheet.flatten(
          (screen.getByTestId(`sacrament-tile-${icon}`).parent as Shown).props.style,
        ).width as number;
      // The engine at twice the size: 16 points a letter, 8 a space; whole words on each line, a
      // word wider than the line cut into pieces as wide as it can be.
      const laidOut = (name: string, width: number, factor: number) => {
        const letter = 16 * factor;
        const lines: { text: string; width: number }[] = [];
        let line = "";
        const put = (text: string) => lines.push({ text, width: text.trimEnd().length * letter });
        for (const word of name.split(" ")) {
          const joined = line ? `${line} ${word}` : word;
          if (joined.length * letter <= width) {
            line = joined;
            continue;
          }
          if (line) put(`${line} `);
          let rest = word;
          const most = Math.max(1, Math.floor(width / letter));
          while (rest.length > most) {
            put(rest.slice(0, most));
            rest = rest.slice(most);
          }
          line = rest;
        }
        put(line);
        return lines;
      };
      const cut = (lines: { text: string }[]) =>
        lines.some((l, i) => i + 1 < lines.length && !/\s$/u.test(l.text));
      // The engine tells of a text when it lays it out: once, and again only when it is drawn
      // anew (another width, or another size).
      const told = new Map<string, unknown>();
      const tell = async () => {
        const said: boolean[] = [];
        for (const [icon, name] of TILES) {
          const text = caption(icon, name);
          if (told.get(icon) === text) continue;
          told.set(icon, text);
          const size = (StyleSheet.flatten(text.props.style).fontSize as number | undefined) ?? 15;
          const lines = laidOut(name, tileWidth(icon), size / 15);
          said.push(cut(lines));
          await act(async () => {
            (text.props.onTextLayout as (e: unknown) => void)({ nativeEvent: { lines } });
          });
        }
        return said;
      };
      // First the captions, at 128 points: Confession and Matrimony are cut.
      expect(TILES.map(([icon]) => tileWidth(icon))).toEqual([128, 128, 128]);
      expect(await tell()).toEqual([false, true, true]);
      // Then the row: 411 points wide, its margins inside it.
      await act(async () => {
        (screen.getByTestId("sacrament-tiles").props.onLayout as (e: unknown) => void)({
          nativeEvent: { layout: { x: 0, y: 0, width: 411, height: 600 } },
        });
      });
      await settle();
      for (let round = 0; round < 12; round++) {
        const said = await tell();
        if (!said.length) break;
        await settle();
      }
      const widths = TILES.map(([icon]) => tileWidth(icon));
      expect(new Set(widths).size).toBe(1);
      expect(widths[0]).toBeGreaterThanOrEqual(10 * 16);
      expect(widths[0]).toBeLessThanOrEqual(411 - 32);
      const sizes = TILES.map(
        ([icon, name]) => StyleSheet.flatten(caption(icon, name).props.style).fontSize,
      );
      expect(new Set(sizes).size).toBe(1);
      for (const [icon, name] of TILES) {
        expect(cut(laidOut(name, tileWidth(icon), 1))).toBe(false);
      }
    });
  });

  it("r4 sac, round 3: a word too wide even for the whole row draws every caption smaller together, at one size, with no word cut at it", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "reconciliation", "First Reconciliation");
    mockServer.add("sacrament", "matrimony", "Matrimony");
    await onDevice({ os: "ios", width: 375, height: 812, fontScale: 3.571 }, async () => {
      await openSaved();
      const TILES = [
        ["baptism", "Baptism"],
        ["confession", "First Confession"],
        ["matrimony", "Matrimony"],
      ] as const;
      const caption = (icon: string, name: string) =>
        within(screen.getByTestId(`sacrament-tile-${icon}`)).getByText(name);
      const tileWidth = (icon: string) =>
        StyleSheet.flatten(
          (screen.getByTestId(`sacrament-tile-${icon}`).parent as Shown).props.style,
        ).width as number;
      const sizeOf = (icon: string, name: string) =>
        StyleSheet.flatten(caption(icon, name).props.style).fontSize as number | undefined;
      // The engine at the largest size, in a face wider than Inter: 40 points a letter at the
      // caption's usual size, so "Confession" (400) is wider than the whole row (343). Whole words
      // on each line; a word wider than the line cut into pieces as wide as it can be.
      const laidOut = (name: string, width: number, factor: number) => {
        const letter = 40 * factor;
        const lines: { text: string; width: number }[] = [];
        let line = "";
        const put = (text: string) => lines.push({ text, width: text.trimEnd().length * letter });
        for (const word of name.split(" ")) {
          const joined = line ? `${line} ${word}` : word;
          if (joined.length * letter <= width) {
            line = joined;
            continue;
          }
          if (line) put(`${line} `);
          let rest = word;
          const most = Math.max(1, Math.floor(width / letter));
          while (rest.length > most) {
            put(rest.slice(0, most));
            rest = rest.slice(most);
          }
          line = rest;
        }
        put(line);
        return lines;
      };
      const cut = (lines: { text: string }[]) =>
        lines.some((l, i) => i + 1 < lines.length && !/\s$/u.test(l.text));
      const ROOM = 375 - 32;
      expect(cut(laidOut("First Confession", ROOM, 1))).toBe(true);
      // The row, 375 points wide with its margins inside it; then the engine tells of each caption
      // as it lays it out, once, and again only when it is drawn anew.
      await act(async () => {
        (screen.getByTestId("sacrament-tiles").props.onLayout as (e: unknown) => void)({
          nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 600 } },
        });
      });
      await settle();
      const told = new Map<string, unknown>();
      for (let round = 0; round < 40; round++) {
        let any = false;
        for (const [icon, name] of TILES) {
          const text = caption(icon, name);
          if (told.get(icon) === text) continue;
          told.set(icon, text);
          any = true;
          const lines = laidOut(name, tileWidth(icon), (sizeOf(icon, name) ?? 15) / 15);
          await act(async () => {
            (text.props.onTextLayout as (e: unknown) => void)({ nativeEvent: { lines } });
          });
        }
        if (!any) break;
        await settle();
      }
      // Every tile the whole row wide, every caption one smaller size: captionSize's, its line
      // with it, never under the floor.
      expect(TILES.map(([icon]) => tileWidth(icon))).toEqual([ROOM, ROOM, ROOM]);
      const sizes = TILES.map(([icon, name]) => sizeOf(icon, name));
      expect(new Set(sizes).size).toBe(1);
      const size = sizes[0]!;
      expect(size).toBeLessThan(15);
      expect(size).toBeGreaterThanOrEqual(15 * captionFloor(3.571));
      for (const [icon, name] of TILES) {
        expect(StyleSheet.flatten(caption(icon, name).props.style)).toMatchObject(
          captionSize(size / 15),
        );
        // And at that size no word is cut.
        expect([name, cut(laidOut(name, tileWidth(icon), size / 15))]).toEqual([name, false]);
      }
    });
  });

  it("a medallion opens the gold-rimmed card: its name for the screen reader, the teaching; the X first in the swipe order", () =>
    // At the ordinary text size, where the card is the website's small dialog (round 5: it grows
    // only above it).
    onDevice({ width: 390, height: 844, fontScale: 1 }, async () => {
      mockServer.add("sacrament", "baptism", "Baptism");
      await openSaved();
      await press("sacrament-tile-baptism");
      await settle();
      const card = screen.getByTestId("sacrament-card");
      expect(card.props.accessibilityViewIsModal).toBe(true);
      expect(StyleSheet.flatten(card.props.style)).toMatchObject({
        borderColor: "#B68D40",
        borderWidth: 1.5,
        maxWidth: 340,
      });
      // VoiceOver starts on its heading, the sacrament's name (TalkBack says the name as the
      // window's title, then starts on the X: sacrament-card-fade.test.tsx).
      expect(landedOn()).toBe("sacrament-card-heading");
      const heading = screen.getByTestId("sacrament-card-heading");
      expect(heading.props).toMatchObject({
        accessibilityRole: "header",
        accessibilityLabel: "Baptism",
      });
      // Only the description: no other part of the page.
      expect(within(card).getByText(TEACHES("Baptism"))).toBeTruthy();
      expect(within(card).queryByText("Grace")).toBeNull();
      expect(within(card).queryByTestId("sacrament-card-machine")).toBeNull();
      // The X at the top left. r4 sac (iPhone F5): first in the swipe order, as iOS orders by
      // place (React Native 0.88 has no working order of its own), before the heading where
      // VoiceOver starts.
      const close = within(card).getByRole("button", { name: "Close" });
      expect(StyleSheet.flatten(close.props.style)).toMatchObject({
        position: "absolute",
        top: 0,
        left: 0,
      });
      expect(drawnIcon(close)).toBe("close");
      const stops = within(card)
        .getAllByLabelText(/./)
        .filter((n) => n.props.accessible !== false)
        .map((n) => n.props.testID as string | undefined);
      expect(stops).toEqual(["sacrament-card-close", "sacrament-card-heading"]);
      // r4 sac (Pixel F1): the window's first text is the name, never drawn and no stop of its own
      // (TalkBack says it as the window's title; it said the whole teaching).
      const name = within(heading).getByTestId("sacrament-card-title", {
        includeHiddenElements: true,
      });
      expect(name.props).toMatchObject({
        children: "Baptism",
        accessible: false,
        importantForAccessibility: "no",
        accessibilityElementsHidden: true,
        numberOfLines: 1,
      });
      // Never seen: opacity 0 (TalkBack says it as the window's title all the same, heard on the
      // Pixel; a "transparent" text colour Android draws black).
      expect(StyleSheet.flatten(name.props.style)).toMatchObject({ opacity: 0 });
      expect(within(card).queryAllByText("Baptism")).toEqual([]);
      // Closed, the screen reader is back on the medallion.
      await press("sacrament-card-close");
      await settle();
      expect(screen.queryByTestId("sacrament-card")).toBeNull();
      expect(landedOn()).toBe("sacrament-tile-baptism");
    }));

  it("the card closes with a tap outside it, the screen reader's escape and Android's Back", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    const ways: [string, () => Promise<void>][] = [
      [
        "outside",
        // Not for the screen reader (it has Close and its escape): the eye's and the finger's.
        () =>
          act(async () => {
            fireEvent.press(
              screen.getByTestId("sacrament-card-outside", { includeHiddenElements: true }),
            );
          }),
      ],
      [
        "escape",
        () =>
          act(async () => {
            (screen.getByTestId("sacrament-card").props.onAccessibilityEscape as () => void)();
          }),
      ],
      [
        "back",
        () =>
          act(async () => {
            (windowOf(screen.getByTestId("sacrament-card")).props.onRequestClose as () => void)();
          }),
      ],
    ];
    for (const [way, close] of ways) {
      await press("sacrament-tile-baptism");
      await settle();
      expect([way, screen.queryByTestId("sacrament-card") !== null]).toEqual([way, true]);
      await close();
      await settle();
      expect([way, screen.queryByTestId("sacrament-card")]).toEqual([way, null]);
      expect([way, landedOn()]).toEqual([way, "sacrament-tile-baptism"]);
    }
  });

  it.each([
    [false, "fade"],
    [true, "none"],
  ])("Reduce Motion %s: the card comes and goes by “%s”", async (still, animation) => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(still);
    mockServer.add("sacrament", "baptism", "Baptism");
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    expect(windowOf(screen.getByTestId("sacrament-card")).props.animationType).toBe(animation);
  });

  it("a machine translation says so; a text not yet translated is read in its own language", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "matrimony", "Matrimony");
    await act(async () => useSettings.setState({ locale: "es" }));
    mockSite.pages.set(
      "/items/sacrament/baptism",
      sacrament("baptism", "Bautismo", "El Bautismo es el fundamento.", {
        requested: "es",
        shown: "es",
        machineTranslated: true,
      }),
    );
    mockSite.pages.set(
      "/items/sacrament/matrimony",
      sacrament("matrimony", "Matrimonio", "Matrimony is a covenant.", {
        requested: "es",
        shown: "en",
        machineTranslated: false,
      }),
    );
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    expect(screen.getByTestId("sacrament-card-heading").props.accessibilityLabel).toBe("Bautismo");
    expect(screen.getByTestId("sacrament-card-machine")).toHaveTextContent(
      translate("es", "item.machineTranslated"),
    );
    await press("sacrament-card-close");
    await settle();
    await press("sacrament-tile-matrimony");
    await settle();
    const text = screen.getByText("Matrimony is a covenant.");
    expect(String(text.props.accessibilityLanguage)).toMatch(/^en/);
    expect(screen.queryByTestId("sacrament-card-machine")).toBeNull();
  });

  it("a teaching the website marks as still English is read in English, though the page says it is the reader's language; unmarked, as the page says (1.5)", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    mockServer.add("sacrament", "matrimony", "Matrimony");
    await act(async () => useSettings.setState({ locale: "ko" }));
    const korean = { requested: "ko", shown: "ko", machineTranslated: false };
    // As the website answers in nine languages: the title is translated, so the whole page is
    // said to be Korean, while "What the Church teaches" is still the English it was written in.
    mockSite.pages.set(
      "/items/sacrament/baptism",
      sacrament(
        "baptism",
        "세례성사",
        "Baptism is the basis of the whole Christian life.",
        korean,
        "en",
      ),
    );
    mockSite.pages.set(
      "/items/sacrament/confirmation",
      sacrament("confirmation", "견진성사", "견진성사는 세례의 은총을 완성합니다.", korean, "ko"),
    );
    // A website from before 1.5 names no part's language: the page's, as before.
    mockSite.pages.set(
      "/items/sacrament/matrimony",
      sacrament("matrimony", "혼인성사", "혼인은 계약입니다.", korean),
    );
    await openSaved();
    const voiceOf = async (tile: string, text: string) => {
      await press(`sacrament-tile-${tile}`);
      await settle();
      const voice = screen.getByText(text).props.accessibilityLanguage as string | undefined;
      expect([tile, screen.queryByTestId("sacrament-card-machine")]).toEqual([tile, null]);
      await press("sacrament-card-close");
      await settle();
      return voice;
    };
    expect(await voiceOf("baptism", "Baptism is the basis of the whole Christian life.")).toMatch(
      /^en/,
    );
    expect(await voiceOf("confirmation", "견진성사는 세례의 은총을 완성합니다.")).toBeUndefined();
    expect(await voiceOf("matrimony", "혼인은 계약입니다.")).toBeUndefined();
  });

  it("the machine note is for a teaching a machine put into the reader's language, not for one still in English (1.5)", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "matrimony", "Matrimony");
    await act(async () => useSettings.setState({ locale: "es" }));
    const byMachine = { requested: "es", shown: "es", machineTranslated: true };
    // The title came from the machine; the teaching is still English.
    mockSite.pages.set(
      "/items/sacrament/baptism",
      sacrament(
        "baptism",
        "Bautismo",
        "Baptism is the basis of the whole Christian life.",
        byMachine,
        "en",
      ),
    );
    mockSite.pages.set(
      "/items/sacrament/matrimony",
      sacrament("matrimony", "Matrimonio", "El matrimonio es una alianza.", byMachine, "es"),
    );
    await openSaved();
    await press("sacrament-tile-baptism");
    await settle();
    const english = screen.getByText("Baptism is the basis of the whole Christian life.");
    expect(String(english.props.accessibilityLanguage)).toMatch(/^en/);
    expect(screen.queryByTestId("sacrament-card-machine")).toBeNull();
    await press("sacrament-card-close");
    await settle();
    await press("sacrament-tile-matrimony");
    await settle();
    expect(
      screen.getByText("El matrimonio es una alianza.").props.accessibilityLanguage,
    ).toBeUndefined();
    expect(screen.getByTestId("sacrament-card-machine")).toHaveTextContent(
      translate("es", "item.machineTranslated"),
    );
  });

  it("offline, the description kept on this phone shows; without one the card says it comes once online", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    await openSaved();
    // Opening the page keeps each description for reading offline.
    expect(mockSite.kept.has("/items/sacrament/baptism")).toBe(true);
    mockSite.kept.delete("/items/sacrament/confirmation");
    mockSite.offline = true;
    // The phone is offline (src/offline/network.ts): round 4, only then the offline words.
    await internet(false);
    await press("sacrament-tile-baptism");
    await settle();
    expect(screen.getByText(TEACHES("Baptism"))).toBeTruthy();
    await press("sacrament-card-close");
    await settle();
    await press("sacrament-tile-confirmation");
    await settle();
    expect(screen.getByTestId("sacrament-card-missing")).toHaveTextContent(
      en("saved.sacramentOffline"),
    );
    await internet(true);
  });

  it("no answer while the phone is online: the card says Via Fidei is not answering, never that it comes once online (round 4)", async () => {
    mockServer.add("sacrament", "confirmation", "Confirmation");
    await openSaved();
    mockSite.kept.delete("/items/sacrament/confirmation");
    mockSite.offline = true;
    await press("sacrament-tile-confirmation");
    await settle();
    const missing = screen.getByTestId("sacrament-card-missing");
    expect(missing).toHaveTextContent(en("noAnswer.tryAgain"));
    expect(missing).not.toHaveTextContent(en("saved.sacramentOffline"));
    // The phone goes offline meanwhile: the words of now, where they stand.
    await internet(false);
    expect(screen.getByTestId("sacrament-card-missing")).toHaveTextContent(
      en("saved.sacramentOffline"),
    );
    await internet(true);
  });

  it("with none received: No Sacraments, and how to add one", async () => {
    await openSaved();
    const empty = screen.getByTestId("sacraments-empty");
    expect(within(empty).getByLabelText("No Sacraments")).toBeTruthy();
    expect(within(empty).getByTestId("sacraments-how-to")).toHaveTextContent(
      "Add yours from each sacrament’s page in “Sacraments”.",
    );
    expect(tiles()).toEqual([]);
  });

  it("Saved counts the sacraments received, once the account has said which", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "holy-orders-deacon", "Holy Orders (Deacon)");
    mockServer.add("sacrament", "holy-orders-bishop", "Holy Orders (Bishop)");
    await openAt("/my-content");
    await settle();
    const card = screen.getByTestId("saved-sacraments");
    // Holy Orders once.
    expect(card.props.accessibilityValue?.text).toBe("2");
    expect(card.props.accessibilityHint).toBe("The sacraments you received.");
  });
});

describe.each(["ios", "android"] as const)(
  "Saved › Sacraments with what was saved, offline: one offline sentence (round 5, iPad F3), on %s",
  (os) => {
    const was = Platform.OS;
    beforeEach(() => Object.defineProperty(Platform, "OS", { value: os, configurable: true }));
    afterEach(async () => {
      await internet(true);
      await settle(3000);
      Object.defineProperty(Platform, "OS", { value: was, configurable: true });
    });
    const LINE = en("offline.line");
    const NO_ANSWER = en("noAnswer.showingSaved");
    const BACK = en("offline.backOnline");
    const hidden = { includeHiddenElements: true };
    const page = () => screen.getByTestId("screen-saved-sacraments", hidden);
    const lineHere = () =>
      within(page()).queryByTestId("offline-line", hidden)?.props.accessibilityLabel ?? null;
    const notice = () => within(page()).queryByTestId("load-problem", hidden);
    /** The app open on Saved, with Baptism received and known here. */
    async function onSaved() {
      mockServer.add("sacrament", "baptism", "Baptism");
      await renderRouter(routesOn(os), { initialUrl: "/" });
      await settle();
      await act(async () => router.navigate("/my-content"));
      await settle(2000);
    }

    it("opened offline: the medallions, and the line alone says it; nothing said on entering", async () => {
      await onSaved();
      mockServer.down = OFFLINE;
      mockSite.offline = true;
      await internet(false);
      await settle(OFFLINE_AFTER_MS + 3000);
      quiet();
      await act(async () => router.push("/saved/sacraments"));
      await settle(4000);
      expect(screen.getByTestId("sacrament-tile-baptism")).toBeTruthy();
      expect(lineHere()).toBe(LINE);
      // Not "You're offline. Showing what was saved on this device." under it, nor said.
      expect(notice()).toBeNull();
      expect(screen.queryByText(en("offline.showingSaved"), hidden)).toBeNull();
      expect(said()).toEqual([]);
    });

    it("Via Fidei silent, then offline, then back: one sentence each time; Try again while it can help", async () => {
      await onSaved();
      mockServer.down = OFFLINE;
      mockSite.offline = true;
      quiet();
      await act(async () => router.push("/saved/sacraments"));
      await settle(4000);
      expect(within(notice()!).getByText(NO_ANSWER)).toBeTruthy();
      expect(within(notice()!).getByTestId("load-retry")).toBeTruthy();
      expect(said()).toEqual([NO_ANSWER]);
      await internet(false);
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(notice()).toBeNull();
      expect(lineHere()).toBe(LINE);
      expect(said()).toEqual([NO_ANSWER, LINE]);
      // Back online, Via Fidei still silent: the notice and its Try again are back, not said again.
      await internet(true);
      await settle(OFFLINE_AFTER_MS + 3000);
      expect(within(notice()!).getByText(NO_ANSWER)).toBeTruthy();
      expect(within(notice()!).getByTestId("load-retry")).toBeTruthy();
      expect(said()).toEqual([NO_ANSWER, LINE, BACK]);
    });
  },
);

describe("Profile: the sacraments under the name", () => {
  const line = () => screen.queryByTestId("profile-sacraments");

  it("one centred line of medallions, the flame's size, one stop in words, under the name", async () => {
    mockServer.add("sacrament", "holy-orders-bishop", "Holy Orders (Bishop)");
    mockServer.add("sacrament", "confirmation", "Confirmation");
    mockServer.add("sacrament", "baptism", "Baptism");
    mockServer.add("sacrament", "first-communion", "First Holy Communion");
    await onDevice({ width: 390, height: 844, fontScale: 1 }, async () => {
      await openAt("/profile");
      await settle();
      await profileLine();
    });
  });

  it("with the largest text the medallions grow with it, up to twice", async () => {
    mockServer.add("sacrament", "baptism", "Baptism");
    await onDevice({ width: 390, height: 844, fontScale: 3.12 }, async () => {
      await openAt("/profile");
      await settle();
      const [medallion] = partsIn(line()!, Image);
      expect(StyleSheet.flatten(medallion!.style as object)).toMatchObject({
        width: 48,
        height: 48,
      });
      // Drawn from the large files, never blurred.
      expect(medallion!.source).toBe(SACRAMENT_ICONS.baptism.large);
    });
  });

  async function profileLine() {
    const drawn = line()!;
    expect(drawn.props).toMatchObject({
      accessible: true,
      accessibilityRole: "text",
      accessibilityLabel:
        "Sacraments: Baptism, Confirmation, First Holy Communion, Holy Orders: Bishop",
    });
    expect(StyleSheet.flatten(drawn.props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
    });
    const medallions = partsIn(drawn, Image);
    expect(medallions.map((m) => m.testID)).toEqual([
      "profile-sacrament-baptism",
      "profile-sacrament-confirmation",
      "profile-sacrament-eucharist",
      "profile-sacrament-bishop",
    ]);
    for (const m of medallions) {
      expect(m.accessible).toBe(false);
      expect(StyleSheet.flatten(m.style as object)).toMatchObject({ width: 24, height: 24 });
    }
    expect(medallions[0]!.source).toBe(SACRAMENT_ICONS.baptism.small);
    // Right under the name, in the hero, before the rows.
    const hero = screen.getByTestId("profile-hero");
    const order = within(hero)
      .getAllByTestId(/^profile-(name|sacraments)$/)
      .map((n) => n.props.testID);
    expect(order).toEqual(["profile-name", "profile-sacraments"]);
  }

  it("none received: nothing under the name; Profile asks the account again each time it is shown", async () => {
    await openAt("/profile");
    await settle();
    expect(line()).toBeNull();
    const asks = () => mockServer.asked.filter((a) => a === "GET /me/milestones").length;
    expect(asks()).toBeGreaterThan(0);
    // Away to a page that does not ask; meanwhile one is recorded elsewhere (the website).
    await act(async () => router.push("/profile/account"));
    await settle();
    const before = asks();
    mockServer.add("sacrament", "anointing", "Anointing of the Sick");
    await act(async () => router.back());
    await settle();
    expect(asks()).toBe(before + 1);
    expect(line()?.props.accessibilityLabel).toBe("Sacraments: Anointing of the Sick");
    expect(milestonesHere(useMilestones.getState())).toHaveLength(1);
  });
});

/**
 * 1.5 round 5 (lane r5-layout): the screen reader back on what opened a sheet or the card, on
 * Android too, every time (tablet F3); the app out of TalkBack's reach meanwhile, and only while a
 * screen reader is on (polish leftover 3); a key's Back stops TalkBack reading the closing sheet
 * (Pixel sac nit 1); and the card and the sheets centred on the page beside the rail or the
 * sidebar (iPad F4, tablet F6), the card wider at the accessibility text sizes (iPad F5).
 */
describe("round 5: back on the opener, and centred on the page", () => {
  const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
  afterEach(() => {
    reader.mockResolvedValue(false);
    (View.prototype as unknown as { measureInWindow: jest.Mock }).measureInWindow.mockReset();
  });
  const reach = () =>
    screen.getByTestId("app-in-reach", { includeHiddenElements: true }).props
      .importantForAccessibility as string;
  const focusMoves = () => heardAll().filter((h) => h.startsWith("focus:"));
  /**
   * Lets `ms` pass in 25 ms steps, noting how the app stood for TalkBack at each, and the last
   * place the screen reader was put on by then.
   */
  async function watch(ms: number): Promise<{ reach: string; on: string | undefined }[]> {
    const seen: { reach: string; on: string | undefined }[] = [];
    for (let left = ms; left > 0; left -= 25) {
      await act(async () => jest.advanceTimersByTimeAsync(25));
      seen.push({ reach: reach(), on: landedOn() });
    }
    return seen;
  }
  const tablet = { os: "android" as const, width: 1280, height: 800 };

  it.each([
    ["chosen", "orders-deacon", "Added to your sacraments: Holy Orders: Deacon."],
    ["removed", "orders-remove", "Removed from your sacraments: Holy Orders: Bishop."],
  ])(
    "tablet F3, Android with TalkBack on: Holy Orders %s, back on the box every time, out of reach while the window goes, then what happened, whole",
    async (_how, row, words) => {
      reader.mockResolvedValue(true);
      if (row === "orders-remove") {
        mockServer.add("sacrament", "holy-orders-bishop", "Holy Orders (Bishop)");
      }
      await onDevice(tablet, async () => {
        await openAt("/sacraments/holy-orders");
        await settle();
        await press("received-holy-orders");
        await settle();
        expect(reach()).toBe("auto");
        quiet();
        await press(row);
        if (row === "orders-remove") await answer("Remove");
        const seen = await watch(2000);
        // TalkBack's own return finds nothing while the window goes: nothing of the app in reach
        // from the close until just before the move.
        const moved = seen.findIndex((s) => s.on === "received-holy-orders");
        expect(moved).toBeGreaterThan(0);
        expect(seen[0]!.reach).toBe("no-hide-descendants");
        expect(seen[moved]!.reach).toBe("auto");
        expect(seen.slice(moved).every((s) => s.reach === "auto")).toBe(true);
        // On the box once, then what happened, said after it (and not cut: support/app.ts).
        expect(focusMoves()).toEqual(["focus:received-holy-orders"]);
        expect(heardAll()).toEqual(["focus:received-holy-orders", `said:${words}`]);
      });
    },
  );

  it("polish leftover 3, Android with no screen reader: the app stays in reach as the sheet closes (Switch Access, Voice Access)", async () => {
    reader.mockResolvedValue(false);
    await onDevice(tablet, async () => {
      await openAt("/sacraments/holy-orders");
      await press("received-holy-orders");
      await settle();
      quiet();
      await press("orders-priest");
      const seen = await watch(2000);
      expect(new Set(seen.map((s) => s.reach))).toEqual(new Set(["auto"]));
      expect(said()).toEqual(["Added to your sacraments: Holy Orders: Priest."]);
    });
  });

  it("Pixel sac nit 1, Android: Back from the sheet stops TalkBack reading it (Close), then back on the box", async () => {
    reader.mockResolvedValue(true);
    await onDevice({ os: "android", width: 411, height: 914 }, async () => {
      await openAt("/sacraments/holy-orders");
      await press("received-holy-orders");
      await settle();
      quiet();
      await act(async () => {
        (windowOf(screen.getByTestId("orders-sheet")).props.onRequestClose as () => void)();
      });
      expect(focusMoves()).toEqual(["focus:orders-sheet-close"]);
      await settle(1500);
      expect(screen.queryByTestId("orders-sheet")).toBeNull();
      expect(focusMoves()).toEqual(["focus:orders-sheet-close", "focus:received-holy-orders"]);
      expect(recorded()).toEqual([]);
    });
  });

  /** Saved › Sacraments, with the page laid out where `x` and `width` say across the window. */
  async function savedAt(page: { x: number; width: number } | null) {
    const { measureInWindow } = View.prototype as unknown as { measureInWindow: jest.Mock };
    measureInWindow.mockImplementation(function (
      this: { props?: { testID?: string } },
      done: (x: number, y: number, w: number, h: number) => void,
    ) {
      if (page && this.props?.testID?.startsWith("screen-")) done(page.x, 0, page.width, 800);
    });
    mockServer.add("sacrament", "baptism", "Baptism");
    await openAt("/my-content");
    await act(async () => router.push("/saved/sacraments"));
    await settle();
    quiet();
  }
  const style = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

  it("tablet F6, Android beside the rail: the card centres on the page, the dimming covers the whole window; closed, back on the medallion", async () => {
    reader.mockResolvedValue(true);
    await onDevice({ ...tablet, fontScale: 1 }, async () => {
      // The rail is 96 dp: the page stands from 96 to the window's right edge.
      await savedAt({ x: 96, width: 1184 });
      await press("sacrament-tile-baptism");
      await settle();
      expect(style("sacrament-card-room")).toMatchObject({
        paddingLeft: 96 + 16,
        paddingRight: 16,
      });
      expect(style("sacrament-card")).toMatchObject({ maxWidth: CARD_MAX });
      expect(style("sacrament-card-outside")).toMatchObject({
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
      });
      await press("sacrament-card-close");
      await settle(1500);
      expect(landedOn()).toBe("sacrament-tile-baptism");
    });
  });

  it("tablet F6 / iPad F4: the Holy Orders sheet centres on the page beside the rail", async () => {
    const { measureInWindow } = View.prototype as unknown as { measureInWindow: jest.Mock };
    measureInWindow.mockImplementation(function (
      this: { props?: { testID?: string } },
      done: (x: number, y: number, w: number, h: number) => void,
    ) {
      if (this.props?.testID?.startsWith("screen-")) done(96, 0, 1184, 800);
    });
    await onDevice({ ...tablet, fontScale: 1 }, async () => {
      await openAt("/sacraments/holy-orders");
      await press("received-holy-orders");
      await settle();
      expect(style("orders-sheet-room")).toMatchObject({ paddingLeft: 96, paddingRight: 0 });
      expect(style("orders-sheet")).toMatchObject({ maxWidth: 736, alignSelf: "center" });
    });
  });

  it.each([
    ["iPad, AX5", { os: "ios" as const, width: 1032, height: 1376, fontScale: 3.12 }, 704],
    [
      "iPad, Extra Extra Extra Large",
      { os: "ios" as const, width: 1032, height: 1376, fontScale: 1.353 },
      CARD_MAX,
    ],
    ["iPad, AX1", { os: "ios" as const, width: 1032, height: 1376, fontScale: 1.786 }, 607],
    [
      "Android tablet, 200 %",
      { os: "android" as const, width: 1280, height: 800, fontScale: 2 },
      680,
    ],
    [
      "Android tablet, 130 %",
      { os: "android" as const, width: 1280, height: 800, fontScale: 1.3 },
      CARD_MAX,
    ],
  ])("iPad F5: %s, the card is %s wide at most", async (_what, device, width) => {
    await onDevice(device, async () => {
      await savedAt(null);
      await press("sacrament-tile-baptism");
      await settle();
      expect(style("sacrament-card")).toMatchObject({ maxWidth: width });
    });
  });

  it("iPad F5: the card's width, pure: 340 at the ordinary sizes, growing with the text above them, up to the page's column less its margins", () => {
    expect(cardMaxWidth(1, 1032)).toBe(340);
    expect(cardMaxWidth(1.4, 1032)).toBe(340);
    expect(cardMaxWidth(1.786, 1032)).toBe(607);
    expect(cardMaxWidth(3.571, 1032)).toBe(736 - 32);
    // Beside the sidebar the page is narrower than the column.
    expect(cardMaxWidth(3.571, 600)).toBe(600 - 32);
    // A phone: never past the room, never under the designed card.
    expect(cardMaxWidth(3.1, 375)).toBe(375 - 32);
    expect(cardMaxWidth(3.1, 360)).toBe(340);
  });
});
