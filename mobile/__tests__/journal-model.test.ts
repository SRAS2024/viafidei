/**
 * 1.3, J1: the journal's pure rules, ported from the website's JournalEditor (the toolbar's
 * marks), limits.ts and render-entry.ts (how an entry reads), so an entry is the same text and
 * reads the same in the app and on the website.
 */
import { ApiError } from "@/api/errors";
import { JournalApi, journalFailure } from "@/api/journal";
import { barLift } from "@/journal/FormatBar";
import {
  FORMATS,
  JOURNAL_BODY_MAX,
  JOURNAL_TITLE_MAX,
  applyFormat,
  inlineRuns,
  journalProblems,
  parseJournal,
  sortJournals,
  storableJournalText,
  validJournalDate,
  type JournalEntry,
} from "@/journal/model";
import { deleteFailure, saveFailure } from "@/journal/words";

const at = (n: number) => ({ start: n, end: n });

describe("the toolbar's marks (the website's)", () => {
  it("has the website's six buttons in its order", () => {
    expect(FORMATS).toEqual(["bold", "italic", "heading", "quote", "bullet", "numbered"]);
  });

  it("bold and italic wrap the selection and leave the caret before the closing mark", () => {
    expect(applyFormat("a faith b", { start: 2, end: 7 }, "bold")).toEqual({
      text: "a **faith** b",
      selection: at(9),
    });
    expect(applyFormat("a faith b", { start: 2, end: 7 }, "italic")).toEqual({
      text: "a _faith_ b",
      selection: at(8),
    });
  });

  it("with nothing selected the pair is written and the caret goes between the marks", () => {
    expect(applyFormat("hello ", at(6), "bold")).toEqual({
      text: "hello ****",
      selection: at(8),
    });
  });

  it("line marks start their own line", () => {
    expect(applyFormat("Dear God", at(8), "heading").text).toBe("Dear God\n## \n");
    expect(applyFormat("Dear God", at(8), "quote").text).toBe("Dear God\n> \n");
    expect(applyFormat("Dear God", at(8), "bullet").text).toBe("Dear God\n- ");
    expect(applyFormat("Dear God", at(8), "numbered").text).toBe("Dear God\n1. ");
    expect(applyFormat("Dear God", at(8), "heading").selection).toEqual(at(8 + 4));
  });

  it("adds no empty line where the caret is already at the start of one", () => {
    expect(applyFormat("", at(0), "heading").text).toBe("## \n");
    expect(applyFormat("one\n", at(4), "bullet").text).toBe("one\n- ");
    expect(applyFormat("one\ntwo", { start: 4, end: 7 }, "quote").text).toBe("one\n> two\n");
  });

  it("keeps the selection inside the text", () => {
    expect(applyFormat("ab", { start: 9, end: 12 }, "bold").text).toBe("ab****");
  });

  it("every mark it writes is one the reader draws", () => {
    const text = applyFormat(applyFormat("", at(0), "heading").text, at(3), "bold").text;
    expect(text).toBe("## ****\n");
  });
});

describe("how an entry reads (the website's renderJournalBody)", () => {
  it("finds bold, italic and both", () => {
    expect(inlineRuns("a **b** and _c_ and **_d_**")).toEqual([
      { text: "a " },
      { text: "b", bold: true },
      { text: " and " },
      { text: "c", italic: true },
      { text: " and " },
      { text: "d", bold: true, italic: true },
    ]);
  });

  it("leaves underscores inside a word and empty pairs as typed", () => {
    expect(inlineRuns("snake_case_name")).toEqual([{ text: "snake_case_name" }]);
    expect(inlineRuns("hello ****")).toEqual([{ text: "hello ****" }]);
    expect(inlineRuns("_ spaced _")).toEqual([{ text: "_ spaced _" }]);
  });

  it("headings, quotes, bullets and numbers are blocks; a blank line ends one", () => {
    const blocks = parseJournal(
      [
        "## Advent",
        "plain one",
        "plain two",
        "",
        "> a quote",
        "> goes on",
        "- one",
        "- two",
        "1. first",
        "1. second",
      ].join("\n"),
    );
    expect(blocks.map((b) => b.kind)).toEqual([
      "heading",
      "paragraph",
      "quote",
      "bullets",
      "numbers",
    ]);
    const para = blocks[1]!;
    expect(para.kind === "paragraph" && para.lines).toHaveLength(2);
  });

  it("the toolbar's run of 1s counts up; the writer's own numbers stay", () => {
    const counted = parseJournal("1. a\n1. b\n1. c")[0]!;
    expect(counted.kind === "numbers" && counted.items.map((i) => i.mark)).toEqual([
      "1.",
      "2.",
      "3.",
    ]);
    const own = parseJournal("23. a\n51. b")[0]!;
    expect(own.kind === "numbers" && own.items.map((i) => i.mark)).toEqual(["23.", "51."]);
  });

  it("a lone number that is not 1 is a sentence", () => {
    expect(parseJournal("1917. The year of Fatima")[0]!.kind).toBe("paragraph");
    expect(parseJournal("1. Only item")[0]!.kind).toBe("numbers");
    expect(parseJournal("007. Bond")[0]!.kind).toBe("paragraph");
  });

  it("reads CRLF text and trims each line", () => {
    expect(parseJournal("## A\r\n  - x  \r\n").map((b) => b.kind)).toEqual(["heading", "bullets"]);
  });

  it("an empty entry has no blocks", () => {
    expect(parseJournal("")).toEqual([]);
  });
});

