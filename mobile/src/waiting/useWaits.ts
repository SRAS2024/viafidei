import { useEffect, useRef, useState, type RefObject } from "react";

import { announce, announceAfterClosing, type ViewRef } from "@/a11y";
import { afterPrayer } from "@/a11y/prayerQuiet";
import { useOnePress } from "@/components/onePress";
import type { ScreenHandle } from "@/components/Screen";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
import { useAccount } from "@/store/account";
import { useNotKept, type NamedStore } from "@/store/phone";
import { whyNow, type Waits } from "./model";
import { isUnkept, leftAsItWas, type Saved } from "./send";
import { useOnceAccepted } from "./useOnceAccepted";
import { useWatched } from "./watched";
import { networkReason, pressReason, toldReason } from "./words";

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
  id,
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
  /** The thing that the page is about. */
  id: string;
  /** How it stands, as the page draws it; undefined: it is all in the account. */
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
  const t = useT();
  const newPress = useOnePress();
  const onceAccepted = useOnceAccepted();
  useWatched(id);
  const held = useAccount((s) => s.agreementRequired);
  const unkept = useNotKept(store);
  // Its words follow the network (round 4, round 2: src/waiting/words.ts asNetworkIs).
  useOfflineNow();
  // What is asked for is under way: the notice stays as it was, with the button that was pressed.
  const [doing, setDoing] = useState<{ of: string; waits: Waits | null } | null>(null);
  const waits = doing ? doing.waits : (here ?? null);
  const why = waits && whyNow(waits.why, held);
  const because = toldReason(why, waits !== null && unkept);
  const text = because ? reason(because) : waits && calm(waits);

  const busy = useRef(false);
  /** The page has said, or is about to say, what became of it. */
  const told = useRef(false);
  const waited = useRef(Boolean(here));
  useEffect(() => {
    const gone = waited.current && !here;
    waited.current = Boolean(here);
    if (!gone) return;
    // Round 8, lane quiet: it went by itself (the network back): never said over a prayer; said
    // once it pauses or ends, if the page is still shown.
    if (!told.current && !elsewhere && shown.current) {
      afterPrayer(
        () => void announceAfterClosing(went),
        () => shown.current,
      );
    }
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
    // Nothing was sent (1.5: no answer came; polish lane data: or what was asked first was refused,
    // too many at once or a fault of the server): what waits is as it was, and so is its notice.
    const asItWas = leftAsItWas(result);
    const words = result.ok
      ? asked.saved(result.value)
      : asItWas
        ? t(pressReason(result.failure))
        : (asked.reason ?? reason)(toldReason(result.failure, isUnkept(store)));
    if (result.ok && asked.control) {
      announce(words);
      return;
    }
    // The button has gone with its notice; where that stays, it hands the screen reader on
    // itself, and a new reason says itself too. Left as it was, only these words say what became
    // of the press.
    if (shown.current && !still) page.focusHeading(250);
    if (result.ok || !still || words === text || asItWas) announceAfterClosing(words);
    if (!result.ok && result.failure === "agreement") {
      // Shown now; once they are accepted, what waits goes on.
      const { id: savedAs } = result;
      page.keepPress(asked.control);
      onceAccepted(savedAs, () => void go(of, { ...asked, run: () => asked.again(savedAs) }));
    }
  };

  return {
    /** How it stands, as the page says it now; null: it is all in the account. */
    waits,
    why,
    text: text ?? "",
    /** Why it is not there is said as it comes to stand on the page. */
    live: because !== null,
    /** What makes those words new: a change of the network alone is drawn, not said again. */
    sayKey: networkReason(because) ? because : undefined,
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

/** What useWaits gives: for the parts of a page. */
export type PageWaits = ReturnType<typeof useWaits>;
