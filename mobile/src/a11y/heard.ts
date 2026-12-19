/**
 * When what the app has said will have been heard (1.4). VoiceOver tells the end of a sentence
 * only to whoever listens for it, and TalkBack not at all, so it is reckoned from its length.
 * What comes over a page by itself waits for it (src/account/useCalmMoment.ts): it moves the
 * screen reader, and cuts off what is being said.
 */

/** The name of the page, or the end of the sentence before it, may go first. */
const BEGINS_MS = 400;
/** A letter (or a space, a stop) at a voice's usual speed. */
const LETTER_MS = 60;
/**
 * A character that is a whole syllable (round 4, round 2): Korean Hangul, Chinese and Japanese
 * characters, kana. Counted as letters, "Emma님, 환영합니다. 로그인되었습니다." was reckoned at 1.8 s,
 * under the English welcome's 2.3 s, though it takes about 1.7 times as long to say: this puts it
 * at 4.0 s, as long beside the English one as one voice takes for both (macOS: 4.66 s, 2.72 s).
 */
const SYLLABLE_MS = 220;
/** Longer than this nothing waits. */
const MOST_MS = 10_000;

let heardAt = 0;

/** Pure and tested: whether the character `code` (a code point) is said as a whole syllable. */
export function isSyllable(code: number): boolean {
  return (
    (code >= 0xac00 && code <= 0xd7a3) || // Hangul syllables
    (code >= 0x1100 && code <= 0x11ff) || // Hangul jamo
    (code >= 0x3130 && code <= 0x318f) || // Hangul compatibility jamo
    (code >= 0x3040 && code <= 0x30ff) || // hiragana and katakana
    (code >= 0x3400 && code <= 0x4dbf) || // CJK ideographs, extension A
    (code >= 0x4e00 && code <= 0x9fff) || // CJK unified ideographs
    (code >= 0xf900 && code <= 0xfaff) || // CJK compatibility ideographs
    (code >= 0x20000 && code <= 0x3ffff) // CJK ideographs, extensions B and on
  );
}

/**
 * Pure and tested: about how long `text` takes to be heard, from when it is given to the voice: a
 * syllable for each Hangul, Chinese or Japanese character, else a letter for each character.
 */
export function spokenMs(text: string): number {
  let ms = BEGINS_MS;
  for (const ch of text) ms += isSyllable(ch.codePointAt(0) ?? 0) ? SYLLABLE_MS : LETTER_MS;
  return ms;
}

/** `text` is said now, behind whatever else is being said. */
export function beingSaid(text: string, now = Date.now()): void {
  const from = heardAt > now && heardAt - now < MOST_MS ? heardAt : now;
  heardAt = from + spokenMs(text);
}

/** Ends once everything said until then has been heard; at once when nothing is being said. */
export async function whenHeard(): Promise<void> {
  for (let left = leftOf(heardAt); left > 0; left = leftOf(heardAt)) {
    const until = heardAt;
    await new Promise((resolve) => setTimeout(resolve, left));
    if (heardAt === until) return;
  }
}

const leftOf = (at: number) => Math.min(at - Date.now(), MOST_MS);

/** Tests only (by forgetTheVoice): nothing has been said. */
export function forgetWhatWasSaid(): void {
  heardAt = 0;
}
