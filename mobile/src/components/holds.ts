import { VIETNAMESE_PAIRS } from "@/i18n/pairs.vi";
import type { Locale } from "@/i18n/locales";
import { NO_BREAK } from "@/i18n/typography";

/**
 * 1.4: where a line may end, language by language. The store pictures showed lines ending
 * where no printed book of that language ends one: a Polish line on "w", a Portuguese one
 * inside "sexta-feira" and "marque-a", a Vietnamese one inside "Thứ Sáu", a Korean one in the
 * middle of a word. Every Text (Text.tsx) is drawn through this:
 *
 * - Polish: a one-letter word (a, i, o, u, w, z) stays with the word after it.
 * - Vietnamese: the two syllables of one word stay together (pairs.vi.ts), and "tháng 12".
 * - Latin: "Feria sexta" and "Fer. VI" stay whole.
 * - French: no line begins with : ; ! ? or », or ends with «. The app's own words bring their
 *   no-break spaces (typography.ts); a text from the website (the Agreement) has plain ones.
 * - A written hyphen holds its two parts where one of them is short ("marque-a", "e-mail",
 *   "i-save"), and always before "feira".
 * - A closing arrow stays with the last word ("View all →").
 * - An e-mail address stays whole (the phone drew "support@averentium" / ".com").
 * - Korean on Android: no line ends inside a word. On iOS the system has a setting for it
 *   (Text.tsx); Android's text engine is given none by React Native, so the letters of a word
 *   are joined by U+FEFF, which draws nothing and lets no line end at it.
 *
 * The marks are only drawn: U+00A0 and U+2011 look exactly like the plain space and hyphen in
 * the app's faces, and wherever a hyphen or a Korean word is marked the screen reader is
 * given the words as written. A prayer's text is never touched.
 *
 * A group that would fill most of a line is not held (at the largest text sizes a line has
 * room for a word or two), and where a held group still breaks a word in a narrow box the
 * engine's own lines show it and Text lets the group go.
 */

/** A laid-out line as the text engine reports it (onTextLayout's lines). */
export type LaidOutLine = { text: string };

const NO_BREAK_HYPHEN = "\u2011";
/** Draws nothing; no line ends on either side of it. */
const JOINER = "\ufeff";
/** An e-mail address, without the full stop that may follow it. */
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
/** Holds not yet decided on (private-use letters: no text of the app's has them). */
const HELD_SPACE = "\ue000";
const HELD_HYPHEN = "\ue001";

/** The longest part of a hyphenated word, in letters, that stays with the other part. */
const SHORT_PART = 3;

const HYPHENATED = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+/gu;
/** An address ("name@example.com", "https://…"): its letters are never changed. */
const ADDRESS = /[^\s]*[@/\\][^\s]*/gu;

/**
 * "marque-a" held at its hyphen, "quinta-feira" too; "Via-Fidei-Vereinbarung" at its first.
 * English ends a line after any hyphen, as its books do.
 */
function holdHyphens(text: string, locale: Locale): string {
  if (locale === "en" || !text.includes("-")) return text;
  const addresses: string[] = text.match(ADDRESS) ?? [];
  return text.replace(HYPHENATED, (word) => {
    if (addresses.some((a) => a.includes(word))) return word;
    const parts = word.split("-");
    return parts
      .map((part, i) => {
        const next = parts[i + 1];
        if (next === undefined) return part;
        const short = Math.min([...part].length, [...next].length) <= SHORT_PART;
        return part + (short || /^feira/iu.test(next) ? HELD_HYPHEN : "-");
      })
      .join("");
  });
}

