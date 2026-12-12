/**
 * A sentence with one link in it, kept as one string in the dictionaries: the link's own
 * words stand in square brackets ("I Agree with [Terms & Conditions]"), so a translation is
 * a whole sentence and each language puts the link where its grammar does: first in Korean
 * and Latin, in the middle in German, last in English.
 */
export interface LinkSentence {
  /** The words before the link, with their space; empty when the link comes first. */
  before: string;
  /** The link's own words; empty when the sentence has no link. */
  link: string;
  /** The words after the link; empty when it ends the sentence. */
  after: string;
  /** The sentence as it is read, without the brackets. */
  whole: string;
}

export function linkParts(sentence: string): LinkSentence {
  const match = /^([^[\]]*)\[([^[\]]+)\]([^[\]]*)$/.exec(sentence);
  if (!match) return { before: sentence, link: "", after: "", whole: sentence };
  const [, before, link, after] = match as unknown as [string, string, string, string];
  return { before, link, after, whole: `${before}${link}${after}` };
}
