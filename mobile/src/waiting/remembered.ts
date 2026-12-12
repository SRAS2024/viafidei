/**
 * A list put together from parts of a store, for its pages to read (useJournals(journalsHere)):
 * the same list as long as the parts are the same ones, so a page draws again only when one of
 * them has changed (a new list at each look would never come to rest).
 */
export function remembered<Parts extends readonly unknown[], Made>(
  make: (...parts: Parts) => Made,
): (...parts: Parts) => Made {
  let last: { parts: Parts; made: Made } | null = null;
  return (...parts) => {
    if (!last || parts.some((part, i) => part !== last!.parts[i])) {
      last = { parts, made: make(...parts) };
    }
    return last.made;
  };
}
