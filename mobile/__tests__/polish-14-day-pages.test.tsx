/**
 * 1.4 polish: the day on the pages that show it. The website names the day, its obligation, its
 * readings' title and their notes in English only; the main page, the Calendar, a saved reading,
 * Save's own words and the daily readings' notification say them in the reader's language, and a
 * saint's own day keeps the saint's name, marked as English.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { cleanup, render } from "@testing-library/react-native";
import { router } from "expo-router";
import path from "node:path";
import { AccessibilityInfo } from "react-native";

import { ApiError } from "@/api/errors";
import type { Today } from "@/api/types";
import type { Locale } from "@/i18n";
import { SavedReadingCard } from "@/mycontent/SavedReadingCard";
import { SaveReadingsBox } from "@/mycontent/SaveReadingsBox";
import { signedInForTests } from "@/onboarding/gate";
import { notificationWords } from "@/reminders/words";
import { useAccount } from "@/store/account";
import { useReminders } from "@/store/reminders";
import { useSavedReadings } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";

/** The website's answer for the Immaculate Conception (a Tuesday) and for Saint Lucy's day. */
const CONCEPTION = {
  date: "2026-12-08",
  celebration: "The Immaculate Conception of the Blessed Virgin Mary",
  rank: "SOLEMNITY",
  rankLabel: "Solemnity",
  color: "White",
  season: "advent",
  seasonLabel: "Advent",
  sundayCycle: "A",
  weekdayCycle: "I",
  holyDayOfObligation: true,
  obligationLabel: "Holy day of obligation",
  lang: "en",
};
const AMBROSE = {
  ...CONCEPTION,
  date: "2024-12-07",
  celebration: "Saint Ambrose, Bishop and Doctor of the Church",
  rank: "MEMORIAL",
  rankLabel: "Memorial",
  holyDayOfObligation: false,
  obligationLabel: null,
};
const READINGS = (title: string, date: string) => ({
  date,
  title,
  lectionaryNumber: "689",
  hasText: true,
  masses: [
    {
      variant: null,
      label: "Tuesday Mass",
      isActive: true,
      url: `https://etviafidei.com/liturgy/readings?date=${date}&mass=day`,
    },
  ],
  sections: [
    {
      kind: "PSALM",
      label: "Responsorial Psalm",
      citation: "Ps 98:1, 2-3ab, 3cd-4",
      reference: "Psalm 98:1, 2-3ab, 3cd-4",
      body: "Sing ye to the Lord a new canticle",
      layout: { form: "prose", paragraphs: ["Sing ye to the Lord a new canticle"] },
      note: "Psalm 98 of the lectionary is Psalm 97 in the Douay-Rheims (Vulgate) numbering. Where the lectionary reads only part of a verse (a/b/c), the whole Douay-Rheims verse is shown.",
    },
  ],
});
/**
 * The Assumption for a reader in Britain whose nation is not known (the phone's zone is the same
 * in all four): no holy day of obligation as a fact, and words that say where it is one.
 */
const ASSUMPTION_IN_BRITAIN = {
  ...CONCEPTION,
  date: "2025-08-15",
  celebration: "The Assumption of the Blessed Virgin Mary",
  holyDayOfObligation: null,
  obligationLabel: "Holy day of obligation in England and Wales",
};
let mockBritain = false;
/** The third Sunday of Advent, when the priest may wear rose or violet. */
const GAUDETE = {
  ...CONCEPTION,
  date: "2025-12-14",
  celebration: "3rd Sunday of Advent",
  rank: "SUNDAY",
  rankLabel: "Sunday",
  color: "rose",
  colorOptions: ["Rose", "Violet"],
  holyDayOfObligation: false,
  obligationLabel: null,
};
/**
 * The answer is for the date asked (the pages draw no other); its day is one of the four. The two
 * that go by their date are past: the main page asks for today, whenever this runs.
 */
const mockDay = (date: string) => {
  const kept = [AMBROSE, GAUDETE].find((day) => day.date === date);
  const day = mockBritain ? ASSUMPTION_IN_BRITAIN : (kept ?? CONCEPTION);
  return {
    date,
    calendar: { church: "roman", available: true, id: "roman-us", name: "Calendarium" },
    day,
    readings: READINGS(day.celebration, day.date),
    saints: [],
    prayerOfTheDay: null,
  };
};

