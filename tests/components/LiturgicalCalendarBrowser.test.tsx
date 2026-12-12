/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextRequest } from "next/server";

vi.mock("@/lib/db/client", () => ({
  prisma: { dailyReading: { findUnique: vi.fn().mockResolvedValue(null) } },
}));

/**
 * The visitor's device time zone, from which the calendar takes their region. These tests
 * are a visitor in New York (the United States' calendar) unless one says otherwise; the
 * machine running them must not decide it. They read the machine's zone until 2026-12-05,
 * and failed in CI's UTC (the General Roman Calendar) while passing on the Mac.
 */
const device = vi.hoisted(() => ({ timeZone: "America/New_York" as string | null }));
vi.mock("@/lib/content-shared/calendar/region", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/content-shared/calendar/region")>()),
  deviceTimeZone: () => device.timeZone,
}));

import { GET as readingsRoute } from "@/app/api/readings/route";
import { LiturgicalCalendarBrowser } from "@/app/liturgical-calendar/LiturgicalCalendarBrowser";
import { calendarHero } from "@/app/liturgical-calendar/hero";
import { createTranslator } from "@/lib/i18n/translator";

const RITES = [
  { label: "Latin Church", options: [{ value: "roman", label: "Roman (Latin)" }] },
  { label: "Alexandrian tradition", options: [{ value: "ethiopic", label: "Ethiopian" }] },
  { label: "East Syriac tradition", options: [{ value: "syro-malabar", label: "Syro-Malabar" }] },
  {
    label: "Byzantine tradition",
    options: [
      { value: "byzantine", label: "Byzantine" },
      { value: "ukrainian", label: "Ukrainian Greek" },
    ],
  },
];

/** What the calendar asked /api/readings, in order. */
let asked: string[] = [];

