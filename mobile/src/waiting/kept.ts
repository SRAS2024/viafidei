import type { Waiting } from "./model";
import { withSent } from "./send";

/** Small things the three stores do with what waits in them. */

/** `record` without `key`. */
export function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _gone, ...rest } = record;
  return rest;
}

/** `list` with `next` in the place of the one that has its id, else at its end. */
export const withThing = <W extends { id: string }>(list: readonly W[], next: W): W[] =>
  list.some((w) => w.id === next.id)
    ? list.map((w) => (w.id === next.id ? next : w))
    : [...list, next];

/** `list` without the one that has this id. */
export const withoutThing = <W extends { id: string }>(list: readonly W[], id: string): W[] =>
  list.filter((w) => w.id !== id);

/** `list` with the one that has this id changed. */
export const changeThing = <W extends { id: string }>(
  list: readonly W[],
  id: string,
  change: (w: W) => Partial<W>,
): W[] => list.map((w) => (w.id === id ? { ...w, ...change(w) } : w));

/** This moment, as the server writes it. */
export const isoNow = (): string => new Date().toISOString();

/**
 * Counts the changes of a store's list that were made here or answered since, and which of them
 * was each thing's last. What was asked of the server before a change and arrives after it no
 * longer knows that thing: for it, this phone's version stands.
 */
export type Changes = { changes: number; changed: Record<string, number> };

export const change = (s: Changes, id: string): Changes => ({
  changes: s.changes + 1,
  changed: { ...s.changed, [id]: s.changes + 1 },
});

/** Whether `id` was changed here after `changes` was `asked`. */
export const changedSince =
  (s: Changes, asked: number) =>
  (id: string): boolean =>
    (s.changed[id] ?? 0) > asked;

/** `waiting` while `words` go out for `id`, and, for when they were not taken, as it was. */
export function sendingIn<F extends object, W extends Waiting<F, unknown>>(
  change: (id: string, next: (w: W) => Partial<W>) => void,
  id: string,
  words: Partial<F>,
): () => void {
  change(id, (w) => ({ sent: withSent(w.sent, words) }) as Partial<W>);
  return () => change(id, (w) => ({ sent: w.sent.filter((s) => s !== words) }) as Partial<W>);
}
