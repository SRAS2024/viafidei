import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import type { MilestoneFailure } from "@/api/milestones";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { AFTER_REMOVAL_MS } from "@/mycontent/removal";
import { useMilestones } from "@/store/milestones";
import { recordPreset, removeMilestone } from "./actions";
import { agreementWaits, showAgreement } from "./agreement";
import { milestoneName, type Milestone, type MilestonePreset, type MilestoneTier } from "./model";
import { AFTER_RETURN_MS, say, usePageSay } from "./say";
import { failureKey } from "./words";

/** What is under way and what did not work, by key (a preset's slug, a milestone's id). */
export type Attempts = {
  going: ReadonlySet<string>;
  failures: Readonly<Record<string, MilestoneFailure>>;
};

/**
 * One attempt at a time for each key. They belong to the page, not to the row or the card that
 * was pressed: the reader may look at another kind of milestone before the answer comes, and
 * finds it under way, or the reason it did not work, when they are back.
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
    setFailures(({ [key]: _tried, ...others }) => others);
    return true;
  }, []);
  const end = useCallback((key: string, failure: MilestoneFailure | null) => {
    now.current.delete(key);
    setGoing(new Set(now.current));
    if (failure) setFailures((f) => ({ ...f, [key]: failure }));
  }, []);
  return { going, failures, start, end };
}

/**
 * Recording a preset with one press: what happened is said (the row shows it, and keeps the
 * cursor). Held for the Terms & Conditions, they open over the page; accepted there, what was
 * pressed is recorded without another press. `returnHere` has the page come back to the row that
 * was pressed, however long the answer took; `onUnavailable` is called when the server turns out
 * to have no milestones (the rows then leave the page).
 */
export function useRecording(onUnavailable: () => void): Attempts & {
  record: (preset: MilestonePreset, returnHere: () => void) => void;
} {
  const t = useT();
  const tell = usePageSay();
  const { going, failures, start, end } = useAttempts();
  const held = useRef(new Map<string, { preset: MilestonePreset; returnHere: () => void }>());

  const send = useCallback(
    async (preset: MilestonePreset, returnHere: () => void) => {
      if (!start(preset.slug)) return;
      held.current.delete(preset.slug);
      const result = await recordPreset(preset);
      const failure = result.ok || result.failure === "gone" ? null : result.failure;
      end(preset.slug, failure);
      if (result.ok) {
        haptics.success();
        tell(t("milestones.said.recorded", { name: t(preset.name) }));
        return;
      }
      if (!failure) return;
      haptics.error();
      if (failure === "unavailable") {
        onUnavailable();
        return;
      }
      const words = t(failureKey("record", failure));
      if (failure === "agreement") {
        held.current.set(preset.slug, { preset, returnHere });
        returnHere();
        if (showAgreement()) {
          say(words, AFTER_RETURN_MS);
          return;
        }
      }
      tell(words);
    },
    [t, tell, start, end, onUnavailable],
  );

  // Back on the page with the Terms & Conditions accepted: what waited for them is recorded.
  useFocusEffect(
    useCallback(() => {
      if (agreementWaits()) return;
      for (const waiting of [...held.current.values()]) {
        void send(waiting.preset, waiting.returnHere);
      }
    }, [send]),
  );

  const record = useCallback(
    (preset: MilestonePreset, returnHere: () => void) => void send(preset, returnHere),
    [send],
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
      // The question has just closed, and the cursor is on its way back to the card.
      const notBefore = Date.now() + AFTER_REMOVAL_MS;
      const result = await removeMilestone(milestone.id);
      const failure = result.ok || result.failure === "gone" ? null : result.failure;
      end(milestone.id, failure);
      if (result.ok) {
        haptics.success();
        const some = useMilestones.getState().items.some((m) => m.tier === milestone.tier);
        const said = t("milestones.said.removed", { name: milestoneName(milestone, t) });
        const all = some ? said : `${said} ${t("milestones.none")}`;
        if (stillShown(milestone.tier)) removed(all);
        else say(all, notBefore - Date.now());
      } else if (failure) {
        haptics.error();
        if (failure === "unavailable") onUnavailable();
        else say(t(failureKey("remove", failure)), notBefore - Date.now());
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