const POLISH_ONE_LETTER = /(^|[\s\ue000(„«"–—])([aiouwz]) (?=\S)/giu;

/** "w domu i w Kościele": each one-letter word held to the next word. */
function holdPolish(text: string): string {
  // Twice: in "i w domu" the space the first match takes is the one the second starts at.
  const once = text.replace(POLISH_ONE_LETTER, `$1$2${HELD_SPACE}`);
  return once.replace(POLISH_ONE_LETTER, `$1$2${HELD_SPACE}`);
}

const LAST_LETTERS = /\p{L}+$/u;
const FIRST_LETTERS = /^(?:\p{L}+|\d+)/u;

/** "Kinh Mân Côi" with "Mân Côi" held; overlapping pairs hold in a chain. */
function holdVietnamese(text: string): string {
  const words = text.split(" ");
  let out = words[0] ?? "";
  for (let i = 1; i < words.length; i++) {
    const left = LAST_LETTERS.exec(words[i - 1] ?? "")?.[0].toLowerCase();
    const right = FIRST_LETTERS.exec(words[i] ?? "")?.[0].toLowerCase();
    const held =
      left !== undefined &&
      right !== undefined &&
      (VIETNAMESE_PAIRS.has(`${left} ${right}`) || (left === "tháng" && /^\d{1,2}$/u.test(right)));
    out += (held ? HELD_SPACE : " ") + (words[i] ?? "");
  }
  return out;
}

function holdLatin(text: string): string {
  return text
    .replace(/(^|[^\p{L}])(feria) (?=secunda|tertia|quarta|quinta|sexta)/giu, `$1$2${HELD_SPACE}`)
    .replace(/(^|[^\p{L}])(Fer\.) (?=[IV]+(?!\p{L}))/gu, `$1$2${HELD_SPACE}`);
}

/** "Durée : 1 an", "« J’accepte »": each mark held to its word. */
function holdFrench(text: string): string {
  return text.replace(/ (?=[:;!?»])/gu, HELD_SPACE).replace(/« /gu, `«${HELD_SPACE}`);
}

/** A Korean syllable beside a letter or a figure: one word ("성모송", "TalkBack과", "12월"). */
const IN_A_KOREAN_WORD = /[가-힣](?=[\p{L}\p{N}])|[\p{L}\p{N}](?=[가-힣])/gu;

function joinKorean(text: string): string {
  return text.replace(IN_A_KOREAN_WORD, `$&${JOINER}`);
}

const WIDE_LETTER =
  /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;

/** About how wide a text is drawn, in sizes: a Korean or Chinese letter is a whole one. */
export function roughWidth(text: string, uppercase = false): number {
  const letters = [...text.replaceAll(JOINER, "")];
  const usual = uppercase ? 0.68 : 0.52;
  if (!WIDE_LETTER.test(text)) return letters.length * usual;
  return letters.reduce((width, l) => width + (WIDE_LETTER.test(l) ? 1 : usual), 0);
}

/** What a line never ends inside: everything between two plain spaces, hyphens or dashes. */
const RUNS =
  /(?:[^\S\u00a0\u202f\ufeff]|[-\u2010–—/])+|(?:[^\s\-\u2010–—/]|[\u00a0\u202f\ufeff])+/gu;

/** A group held only as far as it fits: too long, its first hold is let go, then the next. */
function heldWithin(run: string, room: number, uppercase: boolean): string {
  if (roughWidth(run, uppercase) <= room) return run;
  const at = run.search(/[\ue000\ue001]/u);
  if (at < 0) return run;
  const plain = run[at] === HELD_SPACE ? " " : "-";
  return run.slice(0, at) + plain + heldWithin(run.slice(at + 1), room, uppercase);
}

export type Holds = {
  /** The words as drawn. */
  drawn: string;
  /** Whether they hold marks a screen reader is not given (U+2011, U+FEFF). */
  marked: boolean;
  /** The width of the widest group held at a space or a hyphen, in sizes (0: none is). */
  widest: number;
};

/**
 * Pure and tested: a text's words as they are drawn. `room` is the widest group to hold, in
 * sizes (roughWidth); 0 holds none (a group broke a word in its box, see Text.tsx).
 * `nested` is a Text inside a Text, which no screen reader can be given other words for: only
 * its spaces hold.
 */
export function holdWords(
  locale: Locale | null,
  text: string,
  {
    room,
    os,
    nested = false,
    uppercase = false,
  }: { room: number; os: string; nested?: boolean; uppercase?: boolean },
): Holds {
  let held = text;
  if (room > 0) {
    held = held.replace(/ (?=→$)/u, HELD_SPACE);
    if (locale === "pl") held = holdPolish(held);
    if (locale === "vi") held = holdVietnamese(held);
    if (locale === "la") held = holdLatin(held);
    if (locale === "fr") held = holdFrench(held);
    if (locale && !nested) held = holdHyphens(held, locale);
  }
  let widest = 0;
  if (held !== text) {
    held = held.replace(RUNS, (run) => {
      if (!/[\ue000\ue001]/u.test(run)) return run;
      const kept = heldWithin(run, room, uppercase);
      const group = kept.slice(kept.search(/[^\s-]*[\ue000\ue001]/u));
      if (/[\ue000\ue001]/u.test(kept)) widest = Math.max(widest, roughWidth(group, uppercase));
      return kept.replaceAll(HELD_SPACE, NO_BREAK).replaceAll(HELD_HYPHEN, NO_BREAK_HYPHEN);
    });
  }
  if (locale === "ko" && os === "android" && !nested) held = joinKorean(held);
  if (!nested && text.includes("@")) {
    held = held.replace(EMAIL, (address) =>
      roughWidth(address) <= room
        ? address.replace(/[^\p{L}\p{N}]/gu, `${JOINER}$&${JOINER}`)
        : address,
    );
  }
  return {
    drawn: held,
    marked: held !== text && /[\u2011\ufeff]/u.test(held) && !/[\u2011\ufeff]/u.test(text),
    widest,
  };
}

/** What a word is made of; a line may end beside anything else ("성모송" / "(라틴어)"). */
const LETTER = /[\p{L}\p{M}\p{N}'’]/u;
/** Chinese and Japanese characters: a line may end between any two. */
const IDEOGRAPH = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/**
 * A stop, a closing bracket, or a quotation mark written right after a word (which closes it:
 * "„Taufe“", "»Taufe«"): it belongs to the word it follows, and no line begins with it. The
 * engine puts one at the start of a line only where the word it closes did not fit with it
 * ("Weihesakrament" / ": Diakon").
 */
const CLOSING = /[:;,.!?)\]}»«›‹”“：；，。、！？）]/u;
/**
 * 1.5 polish: a mark that closes the word before it across a no-break space too: French writes
 * "Ordre\u202f: Diacre" and "«\u202fAmen\u202f»" (typography.ts).
 */
const CLOSING_ACROSS = /[:;,.!?)»”：]/u;
/** A line's end at a no-break space (U+00A0, U+202F), with the spaces before it. */
const NO_BREAK_AT_END = /[ \u00a0\u202f]*[\u00a0\u202f]$/u;
/** The no-break spaces a line begins with. */
const NO_BREAK_AT_START = /^[\u00a0\u202f]+/u;

