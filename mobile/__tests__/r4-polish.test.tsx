/**
 * 1.5 round 4, lane polish (the device checks of 2e033ff9): what one question, one group and one
 * press are heard as.
 * - The saved card's Remove asks in the words of the rest of the flow, "saved content", in all 12
 *   languages (iPhone F3, Pixel F4).
 * - A chip group's name is heard once, as the screen reader reaches its chips, on both platforms
 *   (iPhone F4), and never twice where its drawn name is read just before it.
 * - Save and Complete: one press, one thing heard, and how they stand still read when the member
 *   comes back to them (Pixel F6).
 * - A tab's drawn name is not read on its own, so a tab chosen sends "selected" once (Pixel F12).
 * The parish's site out of TalkBack's reach until its name is focused (Pixel F8) is held by
 * r4-parish-reach.test.tsx and profile-parish.test.tsx.
 */
import * as Network from "expo-network";
import { router, Stack } from "expo-router";
import { cleanup, render } from "@testing-library/react-native";
import { act, fireEvent, renderRouter, screen, within } from "expo-router/testing-library";
import { Text as RNText } from "react-native";

import { onAgreementPrompt, resetAgreementPrompt } from "@/account/agreementPrompt";
import { ChipGroup } from "@/components/Chip";
import { FavoriteBox } from "@/components/ItemActions";
import { Labelled } from "@/components/Layout";
import { SUPPORTED_LOCALES, translate, type Locale, type MessageKey } from "@/i18n";
import { isDone, useCompletions } from "@/inbox/completions";
import { SessionCompleteButton } from "@/inbox/SessionComplete";
import { signedInForTests } from "@/onboarding/gate";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { hourReminders, useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";

import {
  answer,
  listen,
  onDevice,
  openAt,
  press,
  question,
  quiet,
  said,
  settle,
} from "./support/app";
import { stands, stopsIn } from "./support/reader";
import { elements, sources } from "./support/source";

/** No internet, and nothing of the website's on this phone. */
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual<typeof import("@/api/errors")>("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async () => {
        throw new ApiError("offline", 0);
      },
      store: async () => undefined,
      keep: async () => undefined,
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

/**
 * While true, Back does nothing (the page stays in front), so what the Complete button is while
 * its page goes back can be read.
 */
let mockStays = false;
jest.mock("@/routes/nav", () => {
  const actual = jest.requireActual<typeof import("@/routes/nav")>("@/routes/nav");
  return {
    ...actual,
    useNav: () => {
      const nav = actual.useNav();
      return mockStays ? { ...nav, back: () => undefined, canGoBack: () => true } : nav;
    },
  };
});

const en = (key: MessageKey, vars?: Record<string, string>) => translate("en", key, vars);
const saved = (type: string, slug: string, title: string) => ({
  id: `id-${slug}`,
  type,
  slug,
  title,
  savedAt: "2026-12-06T10:00:00Z",
});

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  mockStays = false;
  jest
    .spyOn(Network, "getNetworkStateAsync")
    .mockResolvedValue({ isConnected: false, isInternetReachable: false } as never);
  await act(async () => {
    signedInForTests();
    useSettings.setState({ locale: "en", church: "roman", myParish: null });
    useFavorites.setState({ items: [] });
    useCompletions.setState({ items: [] });
  });
});
afterEach(async () => {
  await act(async () => {
    useFavorites.setState({ items: [] });
    useCompletions.setState({ items: [] });
  });
  onAgreementPrompt(null);
  jest.restoreAllMocks();
});

