import { useCallback, useEffect, useState, type Ref } from "react";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import type { PagedState } from "@/api/paged";
import { useWhenShown } from "@/routes/whenShown";

/** A row that has just come stands in its place by then. */
const ROW_DRAWN_MS = 300;
/** A row first drawn later than this had been scrolled away from: nobody is fetched back to it. */
const STILL_THERE_MS = 2000;

/** Follows Show more, from the press to the first of the rows that it brings. */
function goingOn() {
  let waits = false;
  let cameAt: number | null = null;
  const row: { current: ViewRef | null } = { current: null };
  return {
    pressed: () => {
      waits = true;
      cameAt = null;
    },
    /** The answer is here. Without rows there is nowhere to go on. */
    answered: (rowsCame: boolean) => {
      if (rowsCame) cameAt ??= Date.now();
      else waits = false;
    },
    /** The first new row is drawn (or gone again). */
    drawn: (node: ViewRef | null, inFront: boolean) => {
      row.current = node;
      if (!node || !waits) return;
      waits = false;
      if (!inFront || (cameAt !== null && Date.now() - cameAt > STILL_THERE_MS)) return;
      focusScreenReaderOn(row, ROW_DRAWN_MS);
    },
  };
}

/**
 * Show more, for every list that has it. The reading goes on where it was: the screen reader, which
 * stood on the button after the last row, is put on the first of the rows that came, and not left
 * on the button, which stands after all of them by then. `rowRef` is given to every row, and
 * `showMore` to the list's end (MoreFooter).
 */
export function useShowMore<T>(
  list: Pick<PagedState<T, unknown>, "items" | "loadingMore" | "loadMore">,
): { rowRef: (item: T) => Ref<ViewRef> | undefined; showMore: () => void } {
  const { items, loadingMore, loadMore } = list;
  const page = useWhenShown();
  const [going] = useState(goingOn);
  /** How many rows there were when Show more was pressed last. */
  const [from, setFrom] = useState<number | null>(null);
  const first = from === null ? undefined : items[from];
  const here = useCallback(
    (node: ViewRef | null) => going.drawn(node, page.current),
    [going, page],
  );
  const came = from !== null && items.length > from;
  useEffect(() => {
    if (from !== null && !loadingMore) going.answered(came);
  }, [from, came, loadingMore, going]);
  return {
    rowRef: (item) => (first !== undefined && item === first ? here : undefined),
    showMore: () => {
      going.pressed();
      setFrom(items.length);
      loadMore();
    },
  };
}