/** A letter of a word a line may not end inside (a Chinese or Japanese character may). */
const inWord = (letter: string) => LETTER.test(letter) && !IDEOGRAPH.test(letter);

/** Whether `text` begins with a mark that closes the word before it (a » or ” may open one). */
function closesWordBefore(text: string): boolean {
  const [mark = "", then = ""] = text;
  if (!CLOSING_ACROSS.test(mark)) return false;
  return !((mark === "»" || mark === "”") && LETTER.test(then));
}

/**
 * Whether the second line goes on with the word the first one ends in. 1.5 polish: also where the
 * engine cut a word from its mark inside the no-break space between them ("Ordre\u202f" /
 * ": Diacre", or "Ordre" / "\u202f: Diacre"): no line ends at a no-break space but where nothing
 * else had room. Not at a plain space: there the engine ends a line before "?", ":" or "»" by its
 * own rules (a French text with plain spaces), and no word is broken; nor before a » that opens
 * the next word ("w\u00a0" / "»Domu«": a hold let go).
 */
function goesOn(line: LaidOutLine | undefined, next: LaidOutLine | undefined): boolean {
  const before = (line?.text ?? "").replaceAll(JOINER, "");
  const after = (next?.text ?? "").replaceAll(JOINER, "");
  const end = [...before].pop() ?? "";
  const start = [...after][0] ?? "";
  if (inWord(end)) {
    if (CLOSING.test(start) || inWord(start)) return true;
    const spaces = NO_BREAK_AT_START.exec(after)?.[0];
    return spaces !== undefined && closesWordBefore(after.slice(spaces.length));
  }
  const spaces = NO_BREAK_AT_END.exec(before)?.[0];
  if (spaces === undefined) return false;
  return inWord([...before.slice(0, -spaces.length)].pop() ?? "") && closesWordBefore(after);
}