describe("the saved card's question (iPhone F3, Pixel F4)", () => {
  /** Each language's own words for what Saved keeps, as the Save box asks and as is said once gone. */
  const SAVED_CONTENT: Record<Locale, string> = {
    en: "saved content",
    de: "gespeicherten Inhalten",
    es: "contenido guardado",
    fr: "contenu enregistré",
    it: "contenuti salvati",
    ko: "저장한 콘텐츠",
    la: "rebus servatis",
    pl: "zapisanych treści",
    pt: "conteúdo salvo",
    tl: "naka-save na nilalaman",
    vi: "nội dung đã lưu",
    zh: "已保存的内容",
  };

  it.each(SUPPORTED_LOCALES)(
    "%s: it asks of saved content, as the Save box asks and as is said once it has gone",
    (locale) => {
      const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
      const title = "Hail Mary";
      const [heading, body] = [t("favorites.removeTitle"), t("favorites.removeBody", { title })];
      for (const words of [heading, body, t("item.removeAsk"), t("favorites.removed", { title })]) {
        expect(words).toContain(SAVED_CONTENT[locale]);
      }
      // Called as the app's other Remove of a saved page is (a withdrawn page's button).
      expect(heading).toBe(t("favorites.removeFromFavorites"));
      expect(body).toContain(title);
      expect(body).toMatch(/[?？]$/u);
      // Never the website's "saved item(s)".
      expect(heading).not.toBe(t("site:profile.saved.removeTitle"));
    },
  );

  it("All saved content: a card's Remove asks “Remove “The Angelus” from your saved content?”", async () => {
    await act(async () =>
      useFavorites.setState({
        items: [
          saved("prayer", "the-angelus", "The Angelus"),
          saved("saint", "saint-agnes", "Saint Agnes"),
        ] as never,
      }),
    );
    await openAt("/favorites");
    quiet();
    await press("favorite-remove-prayer-the-angelus");
    expect(question()).toEqual({
      title: "Remove from saved content",
      body: "Remove “The Angelus” from your saved content?",
      buttons: [
        ["Cancel", "cancel"],
        ["Remove", "destructive"],
      ],
    });
    await answer("Cancel");
    expect(useFavorites.getState().items).toHaveLength(2);
  });

  // Round 2 (verify r4-polish r1, nit): the Vietnamese question asked "Xóa …?" and its yes said
  // "Bỏ" (the card's own button, the website's profile word). Its yes is the Save box's, the
  // question's own word; in the other 11 languages the two are one word.
  it("Vietnamese: the question's yes is its own word, “Xóa”, as the Save box's question's is", async () => {
    await act(async () => {
      useSettings.setState({ locale: "vi" });
      useFavorites.setState({ items: [saved("prayer", "the-angelus", "The Angelus")] as never });
    });
    await openAt("/favorites");
    quiet();
    await press("favorite-remove-prayer-the-angelus");
    const asked = question();
    // Answered first (its yes, whatever it says), so no question is left standing for the next.
    await answer(asked.buttons[1]![0]);
    expect(useFavorites.getState().items).toHaveLength(0);
    expect([asked.title, asked.body]).toEqual([
      "Xóa khỏi nội dung đã lưu",
      "Xóa “The Angelus” khỏi nội dung đã lưu?",
    ]);
    expect(asked.buttons[1]).toEqual(["Xóa", "destructive"]);
    expect(asked.buttons[1]![0]).toBe(translate("vi", "site:save.remove"));
    // The card's own Remove stays the website's word for it.
    expect(translate("vi", "site:profile.saved.remove")).toBe("Bỏ");
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "vi"))(
    "%s: the Save box's yes and the card's are one word, so only Vietnamese changed",
    (locale) => {
      expect(translate(locale, "site:save.remove")).toBe(
        translate(locale, "site:profile.saved.remove"),
      );
    },
  );
});

