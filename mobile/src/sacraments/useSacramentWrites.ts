import { use, useCallback, useRef, useState, type RefObject } from "react";

import { announce, announceAfterClosing, ScreenFocusContext, type ViewRef } from "@/a11y";
import { noLongerWaits, whenAccepted } from "@/account/afterAgreement";
import type { MilestoneFailure } from "@/api/milestones";
import { haptics } from "@/feedback/haptics";
import { useT, type Translate } from "@/i18n";
import { recordPreset, removeMilestone, sendMilestoneAgain } from "@/milestones/actions";
import type { MilestonePreset } from "@/milestones/model";
import type { MilestoneHere } from "@/milestones/unsent";
import { removeFailure, whyNotThere } from "@/milestones/words";
import { offlineNow } from "@/offline/network";
import { milestonesHere, useMilestones } from "@/store/milestones";
import { showAgreement } from "@/sync/account";
import { isUnkept, type Saved } from "@/waiting/send";
import { asNetworkIs, toldReason } from "@/waiting/words";
import { degreeOf, degreeSlug, isOrders, ordersPreset, type Degree } from "./received";

type Place = RefObject<ViewRef | null>;
type NotSaved = Extract<Saved<MilestoneHere>, { ok: false }>;

/**
 * Pure and tested: what is said once `preset` is added ("Added to your sacraments: Baptism."), or
 * once Holy Orders is `changed` to its order ("Ordination changed: Priest."); one that only this
 * phone has yet says so too.
 */
export function addedWords(
  t: Translate,
  preset: MilestonePreset,
  milestone: Pick<MilestoneHere, "waits">,
  changed = false,
  offline = offlineNow(),
): string {
  const degree = changed ? degreeOf(preset.slug) : null;
  const said = degree
    ? t("sacraments.orders.changed", { degree: t(`site:label.role.${degree}`) })
    : t("sacraments.said.added", { title: t(preset.name) });
  return milestone.waits ? `${said} ${t(asNetworkIs("waits.saved", offline))}` : said;
}

/** Removes the member's other degrees of Holy Orders (and 1.4's without one); why one stayed. */
async function removeOtherOrders(kept: Degree): Promise<MilestoneFailure | null> {
  const others = milestonesHere(useMilestones.getState()).filter(
    (m) => isOrders(m) && m.slug !== degreeSlug(kept),
  );
  for (const milestone of others) {
    const result = await removeMilestone(milestone);
    if (!result.ok && result.failure !== "signed_out") return result.failure;
  }
  return null;
}

/**
 * Adding and removing a received sacrament from its page (1.5), one change at a time (`busy`
 * meanwhile). It is the Milestones page's own recording and removal (src/milestones/actions.ts):
 * what has to wait for the internet waits on this phone and goes by itself, and what the account
 * holds for the Terms & Conditions opens them, and is added without another press once they are
 * accepted; the screen reader then comes back to `place`. What happened is said.
 */
export function useSacramentWrites(place: Place) {
  const t = useT();
  const screen = use(ScreenFocusContext);
  const now = useRef(false);
  const [busy, setBusy] = useState(false);

  const once = useCallback(async (task: () => Promise<void>) => {
    if (now.current) return;
    now.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      now.current = false;
      setBusy(false);
    }
  }, []);

  /**
   * Why it was not added is said (`say`); held for the Terms & Conditions, they open, and it is
   * said once they are in front (as the Milestones page does).
   */
  const notAdded = useCallback(
    (
      result: NotSaved,
      preset: MilestonePreset,
      onAccepted: () => void,
      say: (s: string) => void,
    ) => {
      if (result.failure === "signed_out") return;
      haptics.error();
      const why = t(whyNotThere("sacrament", toldReason(result.failure, isUnkept(useMilestones))));
      if (result.failure !== "agreement") {
        say(why);
        return;
      }
      announceAfterClosing(why);
      screen?.keepPress?.(place);
      whenAccepted(preset.slug, onAccepted);
      showAgreement();
    },
    [t, screen, place],
  );

  /** Sent again once the Terms & Conditions are accepted; `then` follows when it is added. */
  const afterAccepting = useCallback(
    (preset: MilestonePreset, changed: boolean, then?: () => Promise<unknown>) => () =>
      void once(async () => {
        const result = await sendMilestoneAgain(preset.slug);
        if (!result.ok) {
          if (result.failure === "signed_out") return;
          haptics.error();
          announceAfterClosing(
            t(whyNotThere("sacrament", toldReason(result.failure, isUnkept(useMilestones)))),
          );
          return;
        }
        await then?.();
        haptics.success();
        announceAfterClosing(addedWords(t, preset, result.value, changed));
      }),
    [t, once],
  );

  /** Adds one of the six. */
  const add = useCallback(
    (preset: MilestonePreset) =>
      once(async () => {
        noLongerWaits(preset.slug);
        const result = await recordPreset(preset);
        if (result.ok) {
          haptics.success();
          announce(addedWords(t, preset, result.value));
          return;
        }
        notAdded(result, preset, afterAccepting(preset, false), announce);
      }),
    [t, once, notAdded, afterAccepting],
  );

  /**
   * Holy Orders by `degree`: recorded first, so nothing is lost, then the other degrees are
   * removed. Said after the sheet has closed.
   */
  const choose = useCallback(
    (degree: Degree, hadOne: boolean) =>
      once(async () => {
        const preset = ordersPreset(degree);
        noLongerWaits(preset.slug);
        const result = await recordPreset(preset);
        if (!result.ok) {
          notAdded(
            result,
            preset,
            afterAccepting(preset, hadOne, () => removeOtherOrders(degree)),
            announceAfterClosing,
          );
          return;
        }
        const stayed = await removeOtherOrders(degree);
        haptics.success();
        const said = addedWords(t, preset, result.value, hadOne);
        announceAfterClosing(stayed ? `${said} ${t(removeFailure(stayed))}` : said);
      }),
    [t, once, notAdded, afterAccepting],
  );

  /** Removes these (once the question was answered), then says so by `name`. */
  const remove = useCallback(
    (milestones: readonly MilestoneHere[], name: string) =>
      once(async () => {
        for (const milestone of milestones) {
          const result = await removeMilestone(milestone);
          if (result.ok) continue;
          if (result.failure === "signed_out") return;
          haptics.error();
          announceAfterClosing(t(removeFailure(result.failure)));
          return;
        }
        announceAfterClosing(t("sacraments.said.removed", { title: name }));
      }),
    [t, once],
  );

  return { busy, add, choose, remove };
}