beforeEach(() => {
  asked = [];
  device.timeZone = "America/New_York";
  // Each test starts on a clean address: the calendar takes a Church or country it names.
  window.history.replaceState(null, "", "/liturgical-calendar");
  // The calendar's readings come from the real route, so it shows what the site would.
  vi.stubGlobal("fetch", async (input: string) => {
    asked.push(input);
    return readingsRoute(new NextRequest(new Request(`http://localhost${input}`)));
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The live region that says what the date became. */
const dayStatus = () => document.querySelector('.vf-calendar-result > p[role="status"]')!;
/** The line naming the Mass whose readings are shown, once they have come. */
const readingsTitle = () => document.querySelector(".vf-calendar-readings-title");

function showCalendar() {
  render(
    <LiturgicalCalendarBrowser
      churches={RITES}
      initialChurch="roman"
      loadingLabel="Loading the calendar…"
    />,
  );
}

function pick(date: string) {
  fireEvent.change(screen.getByLabelText(/choose a date/i), { target: { value: date } });
}

/** Today, for the calendar: a fixed device clock, with every other timer left running. */
function deviceClock(at: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at);
}

describe("LiturgicalCalendarBrowser", () => {
  it("shows the season and colour of a chosen date, and its readings with no button to press", async () => {
    showCalendar();
    pick("2026-04-03"); // Good Friday
    expect(screen.getByText("Sacred Triduum")).toBeInTheDocument();
    expect(screen.getByText("Red")).toBeInTheDocument();

    // One celebration, so no choice: its readings are simply there.
    expect(await screen.findByRole("heading", { level: 3, name: "Gospel" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /Masses on this date/ })).not.toBeInTheDocument();
    expect(screen.getByText(/No Mass is celebrated on Good Friday/)).toHaveClass("vf-fineprint");
    expect(
      screen.getByRole("link", { name: "Open these readings on their own page" }),
    ).toHaveAttribute("href", "/liturgy/readings?date=2026-04-03");
    expect(asked.at(-1)).toBe("/api/readings?date=2026-04-03");
  });

  it("heads each reading under the day, so a voice can go from one to the next", async () => {
    showCalendar();
    pick("2026-11-05");
    await screen.findByRole("heading", { level: 3, name: "Gospel" });
    // The day is the panel's heading, and its readings are the parts of it.
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Thursday of the 31st Week in Ordinary Time",
    );
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(1);
  });

  it("offers both Masses on a Saturday it is not, on the day's own Mass", async () => {
    deviceClock(new Date(2026, 10, 9, 15, 0)); // a Monday afternoon
    showCalendar();
    pick("2026-11-07");
    const group = await screen.findByRole("group", {
      name: "Masses on this date: Saturday, November 7, 2026",
    });
    const own = within(group).getByRole("button", { name: "Saturday Mass" });
    const vigil = within(group).getByRole("button", { name: "Sunday Vigil (Saturday evening)" });
    expect(own).toHaveAttribute("aria-pressed", "true");
    expect(vigil).toHaveAttribute("aria-pressed", "false");
    await waitFor(() =>
      expect(readingsTitle()).toHaveTextContent(
        "Saturday of the 31st Week in Ordinary Time, · Lectionary 490",
      ),
    );

    fireEvent.click(vigil);
    // Pressed at once, and the button keeps its place while the readings come.
    expect(vigil).toHaveAttribute("aria-pressed", "true");
    expect(own).toHaveAttribute("aria-pressed", "false");
    await waitFor(() =>
      expect(readingsTitle()).toHaveTextContent("Vigil of the 32nd Sunday in Ordinary Time"),
    );
    expect(vigil).toBeInTheDocument();
    // Which readings now stand below is said, as a press changes nothing else on the page.
    expect(
      screen.getByText(
        "Sunday Vigil (Saturday evening): Vigil of the 32nd Sunday in Ordinary Time.",
      ),
    ).toHaveAttribute("role", "status");
    expect(
      screen.getByRole("link", { name: "Open these readings on their own page" }),
    ).toHaveAttribute("href", "/liturgy/readings?date=2026-11-07&mass=vigil");

    // Back to the day's own, without asking again.
    const before = asked.length;
    fireEvent.click(own);
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Lectionary 490"));
    expect(asked.length).toBe(before + 1);
    fireEvent.click(vigil);
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Vigil of the 32nd Sunday"));
    expect(asked.length).toBe(before + 1);
    expect(
      screen.getByRole("link", { name: "Open these readings on their own page" }),
    ).toHaveAttribute("href", "/liturgy/readings?date=2026-11-07&mass=vigil");
  });

  it("sets the choice as the readings page does, in chips and sentence case", async () => {
    deviceClock(new Date(2026, 10, 9, 15, 0)); // not that Saturday: its own Mass is chosen
    showCalendar();
    pick("2026-11-07");
    await screen.findByRole("group", { name: /Masses on this date/ });
    for (const name of ["Saturday Mass", "Sunday Vigil (Saturday evening)"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveClass("vf-chip");
      expect(button).not.toHaveClass("vf-btn");
    }
    expect(screen.getByRole("button", { name: "Saturday Mass" })).toHaveClass("vf-filter-active");
  });

  it("offers both Masses on the eve of a holy day, and none on Holy Saturday", async () => {
    showCalendar();
    pick("2026-12-07");
    const group = await screen.findByRole("group", { name: /December 7, 2026/ });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Monday Mass", "Immaculate Conception Vigil (Monday evening)"]);

    pick("2027-03-27");
    expect(screen.getByText("Paschal Triduum")).toBeInTheDocument();
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Holy Saturday"));
    expect(screen.queryByRole("group", { name: /Masses on this date/ })).not.toBeInTheDocument();
    expect(screen.getByText(/The Easter Vigil, celebrated after nightfall/)).toBeInTheDocument();
  });

  it("offers each of Christmas's own Masses", async () => {
    showCalendar();
    pick("2026-12-25");
    const group = await screen.findByRole("group", { name: /December 25, 2026/ });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "Vigil Mass (evening before)",
      "Mass during the Night",
      "Mass at Dawn",
      "Mass during the Day",
    ]);
  });

  it("offers the Vigil's own formularies once the Vigil is pressed, the first chosen", async () => {
    deviceClock(new Date(2027, 4, 10, 9, 0)); // not that Saturday
    showCalendar();
    pick("2027-05-15"); // the Saturday before Pentecost
    const masses = await screen.findByRole("group", { name: /May 15, 2027/ });
    fireEvent.click(within(masses).getByRole("button", { name: /Pentecost Vigil/ }));
    const formularies = await screen.findByRole("group", { name: "Readings of this Mass" });
    expect(within(formularies).getByRole("button", { name: "Vigil Mass" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(within(formularies).getByRole("button", { name: "Extended Vigil" }));
    await waitFor(() =>
      expect(within(formularies).getByRole("button", { name: "Extended Vigil" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    // The Mass is still the Vigil.
    expect(within(masses).getByRole("button", { name: /Pentecost Vigil/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("says when the readings cannot be had, and where they are", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    showCalendar();
    pick("2026-11-05");
    expect(await screen.findByText(/could not be loaded just now/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open these readings on their own page" }),
    ).toHaveAttribute("href", "/liturgy/readings?date=2026-11-05");
  });

  it("says rose or violet on Gaudete Sunday, and names what the date became", () => {
    showCalendar();
    pick("2026-12-13");
    expect(screen.getByText("Rose or violet")).toBeInTheDocument();
    expect(dayStatus()).toHaveTextContent(
      "Sunday, December 13, 2026: 3rd Sunday of Advent. Advent. Liturgical color Rose or violet.",
    );
  });

  it("says what the liturgical calendar is, in the owner's words", () => {
    expect(calendarHero(createTranslator("en")).subtitle).toBe(
      "The annual cycle of seasons and days observed in Christian tradition.",
    );
  });

  it("speaks the weekday cycle as a number, as the homepage and readings page do", () => {
    showCalendar();
    pick("2026-11-07");
    const value = screen.getByText("Weekday cycle").nextElementSibling!;
    expect(value).toHaveTextContent(/^2II$/);
    expect(value.querySelector('[aria-hidden="true"]')).toHaveTextContent("II");
    expect(value.querySelector(".vf-sr-inline")).toHaveTextContent("2");
    expect(value.querySelector(".sr-only")).toBeNull();
  });

  it("hides the separator in the rank from a screen reader", () => {
    showCalendar();
    pick("2026-12-08");
    const rank = screen.getByText("Rank").nextElementSibling!;
    expect(rank).toHaveTextContent("Solemnity");
    expect(rank).toHaveTextContent("Holy day of obligation");
    expect(rank.querySelector('[aria-hidden="true"]')).toHaveTextContent("·");
  });
});

describe("LiturgicalCalendarBrowser — the Mass it opens on", () => {
  const SATURDAY = "2026-11-07";
  const ownPressed = () =>
    screen.getByRole("button", { name: "Saturday Mass" }).getAttribute("aria-pressed");

  it("is the day's own Mass on the visitor's Saturday morning", async () => {
    deviceClock(new Date(2026, 10, 7, 11, 59));
    showCalendar();
    await screen.findByRole("group", { name: /November 7, 2026/ });
    expect(ownPressed()).toBe("true");
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Lectionary 490"));
    expect(asked[0]).toBe(`/api/readings?date=${SATURDAY}`);
  });

  it("is Sunday's Vigil from noon, and only for today", async () => {
    deviceClock(new Date(2026, 10, 7, 12, 0));
    showCalendar();
    await screen.findByRole("group", { name: /November 7, 2026/ });
    await waitFor(() =>
      expect(readingsTitle()).toHaveTextContent("Vigil of the 32nd Sunday in Ordinary Time"),
    );
    expect(screen.getByRole("button", { name: "Sunday Vigil (Saturday evening)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(ownPressed()).toBe("false");
    expect(asked[0]).toBe(`/api/readings?date=${SATURDAY}&prefer=evening`);

    // Another Saturday, ahead or behind, opens on its own Mass.
    pick("2026-11-14");
    await screen.findByRole("group", { name: /November 14, 2026/ });
    await waitFor(() => expect(ownPressed()).toBe("true"));
    pick("2026-10-31");
    await screen.findByRole("group", { name: /October 31, 2026/ });
    await waitFor(() => expect(ownPressed()).toBe("true"));

    // Back to today, the afternoon's choice again.
    pick(SATURDAY);
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Vigil of the 32nd Sunday"));
  });

  it("is the holy day's Vigil on the afternoon of its eve", async () => {
    deviceClock(new Date(2026, 11, 7, 15, 30));
    showCalendar();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Immaculate Conception Vigil (Monday evening)" }),
      ).toHaveAttribute("aria-pressed", "true"),
    );
  });

  it("is the one Mass of a day that has one, whatever the hour", async () => {
    deviceClock(new Date(2026, 10, 5, 18, 0));
    showCalendar();
    await screen.findByRole("heading", { level: 3, name: "Gospel" });
    expect(screen.queryByRole("group", { name: /Masses on this date/ })).not.toBeInTheDocument();
  });

  it("keeps what the visitor pressed until the date changes", async () => {
    deviceClock(new Date(2026, 10, 7, 13, 0));
    showCalendar();
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Vigil of the 32nd Sunday"));
    fireEvent.click(screen.getByRole("button", { name: "Saturday Mass" }));
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("Lectionary 490"));
    expect(ownPressed()).toBe("true");
  });
});

describe("LiturgicalCalendarBrowser — the Ascension's two observances", () => {
  it("on the Thursday says who keeps it, once, and offers both Masses", async () => {
    showCalendar();
    pick("2027-05-06");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Thursday of the 6th Week of Easter",
    );
    const group = await screen.findByRole("group", { name: /May 6, 2027/ });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Thursday Mass", "The Ascension, where kept on Thursday"]);
    const note =
      "In the ecclesiastical provinces of Boston, Hartford, New York, Omaha and Philadelphia, the Ascension of the Lord is kept on Thursday, May 6, as a holy day of obligation. All other provinces of the United States keep it on Sunday, May 9.";
    await waitFor(() => expect(readingsTitle()).not.toBeNull());
    expect(screen.getAllByText(note)).toHaveLength(1);
    expect(screen.getByText(note)).toHaveClass("vf-fineprint");
    // A blind reader who picks this date hears it, not only one who reads on.
    expect(dayStatus()).toHaveTextContent(note);

    fireEvent.click(within(group).getByRole("button", { name: /where kept on Thursday/ }));
    await waitFor(() => expect(readingsTitle()).toHaveTextContent("The Ascension of the Lord"));
  });

  it("on the evening before the Sunday offers each Vigil beside the Saturday's Mass", async () => {
    showCalendar();
    pick("2027-05-08");
    const group = await screen.findByRole("group", { name: /May 8, 2027/ });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "Saturday Mass",
      "Ascension Vigil (Saturday evening)",
      "7th Sunday of Easter Vigil (Saturday evening), where the Ascension was on Thursday",
    ]);
  });

  it("says nothing of it on any other date", async () => {
    showCalendar();
    pick("2027-05-07");
    await screen.findByRole("heading", { level: 3, name: "Gospel" });
    expect(screen.queryByText(/ecclesiastical provinces/)).not.toBeInTheDocument();
  });
});

describe("LiturgicalCalendarBrowser — typing a date", () => {
  /** One keystroke in Chromium's year segment, whose interim values are real dates. */
  const type = (field: HTMLElement, value: string) =>
    fireEvent.change(field, { target: { value } });

  it("holds the result, its announcement and its readings until the year is whole", async () => {
    showCalendar();
    const field = screen.getByLabelText<HTMLInputElement>(/choose a date/i);
    type(field, "2026-03-24");
    const before = dayStatus().textContent;
    await screen.findByRole("heading", { level: 3, name: "Gospel" });
    const sent = asked.length;

    for (const interim of ["0002-03-24", "0020-03-24", "0202-03-24"]) {
      type(field, interim);
      expect(dayStatus().textContent, interim).toBe(before);
      // The field keeps what is being typed, or the year could never be finished.
      expect(field.value, interim).toBe(interim);
      expect(field, interim).not.toHaveAttribute("aria-invalid");
    }
    // No year on its way was asked for its readings.
    expect(asked.length).toBe(sent);

    type(field, "2027-03-24");
    expect(field.value).toBe("2027-03-24");
    expect(dayStatus()).toHaveTextContent(/^Wednesday, March 24, 2027: Wednesday of Holy Week/);
    await waitFor(() => expect(asked.at(-1)).toBe("/api/readings?date=2027-03-24"));
  });

  it("offers only the calendar's years, and says so when a whole year is outside them", () => {
    showCalendar();
    const field = screen.getByLabelText<HTMLInputElement>(/choose a date/i);
    expect(field).toHaveAttribute("min", "1970-01-01");
    expect(field).toHaveAttribute("max", "2099-12-31");
    type(field, "2026-03-21");
    const before = dayStatus().textContent;

    type(field, "1850-03-21");
    expect(dayStatus().textContent).toBe(before);
    expect(field).toHaveAttribute("aria-invalid", "true");
    const hint = screen.getByText("This calendar covers the years 1970 to 2099.");
    expect(field).toHaveAttribute("aria-describedby", hint.id);

    // Leaving the field puts it back on the date the result still shows.
    fireEvent.blur(field);
    expect(field.value).toBe("2026-03-21");
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(hint).toBeEmptyDOMElement();
  });

  it("says so too when a digit too many has made a year of five or six", () => {
    // Safari's year takes up to six digits and does not move on by itself.
    showCalendar();
    const field = screen.getByLabelText<HTMLInputElement>(/choose a date/i);
    type(field, "2026-03-21");
    const before = dayStatus().textContent;

    for (const year of ["20271", "50000", "275760"]) {
      type(field, `${year}-03-21`);
      expect(field.value, year).toBe(`${year}-03-21`);
      expect(dayStatus().textContent, year).toBe(before);
      expect(field, year).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByText("This calendar covers the years 1970 to 2099.")).toBeInTheDocument();
    }

    fireEvent.blur(field);
    expect(field.value).toBe("2026-03-21");
    expect(field).not.toHaveAttribute("aria-invalid");
  });

  it("does not fight a field being edited, and goes back to today when left empty", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 7, 12, 0));
    showCalendar();
    const field = screen.getByLabelText<HTMLInputElement>(/choose a date/i);
    type(field, "2026-03-21");
    // A browser reports an empty value while a segment of the date is blank.
    type(field, "");
    expect(field.value).toBe("");
    expect(dayStatus()).toHaveTextContent(/^Saturday, March 21, 2026/);
    fireEvent.blur(field);
    expect(field.value).toBe("2026-11-07");
    expect(dayStatus()).toHaveTextContent(/^Saturday, November 7, 2026/);
  });
});

describe("LiturgicalCalendarBrowser — the day it opens on", () => {
  it("stays on its day under a reader at midnight, and moves on when they come back", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 7, 23, 59));
    showCalendar();
    const field = screen.getByLabelText<HTMLInputElement>(/choose a date/i);
    expect(field.value).toBe("2026-11-07");

    // Midnight passes with the page in front of them: the readings stay where they are.
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(field.value).toBe("2026-11-07");

    // Away a while, and back: it is the new day.
    act(() => {
      window.dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(40 * 60_000);
      window.dispatchEvent(new Event("focus"));
    });
    expect(field.value).toBe("2026-11-08");
    expect(dayStatus()).toHaveTextContent(/^Sunday, November 8, 2026/);

    // A day the visitor picked stays picked.
    fireEvent.change(field, { target: { value: "2026-12-25" } });
    fireEvent.blur(field);
    act(() => {
      window.dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(24 * 60 * 60_000);
      window.dispatchEvent(new Event("focus"));
    });
    expect(field.value).toBe("2026-12-25");
  });

  it("holds its place until the device has been read", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const html = renderToStaticMarkup(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="roman"
        loadingLabel="Loading the calendar…"
      />,
    );
    expect(html).not.toContain('type="date"');
    // Its words are the page's, in the reader's language, and go beside the busy panel.
    expect(html).toMatch(
      /^<p role="status" class="sr-only">Loading the calendar…<\/p><div [^>]*aria-busy="true"/,
    );
    expect(html).not.toMatch(/role="status"[^>]*aria-busy/);
    expect(
      renderToStaticMarkup(
        <LiturgicalCalendarBrowser
          churches={RITES}
          initialChurch="roman"
          loadingLabel="Cargando el calendario…"
        />,
      ),
    ).toContain(">Cargando el calendario…<");
  });
});

describe("LiturgicalCalendarBrowser — the Church", () => {
  const church = () => screen.getByLabelText(/^church$/i);

  it("labels the date and Church controls for assistive technology", () => {
    showCalendar();
    expect(screen.getByLabelText(/choose a date/i)).toHaveClass("vf-input");
    expect(church()).toHaveClass("vf-input");
    expect(
      within(church()).getByRole("group", { name: "Byzantine tradition" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
  });

  it("never shows Roman data under another Church's name", () => {
    showCalendar();
    pick("2026-11-29");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/Advent/);
    fireEvent.change(church(), { target: { value: "ethiopic" } });
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Ethiopian");
    expect(document.querySelector(".vf-calendar-church-note")).toHaveTextContent(
      /not yet available in Via Fidei/,
    );
    for (const roman of [/Advent/, /Liturgical color/, /Sunday cycle/, /Rank/, /Lectionary/]) {
      expect(screen.queryByText(roman)).not.toBeInTheDocument();
    }
    expect(document.querySelector(".vf-calendar-readings-title")).toBeNull();
    fireEvent.change(church(), { target: { value: "roman" } });
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/Advent/);
  });

  it("asks which Church when Byzantine is chosen, and starts on the saved choice", () => {
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="byzantine"
        loadingLabel="Loading the calendar…"
      />,
    );
    expect(document.querySelector(".vf-calendar-church-note")).toHaveTextContent(
      /Choose your Byzantine Catholic Church/,
    );
    expect(church()).toHaveValue("byzantine");
  });

  it("gives Pascha with the Church's own source where it confirms the date", () => {
    showCalendar();
    pick("2027-01-10");
    fireEvent.change(church(), { target: { value: "syro-malabar" } });
    expect(screen.getByText("Pascha (Easter) 2027")).toBeInTheDocument();
    expect(screen.getByText("Sunday, March 28, 2027")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Syro-Malabar Liturgical Calendar/ })).toHaveAttribute(
      "href",
      expect.stringContaining("syromalabarliturgy.org"),
    );
    // Its frame is shown (the Sunday of its season); the saints and readings are not yet.
    expect(
      within(document.querySelector(".vf-calendar-commemorations") as HTMLElement).getByText(
        "Second Sunday of Denha",
      ),
    ).toHaveAttribute("lang", "en");
    expect(document.querySelector(".vf-calendar-church-note")).toHaveTextContent(
      /saints of each day and the readings are not yet in Via Fidei/,
    );
    // The Church's calendar is named once.
    expect(screen.getAllByRole("link", { name: /Syro-Malabar Liturgical Calendar/ })).toHaveLength(
      1,
    );
  });

  it("shows a Byzantine Church's frame where its own calendar is checked, and says what is not", () => {
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="ukrainian"
        initialCountry="UA"
        loadingLabel="Loading the calendar…"
      />,
    );
    pick("2026-11-28");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Ukrainian");
    expect(screen.getByText("Fasting season")).toBeInTheDocument();
    // The fast's name in English, marked so (no page language given here).
    expect(screen.getAllByText("The Nativity Fast")[0]).toHaveAttribute("lang", "en");
    expect(document.querySelector(".vf-calendar-church-note")).toHaveTextContent(
      /saints of each day and the readings are not yet in Via Fidei/,
    );
    expect(
      screen.getByRole("link", { name: /Church calendar of the UGCC for 2026/ }),
    ).toHaveAttribute("href", expect.stringContaining("ugcc.ua"));
    expect(
      screen.getByRole("link", { name: /Church calendar of the UGCC for 2026/ }).parentElement,
    ).toHaveTextContent(/^Checked against: /);
    expect(dayStatus()).toHaveTextContent(/Fasting season: The Nativity Fast/);
    // In the live region too, the English names are marked so.
    expect(within(dayStatus() as HTMLElement).getByText("The Nativity Fast")).toHaveAttribute(
      "lang",
      "en",
    );
    for (const roman of [/Liturgical color/, /Sunday cycle/, /Rank/]) {
      expect(screen.queryByText(roman)).not.toBeInTheDocument();
    }

    pick("2026-04-12");
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toMatch(/^Pascha: The Resurrection/);
    expect(items[0]).toMatch(/Great feast/);
    expect(screen.queryByText("Tone of the week")).not.toBeInTheDocument();
  });

  it.each([
    ["fr", "\u00a0: "],
    ["zh", "："],
    ["es", ": "],
  ])("sets the colon before a source as the page's language does: %s", (locale, colon) => {
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="ukrainian"
        initialCountry="UA"
        locale={locale}
        loadingLabel="Loading the calendar…"
      />,
    );
    pick("2026-11-28");
    const source = screen.getByRole("link", { name: /Church calendar of the UGCC for 2026/ });
    expect(source.previousSibling?.textContent).toBe(`Checked against${colon}`);
    // And in the sentence that says the day after a change.
    const said = screen
      .getAllByRole("status")
      .map((status) => status.textContent)
      .find((text) => text?.includes("2026"))!;
    expect(said).toMatch(new RegExp(`2026\\S*${colon}`));
    expect(said).toContain(`Season${colon}`);
  });

  it("gives the Sunday's tone and Matins Gospel in the Metropolia of Pittsburgh", () => {
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="ruthenian"
        initialCountry="US"
        loadingLabel="Loading the calendar…"
      />,
    );
    pick("2026-11-29");
    expect(
      within(document.querySelector(".vf-calendar-commemorations") as HTMLElement).getByText(
        "Twenty-seventh Sunday after Pentecost",
      ),
    ).toBeInTheDocument();
    // A voluntary fast says so.
    expect(dayStatus()).toHaveTextContent(/kept voluntarily, not an obligation/);
    expect(screen.getByText("Tone of the week")).toBeInTheDocument();
    expect(dayStatus()).toHaveTextContent(/Tone of the week: 2\. Resurrection Gospel at Matins: 5/);
    // The Church's calendar is named once, as the frame's source.
    expect(screen.getAllByRole("link", { name: /Metropolitan Cantor Institute/ })).toHaveLength(1);
  });

  it("keeps old camelCase choices and writes the Church to the address", () => {
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="syroMalabar"
        loadingLabel="Loading the calendar…"
      />,
    );
    expect(church()).toHaveValue("syro-malabar");
    fireEvent.change(church(), { target: { value: "ukrainian" } });
    expect(window.location.search).toContain("church=ukrainian");
    expect(document.cookie).toContain("vf_rite=ukrainian");
    fireEvent.change(church(), { target: { value: "roman" } });
    // Named even for the Latin Church, so a page restored by Back keeps it.
    expect(window.location.search).toContain("church=roman");
  });

  it("announces what the Church became in the day's own live region", () => {
    showCalendar();
    const region = dayStatus();
    fireEvent.change(church(), { target: { value: "ukrainian" } });
    expect(dayStatus()).toHaveTextContent(/Ukrainian Greek\. The calendar of this Church/);
    // The same live region, changed in place, so it is announced.
    expect(dayStatus()).toBe(region);
    fireEvent.change(church(), { target: { value: "roman" } });
    expect(dayStatus()).toBe(region);
  });
});

