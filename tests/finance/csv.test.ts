import { describe, expect, it } from "vitest";

import { csvCell, csvFile, csvRow } from "@/lib/finance/csv";

describe("a CSV cell", () => {
  it.each([
    ['=HYPERLINK("https://example.com","Open")', `"'=HYPERLINK(""https://example.com"",""Open"")"`],
    ["+1 555 0100", "'+1 555 0100"],
    ["-2+3", "'-2+3"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\t=1+1", "'\t=1+1"],
    ["\r=1+1", `"'\r=1+1"`],
    [" =1+1", "' =1+1"],
    ["＝1+1", "'＝1+1"],
  ])("that would run as a formula is kept as text: %j", (value, cell) => {
    expect(csvCell(value)).toBe(cell);
  });

  it("that is a number stays one, minus sign and all", () => {
    expect(["-12.50", "0.00", "1234.56"].map(csvCell)).toEqual(["-12.50", "0.00", "1234.56"]);
    expect([csvCell(3), csvCell(-3), csvCell(null)]).toEqual(["3", "-3", ""]);
  });

  it("is quoted when it holds a comma, a quote or a line break", () => {
    expect(csvRow(["a,b", 'say "hello"', "two\nlines", "plain"])).toBe(
      '"a,b","say ""hello""","two\nlines",plain\r\n',
    );
  });
});

it("a CSV file is saved under its name, never kept, and says it is UTF-8", async () => {
  const file = csvFile("report.csv", ["Año\r\n", "2026\r\n"]);
  expect(Object.fromEntries(file.headers)).toEqual({
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": 'attachment; filename="report.csv"',
    "cache-control": "private, no-store",
  });
  const bytes = new Uint8Array(await file.arrayBuffer());
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(new TextDecoder().decode(bytes)).toBe("Año\r\n2026\r\n");
});
