import { useRef, useState, type RefObject } from "react";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { useAfterAgreement } from "@/account/afterAgreement";
import { useOnePress, type ScreenHandle } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useAccount } from "@/store/account";
import { findGoal, useGoals } from "@/store/goals";
import { needsMember, type Why } from "@/waiting/model";
import type { GoalProblem, Outcome } from "./actions";
import { waitsOf } from "./model";
import { actionFailure } from "./words";

/** Something asked of the server on a goal's page. */
export type GoalAction = {
  /** Which control it is, so that one shows that it is under way. */
  of: string;
  run: () => Promise<Outcome>;
  /**
   * It is done: gives what is said. With the page still in front (`shown`), an action whose
   * control goes with it also puts the screen reader where it belongs now.
   */
  done: (shown: boolean) => string;
  /** The control itself, for an action after which the page and the control stay. */
  control?: RefObject<ViewRef | null>;
};

/**
 * Why what was written of the goal is not in the account, as its page says it over the goal's
 * words (GoalWaits); null where nothing but the internet is in the way, or where it is all there.
 */
function toldAbove(id: string): Why | null {
  const goal = findGoal(useGoals.getState(), id);
  const waits = goal && waitsOf(goal);
  if (!waits) return null;
  return waits.why ?? (useAccount.getState().agreementRequired ? "agreement" : null);
}

export type GoalActions = {
  /** The control whose action is under way. */
  doing: string | null;
  /** The last one asked for, when it could not be done. */
  failed: { action: GoalAction; failure: GoalProblem } | null;
  go: (action: GoalAction) => Promise<void>;
  /** `failed` once more, from its notice. */
  again: () => void;
  /** Asked at each press of a button of the page: not for the second half of a double press. */
  newPress: () => boolean;
};

/**
 * What is asked for on one goal's page: one thing at a time (a second press before the page
 * draws again is the same press). One that cannot be done says why at once, and the page keeps
 * it with Try again. One the Agreement holds back opens the Agreement, and is done once that is
 * accepted. What was written of the goal goes first; where the member has to settle something
 * about it before, the page says so over its words, with what can be done, and the screen reader
 * is put on the heading above that. An answer that comes when another page is in front (`shown`)
 * is said, and moves nothing. Nothing is said that a move of the screen reader would cut off (a question closing,
 * the page closing, the Agreement opening, the control going): it is said after.
 */
export function useGoalActions(
  id: string,
  page: ScreenHandle,
  shown: RefObject<boolean>,
): GoalActions {
  const t = useT();
  const [doing, setDoing] = useState<string | null>(null);
  const [failed, setFailed] = useState<GoalActions["failed"]>(null);
  const busy = useRef(false);
  const newPress = useOnePress();
  const afterAgreement = useAfterAgreement();

  /** `again`: from its notice, or once the Agreement is accepted. */
  const run = async (action: GoalAction, again: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setDoing(action.of);
    setFailed((before) => (before?.action === action ? before : null));
    const before = toldAbove(id);
    const result = await action.run();
    busy.current = false;
    setDoing(null);
    const inFront = shown.current;
    if (result.ok) {
      setFailed(null);
      const said = action.done(inFront);
      if (inFront && action.control && !again) {
        announce(said);
        return;
      }
      // Try again has gone with its notice.
      if (inFront && action.control) focusScreenReaderOn(action.control, 250);
      announceAfterClosing(said);
      return;
    }
    const { failure } = result;
    // Signed out: there is nobody to tell. The goal has gone: the page says so in its place.
    if (failure === "signed_out" || !findGoal(useGoals.getState(), id)) return;
    haptics.error();
    const told = toldAbove(id);
    const above = told === failure;
    const first = above && needsMember(told);
    if (!first) setFailed({ action, failure });
    // A reason that has just come to stand over the goal says itself.
    if (!above || before === told) announceAfterClosing(t(actionFailure(failure)));
    // Finished elsewhere, the page now shows a finished goal, without the control pressed.
    if (inFront && failure !== "agreement" && (first || failure === "completed")) {
      page.focusHeading(250);
    }
    if (failure === "agreement") {
      page.keepPress(again ? action.control : undefined);
      afterAgreement(() => void run(action, true));
    }
  };

  return {
    doing,
    failed,
    go: (action) => run(action, false),
    again: () => {
      if (failed && newPress()) void run(failed.action, true);
    },
    newPress,
  };
}