describe("a chip group's name (iPhone F4)", () => {
  const FILTERS = [
    { key: "all", label: "All", count: 3 },
    { key: "prayer", label: "Prayers", count: 2 },
    { key: "saint", label: "Saints", count: 1 },
  ];
  const BOTH = ["ios", "android"] as const;

  it("heard once, just before the chips, on both platforms; drawn nowhere, and the group is not named again", async () => {
    for (const os of BOTH) {
      await onDevice({ os, width: 402 }, async () => {
        await render(
          <ChipGroup
            label="Filter saved content by type"
            options={FILTERS}
            value="all"
            onChange={jest.fn()}
          />,
        );
        expect(stopsIn(screen.root)).toEqual([
          "Filter saved content by type",
          "All, 3",
          "Prayers, 2",
          "Saints, 1",
        ]);
        // Drawn nowhere and never touched: no words, no fill, out of the chips' flow, and
        // beginning a point above them (both screen readers go by place: it comes first).
        expect(screen.queryByText("Filter saved content by type")).toBeNull();
        const name = screen.getByLabelText("Filter saved content by type");
        expect(name.props.accessible).toBe(true);
        expect(name.props.pointerEvents).toBe("none");
        expect(name.children).toEqual([]);
        expect(name.props.style).toEqual({
          position: "absolute",
          top: -1,
          left: 0,
          right: 0,
          height: 2,
        });
        // The group itself has no name of its own to be said besides.
        const group = screen.root!;
        expect(group.props.accessibilityRole).toBe("radiogroup");
        expect(group.props.accessibilityLabel).toBeUndefined();
        await cleanup();
      });
    }
  });

  it("not said again where its drawn name is read just before it (a reminder's day), on both platforms", async () => {
    for (const os of BOTH) {
      await onDevice({ os, width: 402 }, async () => {
        await render(
          <Labelled label="On" readOnBoth>
            <ChipGroup
              label="On"
              labelShown
              options={[
                { key: "0", label: "Sunday" },
                { key: "1", label: "Monday" },
              ]}
              value="0"
              onChange={jest.fn()}
            />
          </Labelled>,
        );
        expect(stopsIn(screen.root)).toEqual(["On", "Sunday", "Monday"]);
        await cleanup();
      });
    }
  });

  it("every chip group in the app: named before its chips, except where its drawn name is read just before them", () => {
    const groups = sources(/\.tsx$/)
      .filter((file) => file !== "src/components/Chip.tsx")
      .flatMap((file) => elements(file).filter((e) => e.tag === "ChipGroup"))
      .map((e) => [e.where.replace(/:\d+$/, ""), e.props.labelShown ?? null]);
    expect(groups).toEqual([
      ["app/(tabs)/(explore,parish,content,profile)/favorites.tsx", null],
      ["app/(tabs)/(explore,parish,content,profile)/reminders/edit.tsx", "true"],
      ["src/components/ReadingsView.tsx", null],
      ["src/components/ReadingsView.tsx", null],
      // Right under their heading; with the Pray along box between them, named again.
      ["src/screens/ItemScreen.tsx", "{!target}"],
      ["src/screens/SectionParts.tsx", null],
    ]);
    // The reminder's day: its drawn name is read on both platforms.
    const day = elements("app/(tabs)/(explore,parish,content,profile)/reminders/edit.tsx").find(
      (e) => e.tag === "Labelled" && e.props.label === '{t("reminders.onDay")}',
    );
    expect(day?.props.readOnBoth).toBe("true");
  });

  it.each(BOTH)(
    "%s: All saved content says “Filter saved content by type” once, then its chips",
    async (os) => {
      await onDevice({ os, width: 402 }, async () => {
        await act(async () =>
          useFavorites.setState({
            items: [
              saved("prayer", "the-angelus", "The Angelus"),
              saved("saint", "saint-agnes", "Saint Agnes"),
            ] as never,
          }),
        );
        await openAt("/favorites");
        const stops = stopsIn(screen.root);
        const at = stops.indexOf("Filter saved content by type");
        expect(stops.filter((s) => s === "Filter saved content by type")).toHaveLength(1);
        expect(stops.slice(at + 1, at + 4)).toEqual([
          `${en("site:ourLady.filter.all")}, 2`,
          expect.stringMatching(/^Prayers?, 1$/),
          expect.stringMatching(/^Saints?, 1$/),
        ]);
      });
    },
  );
});

