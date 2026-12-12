import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { announce, moveCursor, type ViewRef } from "@/a11y";

/**
 * After a card is removed the cursor moves this much later: the question (an alert) has
 * closed and the screen reader has put its cursor back, and the card has gone.
 */
export const AFTER_REMOVAL_MS = 750;

/**
 * Pure and tested: the card the screen reader goes to when `removed` goes: the next card of
 * its part, else the one before it; null when it was the part's only card (its heading).
 */
export function neighbour(ids: readonly string[], removed: string): string | null {
  const i = ids.indexOf(removed);
  if (i === -1) return null;
  return ids[i + 1] ?? ids[i - 1] ?? null;
}

type PartCards = {
  /** The part's cards, in their order on the page. */
  ids: readonly string[];
  heading: RefObject<ViewRef | null>;
  cards: Map<string, RefObject<ViewRef | null>>;
};

const PartCardsContext = createContext<PartCards | null>(null);

/** A list whose cards can be removed (the Saved pages, Favorites, Downloads, Milestones). */
export function RemovablePart({
  ids,
  heading,
  children,
}: {
  ids: readonly string[];
  heading: RefObject<ViewRef | null>;
  children: ReactNode;
}) {
  const [cards] = useState(() => new Map<string, RefObject<ViewRef | null>>());
  const value = useMemo(() => ({ ids, heading, cards }), [ids, heading, cards]);
  return <PartCardsContext value={value}>{children}</PartCardsContext>;
}

/**
 * A removable card's place for the screen reader (1.2, F57). `ref` goes on the card's one
 * stop; `removed(said)` is called once the card has been removed: in a part, the cursor goes
 * to the next card (or the one before it, or the part's heading when none is left), and then
 * `said` is said, so the cursor is never left on a card that is gone. The last card of a filter
 * leaves neither: the list is whole again by then, and the cursor goes to its first card.
 */
export function useRemovableCard(id: string): {
  ref: RefObject<ViewRef | null>;
  removed: (said: string) => void;
} {
  const part = use(PartCardsContext);
  const ref = useRef<ViewRef>(null);
  useEffect(() => {
    if (!part) return undefined;
    part.cards.set(id, ref);
    return () => {
      if (part.cards.get(id) === ref) part.cards.delete(id);
    };
  }, [part, id]);
  const removed = (said: string) => {
    if (!part) {
      announce(said);
      return;
    }
    const { cards, heading } = part;
    const next = neighbour(part.ids, id);
    moveCursor(
      () =>
        (next ? cards.get(next)?.current : null) ??
        heading.current ??
        [...cards.values()].find((card) => card.current)?.current,
      AFTER_REMOVAL_MS,
    );
    announce(said);
  };
  return { ref, removed };
}
