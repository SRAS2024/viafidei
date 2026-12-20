/** Drawn separators made speakable: a middle dot reads as a comma. */
export function spoken(text: string): string {
  return text
    .replace(/\s*[·•|]\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Pure and tested: two things said one after the other, each its own sentence. A full stop comes
 * between them only where the first has no mark of its own at its end (a screen reader says a
 * second one: "dot").
 */
export function spokenTogether(first: string, second: string | null | undefined): string {
  if (!second) return first;
  if (/[。！？][”’」』）]*$/u.test(first)) return `${first}${second}`;
  if (/[.!?…:][\s»”’"')\]]*$/u.test(first)) return `${first} ${second}`;
  return /\p{Script=Han}$/u.test(first) ? `${first}。${second}` : `${first}. ${second}`;
}

/**
 * Pure and tested: a heading's spoken label. TalkBack puts its own stop after a heading that ends
 * in one ("return.. Heading"), so on Android the closing full stop is left off the label; on iOS
 * the words are unchanged.
 */
export function spokenHeading(text: string, os: string): string {
  return os === "android" ? text.replace(/\s*[.。]+\s*$/u, "") : text;
}
