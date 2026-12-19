/**
 * Polish lane, round 4 (1.5): the question a saved page's card asks before its Remove takes it
 * away (All saved content, src/mycontent/cards.tsx). Until now it asked in the website's words
 * ("Remove saved item", "… from your saved items?"), while everything else in the flow says
 * saved content: the Save box's question (item.removeAsk), the card's Remove
 * (favorites.removeNamed) and what is said once it has gone (favorites.removed). Each language
 * uses its own word for saved content, as those do. Spread after the base dictionary and the
 * earlier parts (../../en.ts). Every language file of this part has exactly these keys (a
 * missing or extra one is a type error).
 */
export const v15r4polishen = {
  /** The question's title: the same words as favorites.removeFromFavorites. */
  "favorites.removeTitle": "Remove from saved content",
  /** Its words, with the page's name (its own letters, in the language's own quotation marks). */
  "favorites.removeBody": "Remove “{title}” from your saved content?",
} as const;

export type V15R4PolishDict = Record<keyof typeof v15r4polishen, string>;
