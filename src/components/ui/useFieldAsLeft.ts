"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * On a slow connection a page is read and used before its script arrives, and nobody hears
 * what is done to a field until then. A box the reader ticked, and a screen reader called
 * ticked, was unticked again by the first render after that, with nothing saved and nothing
 * said. So when the script starts, `look` is handed the field (or the whole form) as the
 * reader left it, to take what differs as if it had been done just then.
 *
 * Where that sends something, the field needs `autoComplete="off"` (a menu needs it on a form
 * around it): what the browser puts back by itself, on a page gone back to, nobody asked for.
 */
export function useFieldAsLeft<T extends HTMLElement>(
  ref: RefObject<T | null>,
  look: (field: T) => void,
): void {
  const atStart = useRef(look);
  useEffect(() => {
    if (ref.current) atStart.current(ref.current);
  }, [ref]);
}
