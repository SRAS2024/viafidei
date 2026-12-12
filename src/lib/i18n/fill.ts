/**
 * A dictionary text with its {placeholders} filled in, for the parts of a page in the
 * browser, which are handed their words and have no translator. What a reader typed goes in
 * as typed: "$&" and "{date}" mean nothing inside a value.
 */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
    key in values ? String(values[key]) : placeholder,
  );
}
