/**
 * The saints catalogue card shows a saint's patronage, then feast day, beneath
 * the name. The page query projects the payload away (the type is heading for
 * 10,000 rows), so those two facts come from one primary-key-bounded query that
 * projects only the JSON fields the card needs — never the whole payload.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    publishedContent: { findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn(), findFirst: vi.fn() },
    $queryRaw: (...args: unknown[]) => queryRaw(...args),
  },
}));

import { feastDayIn, saintCardDetailLines } from "@/lib/content-shared/saints";
import { listSaintCardDetails } from "@/lib/data/published";
import { dayOfYear } from "@/lib/i18n/day-of-year";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

type Sql = { strings?: string[]; values: unknown[] };
const textOf = (sql: Sql): string => (sql.strings ?? []).join(" ? ");

const row = (over: Record<string, unknown>) => ({
  patronages: [],
  patronage: null,
  feastDay: null,
  feastMonth: null,
  feastDayOfMonth: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("listSaintCardDetails", () => {
  it("projects only the card's fields for this page's ids — never the payload itself", async () => {
    queryRaw.mockResolvedValueOnce([]);
    await listSaintCardDetails(["peter", "agnes"]);

    const sql = queryRaw.mock.calls[0][0] as Sql;
    const text = textOf(sql);
    expect(text).toContain(`payload->'patronages'`);
    expect(text).toContain(`payload->>'feastDay'`);
    expect(text).toContain(`"feastMonth", "feastDayOfMonth"`);
    // Every mention of the payload is a JSON field projection.
    expect(text).not.toMatch(/\bpayload\b(?!\s*->)/);
    expect(text).toContain(`"id" = ANY(`);
    expect(text).toContain(`'SAINT'::"ChecklistContentType"`);
    expect(sql.values).toContainEqual(["peter", "agnes"]);
  });

  it("runs no query for an empty page", async () => {
    expect((await listSaintCardDetails([])).size).toBe(0);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("maps patronages, the legacy single patronage, and the feast", async () => {
    queryRaw.mockResolvedValueOnce([
      row({
        id: "peter",
        patronages: ["the papacy", " fishermen ", "", 7],
        feastDay: "06-29",
        feastMonth: 6,
        feastDayOfMonth: 29,
      }),
      // Indexed columns never backfilled: the stored "MM-DD" still formats.
      row({ id: "nicholas", patronages: null, patronage: "sailors", feastDay: "12-06" }),
      // A movable feast stored as prose passes through exactly as written.
      row({ id: "movable", feastDay: "The Tuesday after Pentecost" }),
      row({ id: "unrecorded", patronage: "  " }),
    ]);

    const details = await listSaintCardDetails(["peter", "nicholas", "movable", "unrecorded"]);

    expect(details.get("peter")).toEqual({
      patronages: ["the papacy", "fishermen"],
      feast: "June 29",
    });
    expect(details.get("nicholas")).toEqual({ patronages: ["sailors"], feast: "December 6" });
    expect(details.get("movable")).toEqual({
      patronages: [],
      feast: "The Tuesday after Pentecost",
    });
    expect(details.get("unrecorded")).toEqual({ patronages: [], feast: null });
  });
});

describe("saintCardDetailLines", () => {
  const t = createTranslator("en");

  it("reads patronage, then feast day", () => {
    expect(
      saintCardDetailLines(
        { patronages: ["the papacy", "fishermen", "Rome"], feast: "June 29" },
        t,
      ),
    ).toEqual(["Patron of the papacy, fishermen, Rome", "Feast day: June\u00a029"]);
  });

  it("leaves out whichever fact is not recorded", () => {
    expect(saintCardDetailLines({ patronages: [], feast: "January 21" }, t)).toEqual([
      "Feast day: January\u00a021",
    ]);
    expect(saintCardDetailLines({ patronages: ["Ireland"], feast: null }, t)).toEqual([
      "Patron of Ireland",
    ]);
    expect(saintCardDetailLines({ patronages: [], feast: null }, t)).toEqual([]);
    expect(saintCardDetailLines(undefined, t)).toEqual([]);
  });

  it("has the same colon in both lines, the one of the page's language", () => {
    const details = { patronages: ["Ireland"], feast: "March 17" };
    const colons = (locale: "en" | "fr" | "zh" | "de") =>
      saintCardDetailLines(details, createTranslator(locale)).map(
        (line) => /\s*[:：]\s*/u.exec(typeof line === "string" ? line : line.text)?.[0] ?? null,
      );
    // English says "Patron of Ireland", without one.
    expect(colons("en")).toEqual([null, ": "]);
    expect(colons("fr")).toEqual(["\u00a0: ", "\u00a0: "]);
    expect(colons("zh")).toEqual([null, "："]);
    expect(saintCardDetailLines(details, createTranslator("fr"))[1]).toBe(
      "Fête\u00a0: 17\u00a0mars",
    );
  });

  it("writes the feast's date in the reader's language, kept on one line", () => {
    const feast = (locale: Locale, date: string) =>
      saintCardDetailLines({ patronages: [], feast: date }, createTranslator(locale));
    for (const locale of SUPPORTED_LOCALES) {
      const [line] = feast(locale, "October 31");
      // A plain sentence of the page's language: nothing in it to mark, no space to break at.
      expect(typeof line, locale).toBe("string");
      expect(line, locale).toContain(dayOfYear(10, 31, locale).day.replace(/ /g, "\u00a0"));
      if (locale !== "en") expect(line, locale).not.toContain("October");
    }
    expect(feast("es", "June 29")).toEqual(["Fiesta: 29\u00a0de\u00a0junio"]);
    expect(feast("ko", "June 29")).toEqual(["축일: 6월\u00a029일"]);
  });

  it("marks what is stored in English: the patronages, and a feast told in prose", () => {
    const de = createTranslator("de");
    const details = { patronages: ["sailors"], feast: "The Tuesday after Pentecost" };
    expect(saintCardDetailLines(details, de)).toEqual([
      { text: "Patronat: sailors", part: "sailors", lang: "en" },
      {
        text: "Gedenktag: The Tuesday after Pentecost",
        part: "The Tuesday after Pentecost",
        lang: "en",
      },
    ]);
    // "Against" is not a thing anyone is the patron of: the whole line is the stored English.
    expect(saintCardDetailLines({ patronages: ["against storms"], feast: null }, de)).toEqual([
      { text: "Patron against storms", part: "Patron against storms", lang: "en" },
    ]);
    expect(saintCardDetailLines(details, t)).toEqual([
      "Patron of sailors",
      "Feast day: The Tuesday after Pentecost",
    ]);
  });
});

describe("feastDayIn", () => {
  it("reads a stored month and day, and nothing else", () => {
    expect(feastDayIn("fr", "February 29")).toBe("29 février");
    expect(feastDayIn("pl", "May\u00a03")).toBe("3 maja");
    for (const prose of ["The Tuesday after Pentecost", "June", "29 June", "June 29 (Rome)", ""]) {
      expect(feastDayIn("fr", prose), prose).toBeNull();
    }
    // No June has a 31st: it stays as it is stored, never as the 1st of July.
    expect(feastDayIn("fr", "June 31")).toBeNull();
    expect(feastDayIn("fr", "June 0")).toBeNull();
  });
});
