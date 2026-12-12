/**
 * The plain text a member writes (a name, a title, a step, a journal entry) as it is kept.
 * The website's forms and both APIs go by these rules.
 */

/**
 * A character that shows. The rest leave nothing on the page: spaces, control and format
 * characters, and those drawn as nothing (a Hangul filler, an empty Braille cell).
 */
const SHOWS = /[^\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

/**
 * `text` without its outer spaces, and empty when nothing in it shows. A title that is one
 * zero-width space would be a row with no name, to the eye and to a screen reader.
 */
export function visibleText(text: string): string {
  const trimmed = text.trim();
  return SHOWS.test(trimmed) ? trimmed : "";
}

/**
 * Text as the database can keep it. A form post sends CRLF, which would make an entry longer
 * at the server than the reader's count, and it stores marks the journal's formatting does
 * not read. And the database refuses a NUL character or half of an emoji outright: pasted
 * in with some text, where no reader can see the trouble, either would turn away every save
 * of that entry however often they tried again.
 */
export function storableText(value: unknown): unknown {
  return typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").replaceAll("\0", "").toWellFormed()
    : value;
}

/** The same for what others are found by: a person's name, a title, a step. */
export function storableName(value: unknown): unknown {
  const text = storableText(value);
  return typeof text === "string" ? visibleText(text) : text;
}
