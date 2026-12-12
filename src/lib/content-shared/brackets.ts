/**
 * Lists of short phrases that may hold brackets: "chastity (warfare against the flesh,
 * deliverance from carnal passions), fever". A comma inside a bracket divides nothing, and a
 * phrase is never shown with half of its bracket: that half means nothing, and a screen reader
 * says "left paren" and waits for the other.
 */

/** Where each "(" of a text stands that nothing closes, and each ")" that closes nothing. */
function loose(text: string): {
  opened: number[];
  closing: number[];
  whole: Array<[number, number]>;
} {
  const opened: number[] = [];
  const closing: number[] = [];
  const whole: Array<[number, number]> = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "(") opened.push(i);
    else if (text[i] === ")") {
      const start = opened.pop();
      if (start === undefined) closing.push(i);
      else whole.push([start, i]);
    }
  }
  return { opened, closing, whole };
}

/** The parts of a text between its separators, of which one inside a bracket is none. */
export function splitOutsideBrackets(text: string, separator: RegExp): string[] {
  const { whole } = loose(text);
  const parts: string[] = [];
  let from = 0;
  for (const match of text.matchAll(
    new RegExp(separator.source, `${separator.flags.replace("g", "")}g`),
  )) {
    if (whole.some(([start, end]) => match.index > start && match.index < end)) continue;
    parts.push(text.slice(from, match.index));
    from = match.index + match[0].length;
  }
  return [...parts, text.slice(from)];
}

/** The text without a bracket that is never closed, and without a ")" that closes nothing. */
export function withoutCutBracket(text: string): string {
  const { opened, closing } = loose(text);
  if (opened.length === 0 && closing.length === 0) return text;
  const end = opened[0] ?? text.length;
  let kept = "";
  let from = 0;
  for (const at of closing.filter((i) => i < end)) {
    kept += text.slice(from, at);
    from = at + 1;
  }
  return (kept + text.slice(from, end)).trim();
}

/**
 * A list that was once divided inside its brackets, with every phrase whole again:
 * "librarians (in Switzerland", "Germany)" is one phrase. A bracket on its own is a remark on the
 * phrase before it. Half a bracket whose other half is gone is left out, and a phrase that was
 * nothing else with it.
 */
export function wholePhrases(parts: readonly string[]): string[] {
  const phrases: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    let phrase = parts[i]!;
    if (loose(phrase).opened.length > 0) {
      let joined = phrase;
      for (let end = i + 1; end < parts.length; end += 1) {
        joined = `${joined.trimEnd()}, ${parts[end]!.trim()}`;
        if (loose(joined).opened.length > 0) continue;
        phrase = joined;
        i = end;
        break;
      }
    }
    phrase = withoutCutBracket(phrase);
    if (!phrase.trim()) continue;
    if (/^\s*\([^()]*\)\s*$/.test(phrase) && phrases.length > 0) {
      phrases.push(`${phrases.pop()!.trimEnd()} ${phrase.trim()}`);
    } else phrases.push(phrase);
  }
  return phrases;
}
