/**
 * Words written here beside the words the account has: the rules by which newer words are never
 * replaced by older ones. A thing's words are a few named fields (a journal's title, text and
 * date; a goal's title, description and due date), and each field is looked at for itself. They
 * are told apart by what they say, so an entry that was only marked as a favorite, or a goal in
 * which only a step was checked, has the same words as before.
 */

/** What was written here (`mine`), and what stood there when the writing began (`base`). */
export type Written<F extends object> = { mine: F; base: F };

/** `from`'s own value of each of `keys`. */
export function pick<F extends object>(from: F, keys: readonly (keyof F)[]): Partial<F> {
  return Object.fromEntries(keys.map((k) => [k, from[k]])) as Partial<F>;
}

/** Pure and tested: the fields that were changed here. */
export function changedIn<F extends object>({ mine, base }: Written<F>): (keyof F)[] {
  return (Object.keys(mine) as (keyof F)[]).filter((k) => mine[k] !== base[k]);
}

/** Pure and tested: whether two say the same in every field. */
export const sameWords = <F extends object>(one: F, two: F): boolean =>
  changedIn({ mine: one, base: two }).length === 0;

/**
 * Pure and tested: the writing put onto what is there `now`. What was not changed here follows
 * it; what was changed stays as it was written, with what it was written over.
 */
export function onto<F extends object>(written: Written<F>, now: F): Written<F> {
  const keys = changedIn(written);
  return {
    mine: { ...now, ...pick(written.mine, keys) },
    base: { ...now, ...pick(written.base, keys) },
  };
}

/**
 * Pure and tested: what is still to be sent of a writing when the account says `now`: only the
 * fields in which the two differ, none when it says it all already. "clash": a field that was
 * changed here was changed by somebody else as well, so only the member can say which stands.
 * What this phone has sent itself (`sent`: a try whose answer was lost) is nobody else's.
 */
export function toSend<F extends object>(
  written: Written<F>,
  now: F,
  sent: readonly Partial<F>[] = [],
): Partial<F> | "clash" {
  const { mine, base } = written;
  const open = changedIn(written).filter((k) => mine[k] !== now[k]);
  const theirs = (k: keyof F) => now[k] !== base[k] && !sent.some((s) => s[k] === now[k]);
  return open.some(theirs) ? "clash" : pick(mine, open);
}
