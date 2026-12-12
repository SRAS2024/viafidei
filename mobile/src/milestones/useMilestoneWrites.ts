import { useCallback, useRef, useState, type RefObject } from "react";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { noLongerWaits, whenAccepted } from "@/account/afterAgreement";
import type { MilestoneFailure } from "@/api/milestones";
import type { ScreenHandle } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { showAgreement } from "@/sync/account";
import { isUnkept, type Saved } from "@/waiting/send";
import { toldReason } from "@/waiting/words";
import { recordPreset, removeMilestone, sendMilestoneAgain } from "./actions";
import { milestoneName, type Milestone, type MilestonePreset, type MilestoneTier } from "./model";
import type { MilestoneHere } from "./unsent";
import { removeFailure, savedWords, whyNotThere } from "./words";

/**
 * What is under way, one attempt at a time for each slug. It belongs to the page, not to the row
 * or the card that was pressed: the reader may look at another kind of milestone before the
 * answer comes, and finds it under way when they are back.
 */
function useUnderWay<How>() {
  // Current the moment a press takes it: the page as last drawn would still let a second press
  // in before it draws again.
  const now = useRef(new Map<string, How>());
  const [going, setGoing] = useState<ReadonlyMap<string, How>>(() => new Map());
  const start = useCallback((slug: string, how: How): boolean => {
    if (now.current.has(slug)) return false;
    now.current.set(slug, how);
    setGoing(new Map(now.current));
    return true;
  }, []);
  const end = useCallback((slug: string) => {
    now.current.delete(slug);
    setGoing(new Map(now.current));
  }, []);
  return { going, start, end };
}

/** A preset's row or a card on the page: where the cursor belongs once its notice has gone. */
export type Place = RefObject<ViewRef | null>;

export type Recording = {
  /**
   * The milestones that are on their way: "first" as they are recorded (the list has them once
   * it is known how that went), "again" when they waited before.
   */
  going: ReadonlyMap<string, "first" | "again">;
  record: (preset: MilestonePreset, row: Place) => void;
  /** Sends one that waits once more, from the button of the notice at `place`. */
  again: (milestone: Pick<Milestone, "tier" | "slug">, place: Place) => void;
};

/**
 * Recording a preset with one press, and sending one that waits again: what happened is said (the
 * row or the card shows it, and keeps the cursor). Held for the Terms & Conditions, they open
 * over the page, which comes back to the place however long the answer took; once they are
 * accepted, it is recorded without another press. `stillShown` tells whether the reader still
 * has the place in front of them, and `onUnavailable` is called when the server turns out to have
 * no milestones (the rows then leave the page, which says so).
 */
export function useRecording(
  page: ScreenHandle,
  onUnavailable: () => void,
  stillShown: (tier: MilestoneTier) => boolean,
): Recording {
  const t = useT();
  const { going, start, end } = useUnderWay<"first" | "again">();

  const send = useCallback(
    (
      { tier, slug }: Pick<Milestone, "tier" | "slug">,
      place: Place,
      pressed: "first" | "again",
      asked: () => Promise<Saved<MilestoneHere>>,
    ) => {
      const go = async (
        /** "accepted": the Terms & Conditions have just been, and have closed. */
        how: "first" | "again" | "accepted",
        run: () => Promise<Saved<MilestoneHere>>,
      ): Promise<void> => {
        if (!start(slug, how === "first" ? "first" : "again")) return;
        noLongerWaits(slug);
        const noticed = noticeStands();
        const result = await run();
        end(slug);
        if (result.ok) {
          haptics.success();
          const said = savedWords(t, result.value);
          if (how === "again" && stillShown(tier)) focusScreenReaderOn(place, 250);
          if (how === "first") announce(said);
          else announceAfterClosing(said);
          return;
        }
        const { failure } = result;
        if (failure === "signed_out") return;
        haptics.error();
        if (failure === "unavailable") {
          onUnavailable();
          return;
        }
        // That the phone cannot keep it says itself, as it comes to stand on the page.
        if (failure !== "notKept" || noticed) {
          announceAfterClosing(t(whyNotThere(tier, toldReason(failure, isUnkept(useMilestones)))));
        }
        if (failure === "agreement") {
          page.keepPress(place);
          whenAccepted(slug, () => void go("accepted", () => sendMilestoneAgain(slug)));
          showAgreement();
        }
      };
      void go(pressed, asked);
    },
    [t, page, start, end, onUnavailable, stillShown],
  );

  const record = useCallback(
    (preset: MilestonePreset, row: Place) => send(preset, row, "first", () => recordPreset(preset)),
    [send],
  );
  const again = useCallback(
    (milestone: Pick<Milestone, "tier" | "slug">, place: Place) =>
      send(milestone, place, "again", () => sendMilestoneAgain(milestone.slug)),
    [send],
  );
  return { going, record, again };
}

/** The page already says that the phone does not keep what waits (NotKeptNotice). */
const noticeStands = () => isUnkept(useMilestones) && useMilestones.getState().waiting.length > 0;

/** Why a milestone was not removed, by its slug, until it is asked for again. */
type Failures = Readonly<Record<string, MilestoneFailure>>;

/**
 * Removing a milestone, once the question has been answered. `removed` (the card's own) puts the
 * cursor on the next card, or on the heading when none is left, and says it; when the reader has
 * gone to another kind or page meanwhile (`stillShown`), it is only said. Why one was not removed
 * stays until it is answered again: its Try again keeps the cursor meanwhile.
 */
export function useRemoval(
  onUnavailable: () => void,
  stillShown: (tier: MilestoneTier) => boolean,
): {
  going: ReadonlyMap<string, true>;
  failures: Failures;
  remove: (milestone: MilestoneHere, removed: (said: string) => void) => void;
} {
  const t = useT();
  const { going, start, end } = useUnderWay<true>();
  const [failures, setFailures] = useState<Failures>({});

  const send = useCallback(
    async (milestone: MilestoneHere, removed: (said: string) => void) => {
      const { slug, tier } = milestone;
      if (!start(slug, true)) return;
      const result = await removeMilestone(milestone);
      const failure = result.ok || result.failure === "signed_out" ? null : result.failure;
      end(slug);
      setFailures(({ [slug]: _before, ...others }) =>
        failure ? { ...others, [slug]: failure } : others,
      );
      if (result.ok) {
        haptics.success();
        const said = t("milestones.said.removed", { name: milestoneName(milestone, t) });
        const { unavailable, waiting } = useMilestones.getState();
        if (unavailable) {
          // Only what waits is shown then, and its part of the page goes with the last one.
          if (waiting.length && stillShown(tier)) return removed(said);
          onUnavailable();
          return announceAfterClosing(said);
        }
        const some = milestonesHere(useMilestones.getState()).some((m) => m.tier === tier);
        const all = some ? said : `${said} ${t("milestones.none")}`;
        if (stillShown(tier)) removed(all);
        else announceAfterClosing(all);
      } else if (failure) {
        haptics.error();
        if (failure === "unavailable") onUnavailable();
        else announceAfterClosing(t(removeFailure(failure)));
      }
    },
    [t, start, end, onUnavailable, stillShown],
  );

  const remove = useCallback(
    (milestone: MilestoneHere, removed: (said: string) => void) => void send(milestone, removed),
    [send],
  );
  return { going, failures, remove };
}
