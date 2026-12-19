import { isText } from "@/store/stored";
import { WHYS, type Waiting, type Why } from "./model";

type Raw = Record<string, unknown>;

/** What the phone kept, as far as it is a thing with fields at all. */
export const raw = (v: unknown): Raw | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : null;

export const whyFrom = (v: unknown): Why | null => WHYS.find((why) => why === v) ?? null;

/**
 * Pure and tested: the things that waited when the phone last wrote them, as far as they are
 * whole. `fields` reads a thing's words (null when they are not words of its kind), `thing` the
 * thing it was when the writing began, and `more` what the kind keeps beside them.
 */
export function waitingFrom<F extends object, T, More extends object>(
  v: unknown,
  fields: (v: unknown) => F | null,
  thing: (v: unknown) => T | null,
  more: (v: Raw) => More,
): (Waiting<F, T> & More)[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const w = raw(x);
    const words = fields(w?.fields);
    const base = w?.base ? thing(w.base) : null;
    // A change without what it changes could only write over the account's words.
    if (!w || !isText(w.id) || !words || (w.base && !base)) return [];
    const sent = Array.isArray(w.sent) ? w.sent.flatMap((s) => partOf(s, words)) : [];
    // Taken for gone: what it was written over, and when the account had last changed it.
    const was = w.was ? thing(w.was) : null;
    return [
      {
        id: w.id,
        fields: words,
        base,
        at: isText(w.at) ? w.at : "",
        sent,
        why: whyFrom(w.why),
        ...(was ? { was } : null),
        ...(isText(w.seen) ? { seen: w.seen } : null),
        ...more(w),
      },
    ];
  });
}

/** The words of `v` that are ones `words` has, too. */
function partOf<F extends object>(v: unknown, words: F): Partial<F>[] {
  const part = raw(v);
  if (!part) return [];
  const own = Object.keys(words).filter((k) => isText(part[k]) || part[k] === null);
  return own.length ? [Object.fromEntries(own.map((k) => [k, part[k]])) as Partial<F>] : [];
}
