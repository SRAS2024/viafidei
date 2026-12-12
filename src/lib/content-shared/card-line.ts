/**
 * A line under a card's title: words in the page's language, or such words around a fact
 * that stands in another ("Patronat: " before "wives, mothers"), so that each is read aloud
 * in its own.
 */
export type CardLine = string | { text: string; part: string; lang: string };

export const cardLineText = (line: CardLine): string =>
  typeof line === "string" ? line : line.text;