describe("Save (Pixel F6)", () => {
  const HAIL_MARY = { id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" } as const;

  it("Android: a button named by what it draws; a press is heard as TalkBack says its new name, and the app adds nothing", async () => {
    await onDevice({ os: "android", width: 411 }, async () => {
      await render(<FavoriteBox item={HAIL_MARY} />);
      expect(screen.queryByRole("togglebutton")).toBeNull();
      const off = screen.getByRole("button", { name: "Save" });
      expect(off.props.testID).toBe("favorite");
      // No on or off of its own ("Saved", then TalkBack's "on", were said for one press).
      expect(stands(off).checked).toBeUndefined();
      expect(off.props.accessibilityHint).toBe(en("item.favoriteHint"));
      quiet();
      await fireEvent.press(off);
      await settle();
      expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
      expect(said()).toEqual([]);
      // Come back to it later: its name still says how it stands.
      const on = screen.getByRole("button", { name: "Saved" });
      expect(stands(on).checked).toBeUndefined();
      expect(on.props.accessibilityHint).toBe(en("item.savedHint"));
      await cleanup();
    });
  });

  it("Android: what the app says where the reader is not on the box then: after the question that takes it away, and with the Agreement coming over it", async () => {
    await onDevice({ os: "android", width: 411 }, async () => {
      const agreement = jest.fn();
      onAgreementPrompt(agreement);
      resetAgreementPrompt();
      await act(async () =>
        useAccount.setState({
          user: { id: "u1", email: "emma.dawson@example.com", firstName: "Emma" } as never,
          agreementRequired: true,
        }),
      );
      try {
        await render(<FavoriteBox item={HAIL_MARY} />);
        quiet();
        await fireEvent.press(screen.getByRole("button", { name: "Save" }));
        await settle();
        expect(agreement).toHaveBeenCalledWith("favorite");
        expect(said()).toEqual([en("item.favorited", { title: "Hail Mary" })]);
        await act(async () => useAccount.setState({ agreementRequired: false }));
        await settle(700);
        quiet();
        await fireEvent.press(screen.getByRole("button", { name: "Saved" }));
        expect(question().title).toBe(en("item.removeAsk"));
        await answer(en("site:save.remove"));
        await settle();
        expect(useFavorites.getState().items).toEqual([]);
        expect(said()).toEqual([en("item.unfavorited", { title: "Hail Mary" })]);
        expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
        await cleanup();
      } finally {
        await act(async () => useAccount.setState({ user: null, agreementRequired: false }));
      }
    });
  });
});

describe("Complete (Pixel F6)", () => {
  // Its reminder is in Saved (1.5 round 4, lane inbox: one removed offers no Complete).
  beforeEach(async () => {
    await act(async () =>
      useReminders.setState({
        items: [
          {
            id: "rem-1",
            kind: "rosary",
            enabled: true,
            hour: 7,
            minute: 0,
            repeat: { kind: "daily" },
          },
        ],
      }),
    );
  });
  afterEach(async () => {
    await act(async () => useReminders.setState({ items: hourReminders() }));
  });
  const routes = {
    _layout: () => <Stack />,
    "my-content": () => <RNText>My Content page</RNText>,
    other: () => <RNText>Another page</RNText>,
    prayer: () => <SessionCompleteButton reminderId="rem-1" />,
  };
  const open = async () => {
    await renderRouter(routes, { initialUrl: "/my-content" });
    await act(async () => router.push("/prayer"));
  };
  const button = () => screen.getByTestId("session-complete");
  const selected = () =>
    (button().props.accessibilityState as { selected?: boolean } | undefined)?.selected;

  it("pressed, it stays as it was while its page goes back, on both platforms; back on the page, it stands as it is", async () => {
    for (const os of ["ios", "android"] as const) {
      await onDevice({ os, width: 402 }, async () => {
        await act(async () => useCompletions.setState({ items: [] }));
        mockStays = true;
        await open();
        expect(button().props.accessibilityLabel).toBe("Complete");
        expect(selected()).toBe(os === "ios" ? false : undefined);
        quiet();
        await act(async () => fireEvent.press(button()));
        expect(isDone(useCompletions.getState().items, "rem-1", todayHere())).toBe(true);
        // As it was: no new name, state or check to be said while the page leaves.
        expect(button().props.accessibilityLabel).toBe("Complete");
        expect(selected()).toBe(os === "ios" ? false : undefined);
        expect(within(button()).getByText("Complete")).toBeTruthy();
        expect(within(button()).queryByText("Prayed")).toBeNull();
        await settle(1000);
        expect(said()).toEqual(["Marked as prayed."]);
        // In front again: Prayed today (selected on iPhone; on Android its name says it).
        await act(async () => router.push("/other"));
        await act(async () => router.back());
        await settle(100);
        expect(button().props.accessibilityLabel).toBe("Prayed today");
        expect(selected()).toBe(os === "ios" ? true : undefined);
        expect(within(button()).getByText("Prayed")).toBeTruthy();
        mockStays = false;
        await cleanup();
      });
    }
  });

  // 1.5 round 5 (lane bell, Pixel r2 F-undo): TalkBack says nothing of the focused button's new
  // name, so the app says that the mark came off, once (it said nothing before).
  it("Android: named by how it stands, never selected; the mark taken off is said once by the app", async () => {
    await onDevice({ os: "android", width: 411 }, async () => {
      await act(async () => useCompletions.getState().complete("rem-1", todayHere()));
      await open();
      expect(button().props.accessibilityLabel).toBe("Prayed today");
      expect(selected()).toBeUndefined();
      quiet();
      await act(async () => fireEvent.press(button()));
      await settle();
      expect(isDone(useCompletions.getState().items, "rem-1", todayHere())).toBe(false);
      expect(said()).toEqual(["Marked as not prayed."]);
      expect(button().props.accessibilityLabel).toBe("Complete");
      expect(selected()).toBeUndefined();
      await cleanup();
    });
  });

  it("iPhone: the mark taken off is said once too, and the button stands unselected (1.5 round 5)", async () => {
    await onDevice({ os: "ios", width: 402 }, async () => {
      await act(async () => useCompletions.getState().complete("rem-1", todayHere()));
      await open();
      expect(selected()).toBe(true);
      quiet();
      await act(async () => fireEvent.press(button()));
      await settle();
      expect(said()).toEqual(["Marked as not prayed."]);
      expect(button().props.accessibilityLabel).toBe("Complete");
      expect(selected()).toBe(false);
      await cleanup();
    });
  });

  it("Android: pressed, the page goes back and only “Marked as prayed.” is said there", async () => {
    await onDevice({ os: "android", width: 411 }, async () => {
      await open();
      expect(selected()).toBeUndefined();
      quiet();
      await act(async () => fireEvent.press(button()));
      expect(await screen.findByText("My Content page")).toBeTruthy();
      await settle(1000);
      expect(said()).toEqual(["Marked as prayed."]);
      await cleanup();
    });
  });
});

describe("a tab's drawn name (Pixel F12)", () => {
  it("not read on its own: each tab is named by its label, and its drawn words are left out (Android sends “selected” for each view that is read)", async () => {
    await onDevice({ os: "android", width: 411 }, async () => {
      await openAt("/");
      const tabs = screen.getAllByRole("tab");
      expect(tabs.length).toBe(4);
      for (const tab of tabs) {
        const name = tab.props.accessibilityLabel as string;
        const words = within(tab).getByText(name, { includeHiddenElements: true });
        expect(words.props.importantForAccessibility).toBe("no");
        // One stop, as before: the tab, by its name.
        expect(stopsIn(tab)).toEqual([name]);
      }
      await cleanup();
    });
  });
});