describe("limits, dates and order", () => {
  it("a title is required after trimming, and both fields have the website's limits", () => {
    expect(journalProblems({ title: "   ", body: "" })).toEqual({ title: "required", body: null });
    expect(journalProblems({ title: "x".repeat(JOURNAL_TITLE_MAX + 1), body: "" }).title).toBe(
      "tooLong",
    );
    expect(journalProblems({ title: "ok", body: "x".repeat(JOURNAL_BODY_MAX + 1) }).body).toBe(
      "tooLong",
    );
    expect(journalProblems({ title: "ok", body: "x".repeat(JOURNAL_BODY_MAX) })).toEqual({
      title: null,
      body: null,
    });
  });

  it("text is stored as the website stores it", () => {
    expect(storableJournalText("a\r\nb\rc\0d")).toBe("a\nb\ncd");
  });

  it("a date must be real and in 1970-2099", () => {
    expect(validJournalDate("2026-12-06")).toBe(true);
    expect(validJournalDate("2026-02-30")).toBe(false);
    expect(validJournalDate("1969-12-31")).toBe(false);
    expect(validJournalDate("2100-01-01")).toBe(false);
    expect(validJournalDate(20261206)).toBe(false);
  });

  it("sorts by date, newest first, then the newest written", () => {
    const e = (id: string, date: string, createdAt: string): JournalEntry => ({
      id,
      title: id,
      body: "",
      date,
      createdAt,
      updatedAt: createdAt,
      isFavorite: false,
    });
    const sorted = sortJournals([
      e("old", "2026-01-01", "2026-12-05T00:00:00Z"),
      e("a", "2026-12-06", "2026-12-06T08:00:00Z"),
      e("b", "2026-12-06", "2026-12-06T09:00:00Z"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["b", "a", "old"]);
  });
});

describe("failures", () => {
  it("tells a missing route from a missing entry", () => {
    expect(journalFailure(new ApiError("not_found", 404), true)).toBe("unavailable");
    expect(journalFailure(new ApiError("not_found", 404), false)).toBe("missing");
    expect(journalFailure(new ApiError("offline", 0), true)).toBe("offline");
    expect(journalFailure(new ApiError("rate_limited", 429), false)).toBe("rate_limited");
    expect(journalFailure(new ApiError("invalid_request", 413), false)).toBe("invalid");
    const waits = new ApiError("forbidden", 403, { reason: "agreement_required" });
    expect(journalFailure(waits, false)).toBe("agreement");
    // Any other refusal has nothing to do with the Agreement, which would open in vain.
    expect(journalFailure(new ApiError("forbidden", 403), false)).toBe("server");
    expect(journalFailure(new ApiError("server_error", 500), false)).toBe("server");
    expect(journalFailure(new Error("x"), false)).toBe("server");
  });

  it("each failure has words, which say that the writing is still here", () => {
    expect(saveFailure("agreement")).toBe("agreement.notSaved");
    expect(saveFailure("rate_limited")).toBe("waits.tooMany");
    expect(saveFailure("server")).toBe("waits.server");
    expect(saveFailure("notKept", true)).toBe("waits.notKept");
    // Round 4, round 2: online, it waits for Via Fidei to answer, not for the internet.
    expect(saveFailure("notKept", false)).toBe("noAnswer.waits.notKept");
    expect(saveFailure("unavailable")).toBe("journals.unavailable");
    expect(saveFailure("changed")).toBe("waits.changed.journal");
    expect(saveFailure("missing")).toBe("waits.missing.journal");
    expect(saveFailure("invalid")).toBe("waits.invalid");
  });

  it("a journal that was not deleted: nothing was being saved, so nothing is said of saving", () => {
    expect(deleteFailure("offline", true)).toBe("waits.needsInternet");
    expect(deleteFailure("offline", false)).toBe("noAnswer.nothingChanged");
    expect(deleteFailure("rate_limited")).toBe("error.tooManyChanges");
    expect(deleteFailure("server")).toBe("error.generic");
  });

  it("the Android bar rides the keyboard unless the page already shrank for it", () => {
    expect(barLift(0, 0)).toBe(0);
    expect(barLift(300, 0)).toBe(300);
    expect(barLift(300, 300)).toBe(0);
    expect(barLift(300, 200)).toBe(0);
    expect(barLift(300, 100)).toBe(300);
  });

  it("and over the navigation bar under the keyboard, which the keyboard's height leaves out", () => {
    expect(barLift(300, 0, 24)).toBe(324);
    expect(barLift(300, 100, 24)).toBe(324);
    expect(barLift(300, 300, 24)).toBe(0);
    expect(barLift(0, 0, 24)).toBe(0);
  });
});

describe("the list, page by page (the server's envelope, as the favorites')", () => {
  const made = (n: number, from = 0): JournalEntry[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `j${from + i}`,
      title: `Entry ${from + i}`,
      body: "",
      date: "2026-12-01",
      createdAt: "2026-12-01T08:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
      isFavorite: false,
    }));
  /** A server holding `total` entries, answering `{ items, page: { number, size, total, count } }`. */
  const serverOf = (total: number) => {
    const all = made(total);
    const send = jest.fn(async (_method: string, path: string) => {
      const q = new URLSearchParams(path.split("?")[1]);
      const number = Number(q.get("page"));
      const size = Number(q.get("pageSize"));
      return {
        items: all.slice((number - 1) * size, number * size),
        page: { number, size, total, count: Math.ceil(total / size) },
      };
    });
    return { send, api: new JournalApi({ send: send as never }) };
  };

  it("reads every page the server says it has", async () => {
    const { send, api } = serverOf(250);
    expect(await api.list()).toHaveLength(250);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("stops at the last page, even a full one", async () => {
    const { send, api } = serverOf(100);
    expect(await api.list()).toHaveLength(100);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("asks once when there are none", async () => {
    const { send, api } = serverOf(0);
    expect(await api.list()).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