describe("LiturgicalCalendarBrowser — the country", () => {
  const show = (props: { initialChurch?: string; initialCountry?: string; locale?: string }) =>
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch={props.initialChurch ?? "roman"}
        initialCountry={props.initialCountry ?? null}
        locale={props.locale}
        loadingLabel="Loading the calendar…"
      />,
    );
  const country = () => screen.getByLabelText(/^country$/i);

  it("takes the region from the device's time zone when none is chosen", () => {
    // A zone that names no country (CI's UTC): the General Roman Calendar, said so.
    device.timeZone = "UTC";
    show({});
    pick("2026-01-04");
    expect(screen.getByRole("heading", { level: 2 })).not.toHaveTextContent(/Epiphany/);
    expect(document.querySelector(".vf-calendar-result")).toHaveTextContent(
      /This is the General Roman Calendar/,
    );
    cleanup();
    // A zone in the United States: its calendar, with the Epiphany on that Sunday.
    device.timeZone = "America/Chicago";
    show({});
    pick("2026-01-04");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/Epiphany/);
    expect(document.querySelector(".vf-calendar-result")).not.toHaveTextContent(
      /General Roman Calendar/,
    );
  });

  it("shows the General Roman Calendar, said so, outside the United States", () => {
    show({ initialCountry: "NG" });
    pick("2026-01-04");
    expect(country()).toHaveValue("NG");
    expect(screen.getByRole("heading", { level: 2 })).not.toHaveTextContent(/Epiphany/);
    expect(document.querySelector(".vf-calendar-result")).toHaveTextContent(
      /This is the General Roman Calendar/,
    );
    expect(screen.queryByText(/Holy day of obligation/)).not.toBeInTheDocument();
  });

  it("says on both days that many countries keep the Ascension on Sunday", () => {
    show({ initialCountry: "NG" });
    pick("2027-05-06");
    expect(dayStatus()).toHaveTextContent(
      "Many countries keep the Ascension of the Lord on Sunday, May 9, 2027 instead.",
    );
    expect(document.querySelector(".vf-calendar-result")).toHaveTextContent(
      /Corpus Christi and other solemnities on another day/,
    );
    pick("2027-05-09");
    expect(dayStatus()).toHaveTextContent(
      "Many countries keep the Ascension of the Lord today instead.",
    );
    pick("2027-05-10");
    expect(dayStatus()).not.toHaveTextContent(/Many countries keep/);
  });

  it("writes that other day in the page's language, Latin too", () => {
    show({ initialCountry: "NG", locale: "la" });
    pick("2027-05-06");
    expect(dayStatus()).toHaveTextContent(/Dominica, 9 Maii 2027/);
  });

  it("shows a country's own calendar, named with its source", () => {
    show({ initialCountry: "CA" });
    // Said once, when the calendar is first shown…
    expect(dayStatus()).toHaveTextContent(/Roman Calendar for Canada/);
    pick("2027-01-03");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/Epiphany/);
    // …and not again with every date; the page keeps showing it.
    expect(dayStatus()).not.toHaveTextContent(/Roman Calendar for Canada/);
    expect(document.querySelector(".vf-calendar-result")).toHaveTextContent(
      /Roman Calendar for Canada/,
    );
    expect(
      screen.getByRole("link", { name: "Ordo 2026-2027, Liturgical Calendar" }),
    ).toHaveAttribute("href", "https://www.cccb.ca/wp-content/uploads/2024/10/2026-2027.pdf");
    expect(dayStatus()).not.toHaveTextContent(/General Roman Calendar/);
    pick("2027-01-01");
    expect(screen.getByText(/Holy day of obligation/)).toBeInTheDocument();
  });

  it("lists the United Kingdom's nations, each with its own calendar", () => {
    show({ initialCountry: "GB-WLS" });
    expect(
      within(country()).getByRole("option", { name: "United Kingdom: Wales" }),
    ).toBeInTheDocument();
    expect(within(country()).queryByRole("option", { name: "United Kingdom" })).toBeNull();
    expect(dayStatus()).toHaveTextContent(/Roman Calendar for Wales/);
    pick("2027-03-01");
    expect(dayStatus()).toHaveTextContent(/Saint David, Bishop, Patron of Wales/);
    // Another nation is a new calendar: said again.
    fireEvent.change(country(), { target: { value: "GB-NIR" } });
    expect(dayStatus()).toHaveTextContent(/Roman Calendar for Ireland/);
  });

  it("keeps a saved United Kingdom choice in the menu, with England's holy days for England and Wales", () => {
    show({ initialCountry: "GB" });
    expect(country()).toHaveValue("GB");
    expect(dayStatus()).toHaveTextContent(/Wales, Scotland and Northern Ireland keep their own/);
    pick("2027-05-06");
    expect(screen.getByText(/Holy day of obligation in England and Wales/)).toBeInTheDocument();
  });

  it("says nothing of moved solemnities in the United States", () => {
    show({ initialCountry: "US" });
    pick("2027-01-06");
    expect(dayStatus()).not.toHaveTextContent(/Many countries keep/);
  });

  it("takes the Church and country the address names over the first render's", async () => {
    // Back can restore this page from the router's cache with its first props.
    window.history.replaceState(null, "", "/liturgical-calendar?church=ukrainian&country=UA");
    show({ initialChurch: "roman", initialCountry: "NG" });
    await waitFor(() => expect(country()).toHaveValue("UA"));
    expect(screen.getByLabelText(/^church$/i)).toHaveValue("ukrainian");
    cleanup();
    window.history.replaceState(null, "", "/liturgical-calendar?country=auto");
    show({ initialCountry: "NG" });
    await waitFor(() => expect(country()).toHaveValue(""));
  });

  it("announces when the account could not keep the choice", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="roman"
        saveToAccount
        loadingLabel="Loading the calendar…"
      />,
    );
    fireEvent.change(country(), { target: { value: "IE" } });
    await waitFor(() => expect(dayStatus()).toHaveTextContent(/Your choice could not be saved/), {
      timeout: 3000,
    });
  });

  // Nobody is logged in here any more, so asking the member to try again would be wrong. The
  // choice is not lost: this browser keeps it.
  it("says when the choice is kept in this browser only, and leads to the log-in", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ ok: false }, { status: 401 }));
    render(
      <LiturgicalCalendarBrowser
        churches={RITES}
        initialChurch="roman"
        saveToAccount
        loadingLabel="Loading the calendar…"
      />,
    );
    fireEvent.change(country(), { target: { value: "IE" } });
    const link = await screen.findByRole(
      "link",
      { name: "Log in (opens in a new tab)" },
      { timeout: 3000 },
    );
    expect(link).toHaveAttribute("href", "/login?next=/liturgical-calendar%3Fcountry%3DIE");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.closest("[aria-hidden]")).toBeNull();
    expect(dayStatus()).toHaveTextContent(/logged out, so this choice is kept in this browser/);
    expect(dayStatus()).not.toHaveTextContent(/could not be saved/);
    // Seen too, where a screen reader is not told the same a second time.
    const seen = screen.getAllByText(/^You have been logged out, so this choice is kept/);
    expect(seen.map((place) => place.getAttribute("aria-hidden"))).toEqual(["true"]);
  });

  it("shows no Western-Easter day where the Church keeps the Orthodox date", () => {
    show({ initialCountry: "GR" });
    expect(document.querySelector(".vf-calendar-church-note")).toHaveTextContent(
      /on the Orthodox date/,
    );
    expect(screen.queryByText(/Liturgical color/)).not.toBeInTheDocument();
  });

  it("gives the Ukrainian Greek Catholic Pascha in Ukraine", () => {
    show({ initialChurch: "ukrainian", initialCountry: "UA" });
    pick("2026-11-28");
    expect(screen.getByText("Sunday, April 12, 2026")).toBeInTheDocument();
  });

  it("goes back to automatic, and keeps the choice in the address", () => {
    show({ initialCountry: "NG" });
    fireEvent.change(country(), { target: { value: "IE" } });
    expect(window.location.search).toContain("country=IE");
    expect(document.cookie).toContain("vf_country=IE");
    fireEvent.change(country(), { target: { value: "" } });
    expect(window.location.search).toContain("country=auto");
    expect(within(country()).getAllByRole("option")[0]).toHaveTextContent(/^Automatic/);
  });
});
