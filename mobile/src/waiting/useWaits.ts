import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import { announce, announceAfterClosing, type ViewRef } from "@/a11y";
import { useOnePress } from "@/components/onePress";
import type { ScreenHandle } from "@/components/Screen";
import { haptics } from "@/feedback/haptics";
import { useAccount } from "@/store/account";
import { useNotKept, type NamedStore } from "@/store/phone";
import { whyNow, type Waits } from "./model";
import { isUnkept, type Saved } from "./send";
import { useOnceAccepted } from "./useOnceAccepted";
import { toldReason } from "./words";

/** Why something is not in the account, as its page says it. */
export type NotThere = Exclude<Saved<never>, { ok: true } | { failure: "signed_out" }>["failure"];

/** What a button of the page asks for. */
export type Asked<T> = {
  run: () => Promise<Saved<T>>;
  /** What is said once it is saved, in the account or here. */
  saved: (thing: T) => string;
  /** Sends what waits as `id` once more: the Terms & Conditions are accepted. */
  again: (id: string) => Promise<Saved<T>>;
  /** Its own words for what stood in the way, where it makes something else of what waits. */
  reason?: (why: NotThere) => string;
  /** The control itself, for one that stays on the page when it is done. */
  control?: RefObject<ViewRef | null>;
};

/**
 * What the page of something that waits says of it, and how the member goes on from there
 * (WaitsNotice draws it). Why it is not in the account is said as the page opens; so is what
 * comes of a button, and the screen reader goes to the page's heading when that button goes with
 * its notice. When it goes to the account by itself while the page is open, that is said too.
 */
export function useWaits({
  waits: here,
  stillWaits,
  store,
  calm,
  reason,
  went,
  page,
  shown,
  busy: elsewhere = false,
}: {
  /** How the thing stands, as the page draws it; undefined: it is all in the account. */
  waits: Waits | undefined;
  /** Whether it waits at this moment. */
  stillWaits: () => boolean;
  /** The store that keeps it. */
  store: NamedStore;
  /** The words while nothing but the internet (or its goal) is in the way. */
  calm: (waits: Waits) => string;
  reason: (why: NotThere) => string;
  /** What is said when it has gone to the account by itself. */
  went: string;
  page: ScreenHandle;
  shown: RefObject<boolean>;
  /** Something else is asked for on the page, which tells what came of it. */
  busy?: boolean;
}) {
  const newPress = useOnePress();
  const onceAccepted = useOnceAccepted();
  const held = useAccount((s) => s.agreementRequired);
  const unkept = useNotKept(store);
  // What is asked for is under way: the notice stays as it was, with the button that was pressed.
  const [doing, setDoing] = useState<{ of: string; waits: Waits | null } | null>(null);
  const waits = doing ? doing.waits : (here ?? null);
  const why = waits && whyNow(waits.why, held);
  const because = toldReason(why, waits !== null && unkept);
  const text = because ? reason(because) : waits && calm(waits);
  useSaidOnce(because && text);

  const busy = useRef(false);
  /** The page has said, or is about to say, what became of it. */
  const told = useRef(false);
  const waited = useRef(Boolean(here));
  useEffect(() => {
    const gone = waited.current && !here;
    waited.current = Boolean(here);
    if (!gone) return;
    if (!told.current && !elsewhere && shown.current) announceAfterClosing(went);
    told.current = false;
  }, [here, elsewhere, shown, went]);

  const go = async <T>(of: string, asked: Asked<T>): Promise<void> => {
    if (busy.current) return;
    busy.current = told.current = true;
    setDoing({ of, waits: here ?? null });
    const result = await asked.run();
    busy.current = false;
    setDoing(null);
    const still = stillWaits();
    // It has gone, and the page has not drawn that yet: what follows tells it.
    told.current = waited.current && !still;
    if (!result.ok && result.failure === "signed_out") return;
    if (result.ok) haptics.success();
    else haptics.error();
    const words = result.ok
      ? asked.saved(result.value)
      : (asked.reason ?? reason)(toldReason(result.failure, isUnkept(store)));
    if (result.ok && asked.control) {
      announce(words);
      return;
    }
    // The button has gone, or only says something else now; a new reason says itself.
    if (shown.current && (result.ok || !still)) page.focusHeading(250);
    if (result.ok || !still || words === text) announceAfterClosing(words);
    if (!result.ok && result.failure === "agreement") {
      // Shown now; once they are accepted, what waits goes on.
      const { id } = result;
      page.keepPress(asked.control);
      onceAccepted(id, () => void go(of, { ...asked, run: () => asked.again(id) }));
    }
  };

  return {
    /** How it stands, as the page says it now; null: it is all in the account. */
    waits,
    why,
    text: text ?? "",
    /** The button whose answer is on its way. */
    doing: doing?.of ?? null,
    go,
    /** For a button of the notice: which one it is, and what it asks for. */
    pressed:
      <T>(of: string, asked: Asked<T>) =>
      () => {
        if (newPress()) void go(of, asked);
      },
    /** What waits is let go of (`run`), and `words` say so. */
    letGo: (run: () => void, words: string) => {
      told.current = true;
      run();
      if (shown.current) page.focusHeading(250);
      announceAfterClosing(words);
    },
  };
}

/** How long a page that opens takes until its name has been said. */
const NAMED_MS = 750;

/**
 * Says `text` (null: nothing) once, as soon as the page is the one in front: what comes to stand
 * on it while a form is open over it is said when the member is back.
 */
function useSaidOnce(text: string | null): void {
  const said = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!text) said.current = null;
      if (!text || said.current === text) return undefined;
      const id = setTimeout(() => {
        said.current = text;
        announce(text);
      }, NAMED_MS);
      return () => clearTimeout(id);
    }, [text]),
  );
}

/** What useWaits gives: for the parts of a page. */
export type PageWaits = ReturnType<typeof useWaits>;
