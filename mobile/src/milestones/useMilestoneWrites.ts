import { useCallback, useRef, useState, type RefObject } from "react";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { noLongerWaits, whenAccepted } from "@/account/afterAgreement";
import type { MilestoneFailure } from "@/api/milestones";
import type { ScreenHandle } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useMilestones } from "@/store/milestones";
import { showAgreement } from "@/sync/account";
import { recordPreset, removeMilestone } from "./actions";
import { milestoneName, type Milestone, type MilestonePreset, type MilestoneTier } from "./model";
import { failureKey } from "./words";

/** What is under way and what did not work, by key (a preset's slug, a milestone's id). */
export type Attempts = {
  going: ReadonlySet<string>;
  failures: Readonly<Record<string, MilestoneFailure>>;
};

/**
 * One attempt at a time for each key. They belong to the page, not to the row or the card that
 * was pressed: the reader may look at another kind of milestone before the answer comes, and
 * finds it under way, or the reason it did not work, when they are back. Why one did not work
 * stays until it is answered again: its Try again keeps the cursor meanwhile.
 */
function useAttempts() {
  // Current the moment a press takes it: the page as last drawn would still let a second press
  // in before it draws again.
  const now = useRef(new Set<string>());
  const [going, setGoing] = useState<Attempts["going"]>(() => new Set());
  const [failures, setFailures] = useState<Attempts["failures"]>({});
  const start = useCallback((key: string): boolean => {
    if (now.current.has(key)) return false;
    now.current.add(key);
    setGoing(new Set(now.current));
    return true;
  }, []);
  const end = useCallback((key: string, failure: MilestoneFailure | null) => {
    now.current.delete(key);
    setGoing(new Set(now.current));
    setFailures(({ [key]: _before, ...others }) =>
      failure ? { ...others, [key]: failure } : others,
    );
  }, []);
  return { going, failures, start, end };
}

/** A preset's row on the page: where the cursor belongs while its milestone is recorded. */
export type Row = RefObject<ViewRef | null>;

export type Recording = Attempts & {
  /** `again`: pressed on the notice under the row, which goes once it is recorded. */
  record: (preset: MilestonePreset, row: Row, again?: boolean) => void;
};

/**
 * Recording a preset with one press: what happened is said (the row shows it, and keeps the
 * cursor). Held for the Terms & Conditions, they open over the page, which comes back to the row
 * however long the answer took; once they are accepted, what was pressed is recorded without
 * another press. `stillShown` tells whether the reader still has the row in front of them, and
 * `onUnavailable` is called when the server turns out to have no milestones (the rows then leave
 * the page, which says so).
 */
export function useRecording(
  page: ScreenHandle,
  onUnavailable: () => void,
  stillShown: (tier: MilestoneTier) => boolean,
): Recording {
  const t = useT();
  const { going, failures, start, end } = useAttempts();

  const record = useCallback(
    (preset: MilestonePreset, row: Row, again = false) => {
      /** `waited`: the Terms & Conditions have just been accepted, and have closed. */
      const send = async (waited: boolean) => {
        if (!start(preset.slug)) return;
        noLongerWaits(preset.slug);
        const result = await recordPreset(preset);
        const failure = result.ok || result.failure === "signed_out" ? null : result.failure;
        end(preset.slug, failure);
        if (result.ok) {
          haptics.success();
          const said = t("milestones.said.recorded", { name: t(preset.name) });
          if (again && !waited && stillShown(preset.tier)) focusScreenReaderOn(row, 250);
          if (again || waited) announceAfterClosing(said);
          else announce(said);
          return;
        }
        if (!failure) return;
        haptics.error();
        if (failure === "unavailable") {
          onUnavailable();
          return;
        }
        announceAfterClosing(t(failureKey("record", failure)));
        if (failure === "agreement") {
          page.keepPress(row);
          whenAccepted(preset.slug, () => void send(true));
          showAgreement();
        }
      };
      void send(false);
    },
    [t, page, start, end, onUnavailable, stillShown],
  );
  return { going, failures, record };
}

/**
 * Removing a milestone, once the question has been answered. `removed` (the card's own) puts the
 * cursor on the next card, or on the heading when none is left, and says it; when the reader has
 * gone to another kind or page meanwhile (`stillShown`), it is only said.
 */
export function useRemoval(
  onUnavailable: () => void,
  stillShown: (tier: MilestoneTier) => boolean,
): Attempts & { remove: (milestone: Milestone, removed: (said: string) => void) => void } {
  const t = useT();
  const { going, failures, start, end } = useAttempts();

  const send = useCallback(
    async (milestone: Milestone, removed: (said: string) => void) => {
      if (!start(milestone.id)) return;
      const result = await removeMilestone(milestone.id);
      const failure = result.ok || result.failure === "signed_out" ? null : result.failure;
      end(milestone.id, failure);
      if (result.ok) {
        haptics.success();
        const some = useMilestones.getState().items.some((m) => m.tier === milestone.tier);
        const said = t("milestones.said.removed", { name: milestoneName(milestone, t) });
        const all = some ? said : `${said} ${t("milestones.none")}`;
        if (stillShown(milestone.tier)) removed(all);
        else announceAfterClosing(all);
      } else if (failure) {
        haptics.error();
        if (failure === "unavailable") onUnavailable();
        else announceAfterClosing(t(failureKey("remove", failure)));
      }
    },
    [t, start, end, onUnavailable, stillShown],
  );

  const remove = useCallback(
    (milestone: Milestone, removed: (said: string) => void) => void send(milestone, removed),
    [send],
  );
  return { going, failures, remove };
}
