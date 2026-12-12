import { useEffect, useRef, useState } from "react";

import { announceAfterClosing, useAnnounced } from "@/a11y";
import { useT, type MessageKey } from "@/i18n";
import { useNotKept, type NamedStore } from "@/store/phone";
import { Button } from "./Button";
import { Notice } from "./Notice";
import type { ScreenHandle } from "./Screen";

/** How long typing rests before what is written is kept on the phone. */
const RESTS_MS = 600;

/**
 * For a form whose words stay on the phone until the server has them (a goal, a journal, a
 * milestone): `keep` runs once typing rests after one of `words` has changed, and when the page
 * closes.
 */
export function useKeptWords(keep: () => void, words: readonly unknown[]): void {
  const latest = useRef(keep);
  useEffect(() => {
    latest.current = keep;
  });
  useEffect(() => {
    const id = setTimeout(() => latest.current(), RESTS_MS);
    return () => clearTimeout(id);
    // The form's own list of what is written in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, words);
  useEffect(() => () => latest.current(), []);
}

/**
 * While the phone does not take the words of such a form (its storage is full, for one), it says
 * so, aloud too: only a save keeps them then. `store` is where the form's drafts are kept;
 * `text`, the form's own words for it where nothing is saved (Support sends). While a save is
 * under way (`saving`) it stays as it is: what comes of that says the rest.
 */
export function NotKeptNotice({
  store,
  text = "drafts.notKept",
  saving = false,
}: {
  store: NamedStore;
  text?: MessageKey;
  saving?: boolean;
}) {
  const t = useT();
  const now = useNotKept(store) ? text : null;
  const [shown, setShown] = useState(now);
  if (!saving && shown !== now) setShown(now);
  if (!shown) return null;
  return <Notice live tone="error" testID="draft-not-kept" text={t(shown)} />;
}

/**
 * The words left from last time are in the form again (a save that did not work, or a form closed
 * without saving): it says so, aloud too as the page opens, and Discard puts the form back as it
 * was before them.
 */
export function DraftNotice({
  testID,
  page,
  disabled,
  onDiscard,
}: {
  /** `<testID>-draft` is the notice, `<testID>-discard` its button. */
  testID: string;
  /** The page it stands on (useScreenHandle). */
  page: ScreenHandle;
  disabled: boolean;
  /** Puts the form back; the notice goes with the words. */
  onDiscard: () => void;
}) {
  const t = useT();
  const text = t("site:profile.journal.draftBack");
  useAnnounced(text);
  return (
    <Notice
      testID={`${testID}-draft`}
      text={text}
      action={
        <Button
          testID={`${testID}-discard`}
          variant="quiet"
          label={t("journals.discard")}
          hint={t("journals.discard.hint")}
          disabled={disabled}
          onPress={() => {
            onDiscard();
            // The button goes with its notice.
            page.focusHeading(250);
            announceAfterClosing(t("journals.discarded"));
          }}
        />
      }
    />
  );
}
