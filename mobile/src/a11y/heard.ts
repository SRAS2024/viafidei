/**
 * When what the app has said will have been heard (1.4). VoiceOver tells the end of a sentence
 * only to whoever listens for it, and TalkBack not at all, so it is reckoned from its length.
 * What comes over a page by itself waits for it (src/account/useCalmMoment.ts): it moves the
 * screen reader, and cuts off what is being said.
 */

/** The name of the page, or the end of the sentence before it, may go first. */
const BEGINS_MS = 400;
/** At a voice's usual speed. */
const LETTER_MS = 60;
/** Longer than this nothing waits. */
const MOST_MS = 10_000;

let heardAt = 0;

/** Pure and tested: about how long `text` takes to be heard, from when it is given to the voice. */
export function spokenMs(text: string): number {
  return BEGINS_MS + text.length * LETTER_MS;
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
