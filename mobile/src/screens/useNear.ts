import { useCallback, useEffect, useRef, useState } from "react";

import { announce, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { ApiError } from "@/api/errors";
import { useT } from "@/i18n";
import {
  findParishesNear,
  moreParishesNear,
  nearLine,
  type NearList,
  type NearPlace,
  type NearProblem,
} from "./parishes";

/** Where the lookup of the parishes near the phone stands. */
export type Near =
  | { state: "idle" }
  | { state: "asking" }
  | { state: "problem"; problem: NearProblem }
  | {
      state: "done";
      place: NearPlace;
      list: NearList;
      loadingMore: boolean;
      moreError: ApiError | null;
      /** The first of the parishes that Show more brought last. */
      first?: string;
    };

/** A row that has just come stands in its place by then. */
const ROW_DRAWN_MS = 300;

/**
 * The parishes near the phone, for both pages that list them. `locate` looks for them, and says
 * that it does and what it found (a problem says itself, as a live Notice). `showMore` brings the
 * next ones; the screen reader, which stood on the button after the last one, goes on with the
 * first of them, so `rowRef` is given to every row of the list, by its parish's id.
 */
export function useNear(miles: boolean) {
  const t = useT();
  const [near, setNear] = useState<Near>({ state: "idle" });
  /** Goes up with each press that begins or ends a lookup: an answer to an earlier one is dropped. */
  const turn = useRef(0);
  const moreFor = useRef<number | null>(null);
  useEffect(() => () => void turn.current++, []);

  const row = useRef<ViewRef | null>(null);
  const goOn = useRef(false);
  const rowHere = useCallback((node: ViewRef | null) => {
    row.current = node;
    if (!node || !goOn.current) return;
    goOn.current = false;
    focusScreenReaderOn(row, ROW_DRAWN_MS);
  }, []);

  const locate = async () => {
    const mine = ++turn.current;
    setNear({ state: "asking" });
    announce(t("site:parishes.locate.locating"));
    const found = await findParishesNear();
    if (mine !== turn.current) return;
    if (typeof found === "string") {
      setNear({ state: "problem", problem: found });
      return;
    }
    setNear({ state: "done", ...found, loadingMore: false, moreError: null });
    announce(nearLine(t, found.list, miles));
  };

  const showMore = async () => {
    const mine = turn.current;
    if (near.state !== "done" || moreFor.current === mine) return;
    moreFor.current = mine;
    setNear({ ...near, loadingMore: true, moreError: null });
    const { place, list } = near;
    const longer = await moreParishesNear(place, list).catch((e: unknown) =>
      e instanceof ApiError ? e : new ApiError("offline", 0),
    );
    if (mine !== turn.current) return;
    moreFor.current = null;
    if (longer instanceof ApiError) {
      setNear({ ...near, loadingMore: false, moreError: longer });
      return;
    }
    const first = longer.items[list.items.length]?.id;
    goOn.current = first !== undefined;
    setNear({ state: "done", place, list: longer, loadingMore: false, moreError: null, first });
    // No others came: then this is the answer.
    if (first === undefined) announce(nearLine(t, longer, miles));
  };

  /** Away with the list: the directory is shown again. */
  const close = () => {
    turn.current++;
    setNear({ state: "idle" });
  };

  const first = near.state === "done" ? near.first : undefined;
  const rowRef = (id: string) => (id === first ? rowHere : undefined);
  return { near, locate, showMore, close, rowRef };
}
