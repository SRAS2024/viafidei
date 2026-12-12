import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { announce, announceAfterClosing } from "@/a11y";

/**
 * A page that comes (or comes back) puts the cursor where it belongs (450 ms), and what closed
 * over it has had its say (750 ms): what is said this much later is heard whole.
 */
export const AFTER_RETURN_MS = 900;

/** Says `text` once, after `delayMs` when something else is to be heard first. Gives a cancel. */
export function say(text: string, delayMs = 0): () => void {
  if (delayMs > 0) return announceAfterClosing(text, delayMs);
  announce(text);
  return () => undefined;
}

/**
 * What a page says: at once, or, while the page has only just come, after the cursor has been
 * put on its heading (which would cut it off).
 */
export function usePageSay(): (text: string) => () => void {
  // Counted from the first drawing too: the page's own effects come before its focus is known.
  const [opened] = useState(() => Date.now() + AFTER_RETURN_MS);
  const from = useRef(opened);
  useFocusEffect(
    useCallback(() => {
      from.current = Date.now() + AFTER_RETURN_MS;
    }, []),
  );
  return useCallback((text: string) => say(text, from.current - Date.now()), []);
}
