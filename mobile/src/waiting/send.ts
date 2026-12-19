import { ApiError } from "@/api/errors";
import { notKept, whenKept, type NamedStore } from "@/store/phone";
import { atMost } from "@/sync/atMost";
import { changedIn, onto, pick, sameWords, toSend } from "./compare";
import type { Waiting, Waits, Why } from "./model";

/** Something the account has, and when it was last changed there. */
type Kept = { id: string; updatedAt: string };

/** A kind of thing that is written here and kept in the account: a journal, a goal. */
export type Words<F extends object, T extends Kept> = {
  /** The thing's words. */
  of: (thing: T) => F;
  /** The thing with other words. */
  on: (thing: T, words: F) => T;
};

/** The kind's requests, and what its store does with their answers. */
export type Side<F extends object, T extends Kept, W extends Waiting<F, T>> = {
  words: Words<F, T>;
  find: (id: string) => W | undefined;
  /** This phone's copy of what the account has. */
  kept: (id: string) => T | null;
  /** Makes a new one; one that an earlier try made is answered as it stands now. */
  make: (waiting: W) => Promise<T>;
  /** Changes these words of it, if it is still as `thing` was (else 409). */
  change: (thing: T, words: Partial<F>) => Promise<T>;
  /** Reads it anew; `keep` puts the answer in this phone's copy. */
  read: (id: string) => Promise<T>;
  keep: (thing: T) => void;
  /**
   * These words go out with the next request. What it gives back is run when the server has
   * certainly not taken them.
   */
  sending: (id: string, words: Partial<F>) => () => void;
  /** The account has the words that this phone had as `words`, and says `thing`. */
  arrived: (id: string, words: F, thing: T) => void;
  /** Its id is somebody else's: it gets another one, which is the answer. */
  rename: (id: string) => string;
};

/** A field that was changed here was changed elsewhere too: the member says which stands. */
export class ChangedElsewhere extends Error {}

/** The member who wrote it is no longer the one here: what was asked for them is for nobody. */
export class MemberLeft extends Error {}

/**
 * It is "unsure" (src/waiting/model.ts): nothing tells it apart from a thing changed there since,
 * so it goes only once the member has said which words stand (polish lane data, round 3).
 */
export class MemberChooses extends Error {}

/** How often one thing is gone through at once: it was changed, here or there, each time. */
const STEPS = 6;

/** The server has certainly not done what it was asked. */
export const refusedOutright = (e: unknown): boolean =>
  e instanceof ApiError && (e.notSent || (e.status >= 400 && e.status < 500));

/**
 * Sends one thing that waits, until the account has all that was written: what is written
 * meanwhile goes too. Gives the id it has in the end, and, when it did not all go, what stood in
 * the way. `mine`: the member whose it is is still the one here; without them no answer is kept.
 *
 * Nothing newer is ever replaced. A change is compared first with what this phone knows the
 * account to have, and only the fields that were changed are sent, with the time of that version:
 * the server refuses them (409) when it has a newer one. Then that one is read, and compared
 * again: where the two do not touch the same field, both stand; else the member is asked. One
 * that cannot be compared so ("unsure": kept by 1.4) is not sent at all until the member has
 * chosen (MemberChooses): what they choose waits anew, without that reason.
 */
export async function sendThing<F extends object, T extends Kept, W extends Waiting<F, T>>(
  side: Side<F, T, W>,
  first: string,
  mine: () => boolean,
): Promise<{ id: string; error?: unknown }> {
  const { of } = side.words;
  const answer = async <A>(asked: Promise<A>): Promise<A> => {
    const given = await asked;
    if (!mine()) throw new MemberLeft();
    return given;
  };
  let id = first;
  for (let steps = 0; steps < STEPS; steps++) {
    const waiting = side.find(id);
    if (!waiting) return { id };
    if (waiting.why === "unsure") return { id, error: new MemberChooses() };
    let notTaken: (() => void) | undefined;
    try {
      if (!waiting.base) {
        notTaken = side.sending(id, waiting.fields);
        const made = await answer(side.make(waiting));
        side.arrived(id, standing(waiting, of(made)), made);
        // An older server gives it an id of its own.
        id = made.id;
        continue;
      }
      const now = side.kept(id) ?? waiting.base;
      const change = { mine: waiting.fields, base: of(waiting.base) };
      const words = toSend(change, of(now), waiting.sent);
      if (words === "clash") throw new ChangedElsewhere();
      if (Object.keys(words).length) {
        notTaken = side.sending(id, words);
        side.arrived(id, waiting.fields, await answer(side.change(now, words)));
      } else {
        side.arrived(id, waiting.fields, now);
      }
    } catch (error) {
      if (!mine()) return { id, error: new MemberLeft() };
      if (refusedOutright(error)) notTaken?.();
      if (!(error instanceof ApiError) || error.status !== 409 || error.reason === "completed") {
        return { id, error };
      }
      if (error.reason === "id_taken") {
        id = side.rename(id);
        continue;
      }
      try {
        side.keep(await answer(side.read(id)));
      } catch (unread) {
        return { id, error: mine() ? unread : new MemberLeft() };
      }
    }
  }
  return { id, error: new ApiError("conflict", 409) };
}