const mockStore = jest.fn(async () => true);
jest.mock("@/api/index", () => {
  const { ApiError: Failure } = jest.requireActual("@/api/errors") as { ApiError: typeof ApiError };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts: { query?: Record<string, unknown> } = {}) => {
        if (p !== "/today") throw new Failure("not_found", 404);
        return {
          data: mockDay(String(opts.query?.date ?? "")),
          source: "network",
          stale: false,
        };
      },
      store: mockStore,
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

const APP = path.join(__dirname, "..", "app");
const speak = async (locale: Locale) =>
  act(async () => useSettings.setState({ locale, church: "roman", myParish: null }));
const open = async (locale: Locale, url: string) => {
  await speak(locale);
  await renderRouter(APP, { initialUrl: "/" });
  if (url !== "/") await act(async () => router.push(url as never));
};
/** The words of a label with every kind of space as one plain space. */
const plain = (text: unknown) => String(text).replace(/\s/g, " ");

beforeEach(async () => {
  await act(async () => signedInForTests());
});

/** The day's facts as the screen reader says them. */
const facts = () =>
  within(screen.getByTestId("facts"))
    .getAllByLabelText(/: /)
    .map((f) => plain(f.props.accessibilityLabel));

describe("the main page", () => {
  it("in German: the day's name and its obligation, over German facts", async () => {
    await open("de", "/");
    const top = within(await screen.findByTestId("home-celebration"));
    expect(top.getByText("Mariä Empfängnis")).toBeTruthy();
    expect(top.getByText("Gebotener Feiertag")).toBeTruthy();
    expect(screen.queryByText(/Immaculate|Holy day/)).toBeNull();
  });

  it("in Britain: where it is a holy day of obligation, on the main page and in the Calendar", async () => {
    mockBritain = true;
    try {
      await open("en", "/");
      const top = within(await screen.findByTestId("home-celebration"));
      expect(top.getByText("Holy day of obligation in England and Wales")).toBeTruthy();
      await act(async () => router.push("/calendar?date=2025-08-15" as never));
      await screen.findByTestId("celebration");
      expect(facts()[0]).toBe("Rank: Solemnity, Holy day of obligation in England and Wales");
      await speak("pl");
      expect(facts()[0]).toMatch(/, Święto nakazane w Anglii i Walii$/);
    } finally {
      mockBritain = false;
    }
  });
});

describe("a day with a choice of colours", () => {
  it("the Calendar names them all, in the reader's language", async () => {
    await open("en", `/calendar?date=${GAUDETE.date}`);
    await screen.findByTestId("celebration");
    expect(facts()[1]).toBe("Liturgical color: Rose or violet");
    await speak("de");
    expect(facts()[1]).toBe("Liturgische Farbe: Rosa oder Violett");
  });
});

describe("the Calendar", () => {
  it("in Korean: the day, its rank with the obligation, the readings' title and their notes", async () => {
    await open("ko", "/calendar?date=2026-12-08");
    const name = "원죄 없이 잉태되신 복되신 동정 마리아 대축일";
    const title = await screen.findByTestId("celebration");
    expect(title).toHaveTextContent(name);
    expect(title.props.accessibilityRole).toBe("header");
    // In the reader's language: no longer handed to the screen reader's English voice.
    expect(title.props.accessibilityLanguage).toBeUndefined();
    expect(facts()[0]).toBe("등급: 대축일, 의무 축일");
    const line = screen.getByTestId("readings-title");
    expect(line).toHaveTextContent(new RegExp(`^${name} · `));
    // (Drawn with hyphens that do not break a word at a line's end; said as they are written.)
    expect(
      screen.getByLabelText(
        "시편 번호: 독서집 98, 두에-랭스(불가타) 97. 독서집이 한 절의 일부(a/b/c)만 읽는 곳에는 두에-랭스의 그 절 전체를 보여 줍니다.",
      ),
    ).toBeTruthy();
    // The place in Scripture as a Korean Bible and its lectionary write it.
    const place = screen.getByLabelText("시편 98,1.2-3ㄱㄴ.3ㄷㄹ-4");
    expect(place.props.accessibilityLanguage).toBeUndefined();
    expect(screen.queryByText(/Psalm/)).toBeNull();
    expect(screen.queryByText(/Immaculate|Holy day|lectionary/)).toBeNull();
  });

  it("in French: a saint's day keeps the saint's name, said in English", async () => {
    await open("fr", `/calendar?date=${AMBROSE.date}`);
    const title = await screen.findByTestId("celebration");
    expect(title).toHaveTextContent(AMBROSE.celebration);
    expect(title.props.accessibilityLanguage).toBe("en-US");
  });

  it("in English: the website's words, letter for letter", async () => {
    await open("en", "/calendar?date=2026-12-08");
    expect(await screen.findByTestId("celebration")).toHaveTextContent(CONCEPTION.celebration);
    expect(facts()[0]).toBe("Rank: Solemnity, Holy day of obligation");
    expect(screen.getByText(/^Psalm 98 of the lectionary is Psalm 97 in the Douay/)).toBeTruthy();
  });
});

describe("Saved Readings", () => {
  const saved = (title: string) => ({
    date: "2026-12-13",
    church: "roman",
    mass: null,
    variant: null,
    title,
    savedAt: "2026-12-12T10:00:00Z",
  });

  it("a card names its day in the reader's language, whatever language it was saved in", async () => {
    await speak("pl");
    await render(<SavedReadingCard r={saved("3rd Sunday of Advent")} />);
    const card = screen.getByRole("link", { name: /Niedziela Adwentu/ });
    expect(plain(card.props.accessibilityLabel)).toBe("3. Niedziela Adwentu");
    await cleanup();
    await render(<SavedReadingCard r={saved("Saint Lucy, Virgin and Martyr")} />);
    expect(
      screen.getByText("Saint Lucy, Virgin and Martyr", { includeHiddenElements: true }).props
        .accessibilityLanguage,
    ).toBe("en-US");
  });

  it("Save keeps the website's name for every device, and says it in this one's language", async () => {
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await speak("it");
    await act(async () => {
      useAccount.setState({ user: { id: "member" } } as never);
      useSavedReadings.setState({ owner: "member", items: [], pending: [] });
    });
    const day = mockDay("2026-12-13") as Today;
    await render(
      <SaveReadingsBox
        date="2026-12-13"
        church="roman"
        mass={null}
        title="3rd Sunday of Advent"
        day={day}
        massReadings={null}
      />,
    );
    expect(mockStore).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("save-readings"));
    expect(useSavedReadings.getState().items.map((r) => r.title)).toEqual(["3rd Sunday of Advent"]);
    // Saved to open offline too (saved-days.test.tsx): the day drawn is its copy on this phone.
    expect(mockStore.mock.calls).toEqual([
      ["/saved-readings/2026-12-13/roman", { keep: true }, day],
    ]);
    await waitFor(() =>
      expect(said.mock.calls.map(([text]) => plain(text)).join()).toContain(
        "III domenica di Avvento",
      ),
    );
    expect(said.mock.calls.join()).not.toContain("Sunday");
    await cleanup();
    await act(async () => {
      useSavedReadings.setState({ owner: null, items: [], pending: [] });
      useAccount.setState({ user: null } as never);
    });
    said.mockRestore();
  });
});

describe("the daily readings' notification", () => {
  it("names the day in the app's language", async () => {
    const days = [
      { date: "2026-12-13", celebration: "3rd Sunday of Advent" },
      { date: "2026-12-14", celebration: null },
    ];
    await speak("vi");
    await act(async () =>
      useReminders.setState((s) => ({ readings: { ...s.readings, days } }) as never),
    );
    const words = (date: string) =>
      plain(notificationWords({ kind: "readings", reminderId: "readings", date }).body);
    expect(words("2026-12-13")).toBe("Chúa Nhật III Mùa Vọng");
    expect(words("2026-12-14")).not.toMatch(/undefined|null|Sunday/);
    await speak("en");
    expect(words("2026-12-13")).toBe("3rd Sunday of Advent");
    await act(async () =>
      useReminders.setState((s) => ({ readings: { ...s.readings, days: [] } }) as never),
    );
  });
});
