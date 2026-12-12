import { useCallback, useState, type ComponentProps, type RefObject } from "react";

import type { ViewRef } from "@/a11y";
import { Card, useScreenFocus } from "@/components";

/** The cards of a page that are drawn now, by id, and what to fall back on when none is. */
export type ReturnCards = {
  nodes: Map<string, ViewRef>;
  fallback: RefObject<ViewRef | null>;
};

export function useReturnCards(fallback: RefObject<ViewRef | null>): ReturnCards {
  const [nodes] = useState(() => new Map<string, ViewRef>());
  return { nodes, fallback };
}

/**
 * Pure and tested: where the screen reader goes when the page opened from the card `id` closes:
 * that card; when it has gone (its goal was finished, archived or deleted there) the next card
 * of its list that is still drawn, else the one before it, else the fallback.
 */
export function returnTarget(
  cards: ReturnCards,
  ids: readonly string[],
  id: string,
): RefObject<ViewRef | null> {
  const at = ids.indexOf(id);
  const order = [id, ...ids.slice(at + 1), ...ids.slice(0, Math.max(at, 0)).reverse()];
  return {
    get current() {
      for (const one of order) {
        const node = cards.nodes.get(one);
        if (node) return node;
      }
      return cards.fallback.current;
    },
  };
}

/** A card that opens a page of its own, on which what it shows may go (returnTarget). */
export function ReturnCard({
  id,
  ids,
  cards,
  onPress,
  ...card
}: Omit<ComponentProps<typeof Card>, "ref" | "onPress"> & {
  id: string;
  /** The cards of its list, in order. */
  ids: readonly string[];
  cards: ReturnCards;
  onPress: () => void;
}) {
  const screen = useScreenFocus();
  const { nodes } = cards;
  const ref = useCallback(
    (node: ViewRef | null) => {
      if (node) nodes.set(id, node);
      else nodes.delete(id);
    },
    [nodes, id],
  );
  return (
    <Card
      {...card}
      ref={ref}
      onPress={() => {
        screen?.notePress(returnTarget(cards, ids, id));
        onPress();
      }}
    />
  );
}