/**
 * Pure and tested: the words that the account has from here when it answers a new thing with
 * `there`. An earlier try may have made it, with other words than it has now, and somebody may
 * have changed it since: each field that says what this phone sent is this phone's; where it says
 * something else, it stands unless the field was changed here as well.
 */
export function standing<F extends object>(
  { fields, sent }: Pick<Waiting<F, never>, "fields" | "sent">,
  there: F,
): F {
  const took = (k: keyof F) => {
    if (there[k] === fields[k] || sent.some((s) => s[k] === there[k])) return there[k];
    const other = sent.find((s) => k in s && s[k] !== fields[k]);
    return other ? other[k]! : fields[k];
  };
  const keys = Object.keys(fields) as (keyof F)[];
  return Object.fromEntries(keys.map((k) => [k, took(k)])) as F;
}

/**
 * Pure and tested: what still waits of `waiting` once the account has what it said as `words`,
 * and says `thing`: what was written since, put onto that, under the thing's own id; null when
 * nothing was.
 */
export function leftOf<F extends object, T extends Kept, W extends Waiting<F, T>>(
  { of, on }: Words<F, T>,
  waiting: W,
  words: F,
  thing: T,
): W | null {
  if (sameWords(waiting.fields, words)) return null;
  const { mine, base } = onto({ mine: waiting.fields, base: words }, of(thing));
  return { ...waiting, id: thing.id, fields: mine, base: on(thing, base), sent: [], why: null };
}

/**
 * Pure and tested: a change of what the account has, as it waits: `written` over the words the
 * writing began with (`opened`), put onto the thing as it is now. Null when nothing was changed.
 */
export function changeOf<F extends object, T extends Kept>(
  { of, on }: Words<F, T>,
  thing: T,
  fields: F,
  opened: F,
): { fields: F; base: T } | null {
  const { mine, base } = onto({ mine: fields, base: opened }, of(thing));
  return sameWords(mine, of(thing)) ? null : { fields: mine, base: on(thing, base) };
}

/** Pure and tested: `fields` after what was changed in a form that opened with `opened`. */
export function written<F extends object>(fields: F, form: F, opened: F): F {
  return { ...fields, ...pick(form, changedIn({ mine: form, base: opened })) };
}

/**
 * Pure and tested: `sent` with the words that go out now. Words that have gone out before are not
 * kept twice, however often a thing is sent again.
 */
export function withSent<F extends object>(
  sent: readonly Partial<F>[],
  words: Partial<F>,
): Partial<F>[] {
  const before = sent.some((s) =>
    (Object.keys(words) as (keyof F)[]).every((k) => k in s && s[k] === words[k]),
  );
  return before ? [...sent] : [...sent, words];
}

/**
 * How a save ended. It is the account's now, or (with `waits` on it) it stands on this phone
 * until it can go; or it was refused, and waits under this `id`, so that the next save changes it
 * instead of making another. "notKept": it can only wait, and the phone does not take it either
 * (its storage is full, for one), so it is safe only as long as the app is open. "offline": what
 * was asked needs an answer of the account first, and none came; it stays as it was (1.5: one
 * that waits as gone is asked for by its id before it is saved anew). `asItWas`: that answer came,
 * and was a refusal for too many at once or a fault of the server: it stays as it was too, and
 * nothing was sent (polish lane data). "signed_out": the member has gone, and there is nobody to
 * tell.
 */
export type Saved<T> =
  | { ok: true; value: T }
  | { ok: false; failure: Why | "notKept" | "offline"; id: string; asItWas?: true }
  | { ok: false; failure: "signed_out" };

/**
 * Pure and tested: whether a save that did not work left what waits as it was, with nothing sent:
 * no answer came, or what was asked first was refused (`asItWas`). Its notice stays as it was
 * then, and only the words of the press say what became of it (useWaits, pressReason).
 */
export const leftAsItWas = (saved: Saved<unknown>): boolean =>
  !saved.ok &&
  saved.failure !== "signed_out" &&
  (saved.failure === "offline" || saved.asItWas === true);

/** Whether the phone does not take what `store` has to keep, asked once (useNotKept). */
export const isUnkept = (store: NamedStore): boolean =>
  notKept(store.persist.getOptions().name ?? "");

/** A phone that does not take what is written says so within this. */
const KEPT_MS = 2500;

/**
 * How a save ended that left a thing in `store`, which `find` gives (null: its member has gone).
 * What can only wait here is told as saved once the phone has it, and not before.
 */
export async function savedIn<T extends { id: string; waits?: Waits }>(
  store: NamedStore,
  find: () => T | null,
): Promise<Saved<T>> {
  if (find()?.waits && !isUnkept(store)) await atMost(KEPT_MS, whenKept([store]));
  const value = find();
  if (!value) return { ok: false, failure: "signed_out" };
  return value.waits && isUnkept(store)
    ? { ok: false, failure: "notKept", id: value.id }
    : { ok: true, value };
}
