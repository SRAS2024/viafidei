/**
 * CSV files as a spreadsheet opens them. A cell that would start a formula there (=, +, -, @,
 * a tab or a line break first) is kept as text by an apostrophe before it, so nothing written
 * by somebody else can run in the reader's spreadsheet; a plain number, minus sign and all,
 * stays a number.
 */

const NUMBER = /^-?\d+(\.\d+)?$/;
const FORMULA = /^[\s]*[=+\-@\t\r\n＝＋－＠]/;

export type CsvCell = string | number | null;

export function csvCell(value: CsvCell): string {
  const text = value === null ? "" : String(value);
  const safe = FORMULA.test(text) && !NUMBER.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function csvRow(cells: readonly CsvCell[]): string {
  return `${cells.map(csvCell).join(",")}\r\n`;
}

/** A file to save. The mark at its start tells Excel the text is UTF-8. */
export function csvFile(name: string, rows: AsyncIterable<string> | Iterable<string>): Response {
  const encoder = new TextEncoder();
  async function* bytes() {
    yield encoder.encode("\uFEFF");
    for await (const row of rows) yield encoder.encode(row);
  }
  const source = bytes();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await source.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await source.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
}
