import type { RefObject } from "react";

import { askFirst } from "@/components/askFirst";
import type { ScreenHandle } from "@/components/Screen";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useGoals } from "@/store/goals";
import { findJournal, useJournals } from "@/store/journals";
import { isChoice } from "@/waiting/model";
import type { Saved } from "@/waiting/send";
import { useWaits } from "@/waiting/useWaits";
import { WaitsNotice, type Way } from "@/waiting/WaitsNotice";
import { waitsText } from "@/waiting/words";
import { discardMine, keepAsNew, sendAgain } from "./actions";
import type { JournalHere } from "./model";
import type { JournalPlace } from "./paths";
import { saveFailure, savedWords } from "./words";

/**
 * On a journal's page while it is not, or not all, in the account: that it goes there by itself,
 * or why it did not, with the way on (useWaits). One that was changed elsewhere too shows the
 * newer words; the member opens their own, keeps them as a new journal, or lets go of them. One
 * that this phone cannot tell from a change made there ("unsure", polish lane data round 3) shows
 * the account's words, with the same ways.
 */
export function JournalWaits({
  entry,
  place,
  page,
  shown,
}: {
  entry: JournalHere;
  place: JournalPlace;
  page: ScreenHandle;
  shown: RefObject<boolean>;
}) {
  const t = useT();
  const nav = useNav();
  const { id, goalId = null } = entry;
  const behind = useGoals((s) => s.waiting.some((w) => w.id === goalId && !w.base));
  const { waits, why, text, live, sayKey, doing, pressed, letGo } = useWaits({
    id,
    waits: entry.waits,
    stillWaits: () => Boolean(findJournal(useJournals.getState(), id)?.waits),
    store: useJournals,
    calm: (w) => t(waitsText(w, w.is === "new" && behind)),
    reason: (failure) => t(saveFailure(failure)),
    went: t("journals.saved"),
    page,
    shown,
  });
  if (!waits) return null;
  const press = (of: string, run: () => Promise<Saved<JournalHere>>) =>
    pressed(of, { run, saved: (saved) => savedWords(t, saved, goalId), again: sendAgain });

  const open: Way = {
    of: "open-mine",
    label: t(isChoice(why) ? "waits.openMine" : "site:common.edit"),
    onPress: () => nav.push(`${place.base}/${id}/edit`),
  };
  // Theirs, or the account's: none of these says which is newer.
  const choice: Way[] = [
    open,
    {
      of: "keep-as-new",
      label: t("waits.keepAsNew"),
      onPress: press("keep-as-new", () => keepAsNew(id)),
    },
    {
      of: "discard-mine",
      label: t("waits.discard"),
      danger: true,
      onPress: () =>
        askFirst(t, {
          title: t("waits.discardTitle"),
          body: t("waits.discardBody"),
          yes: t("waits.discard"),
          onYes: () => letGo(() => discardMine(id), t("waits.discarded")),
        }),
    },
  ];
  const ways: Partial<Record<NonNullable<typeof why>, Way[]>> = {
    invalid: [open],
    missing: [
      {
        of: "as-new",
        label: t("waits.asNewJournal"),
        onPress: press("as-new", () => sendAgain(id)),
      },
    ],
    changed: choice,
    unsure: choice,
  };
  return (
    <WaitsNotice
      testID="journal"
      why={why}
      text={text}
      live={live}
      sayKey={sayKey}
      ways={why ? ways[why] : undefined}
      doing={doing}
      again={press("retry", () => sendAgain(id))}
    />
  );
}