/**
 * Pure and tested: whether the engine's lines end inside a word ("COMPARTI" / "R"), or between a
 * word and the stop that closes it ("Weihesakrament" / ": Diakon"; 1.5 polish: also across the
 * no-break space before it, "Ordre\u202f" / ": Diacre").
 */
export function breaksInsideWord(lines: readonly LaidOutLine[]): boolean {
  return lines.some((line, i) => i + 1 < lines.length && goesOn(line, lines[i + 1]));
}

/**
 * Pure and tested: a label's words (split at its spaces; a no-break space holds), each in the
 * pieces a line may end after (its written hyphens and dashes): "Via-Fidei-Vereinbarung
 * lesen" is [["Via-", "Fidei-", "Vereinbarung"], ["lesen"]].
 */
export function wordsOf(text: string): string[][] {
  return text
    .split(/[^\S\u00a0\u202f\ufeff]+/u)
    .filter(Boolean)
    .map((word) => (word.match(/[^-\u2010–—/]*(?:[-\u2010–—/]+|$)/gu) ?? [word]).filter(Boolean));
}

/** The width of the widest piece no line may end inside, in sizes. */
export function widestWord(text: string, uppercase = false): number {
  return Math.max(0, ...wordsOf(text).flatMap((w) => w.map((p) => roughWidth(p, uppercase))));
}

/** The letters a text draws, however its lines fell, whatever its case and its holds. */
function squash(text: string): string {
  return text
    .replace(/\s/gu, "")
    .replace(/[\u2010\u2011]/gu, "-")
    .toUpperCase();
}

/**
 * Pure and tested: whether `text` as laid out has a word broken. Lines of another text (a late
 * report from before a change) are not taken; a text cut at its last line ("…") reports fewer
 * words than it has.
 */
export function laidOutBroken(text: string, lines: readonly LaidOutLine[]): boolean {
  const drawn = squash(lines.map((l) => l.text).join("")).replace(/…$/u, "");
  return squash(text).startsWith(drawn) && breaksInsideWord(lines);
}

/** The share of a line's width its first or its last word takes, by its letters. */
function share(line: LaidOutLine & { width: number }, end: "first" | "last"): number {
  const text = line.text.replaceAll(JOINER, "").trim();
  const words = text.split(/[\s\-\u2010–—/]+/u).filter(Boolean);
  const word = (end === "first" ? words[0] : words[words.length - 1]) ?? "";
  const all = roughWidth(text);
  return all > 0 ? line.width * Math.min(1, roughWidth(word) / all) : 0;
}

/**
 * Pure and tested: how much smaller a text must be drawn for its widest broken word to stand
 * whole on a line (1: no word is broken). A broken word fills the line it begins on, so the
 * widest line is the room there is; its whole width is what its pieces take together.
 */
export function factorToFit(lines: readonly (LaidOutLine & { width: number })[]): number {
  const room = Math.max(0, ...lines.map((l) => l.width));
  let factor = 1;
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!goesOn(lines[i], lines[i + 1])) continue;
    let width = share(lines[i]!, "last");
    let j = i + 1;
    // A line that is all inside the word ("Benach" / "richti" / "gungen").
    while (
      j + 1 < lines.length &&
      !/\s/u.test(lines[j]!.text.trim()) &&
      goesOn(lines[j], lines[j + 1])
    ) {
      width += lines[j]!.width;
      j++;
    }
    width += share(lines[j]!, "first");
    if (width > 0) factor = Math.min(factor, room / width);
    i = j - 1;
  }
  // A hair less: the parts are weighed by their letters, not measured.
  return factor < 1 ? factor * 0.97 : 1;
}
