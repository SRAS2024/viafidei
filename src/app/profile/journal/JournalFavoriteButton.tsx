"use client";

import { useState, useTransition } from "react";
import { isLoggedOut, LoggedOut } from "@/components/profile/logged-out";
import type { LoggedOutLabels } from "@/components/profile/logged-out-labels";
import { colon } from "@/lib/i18n/typography";
import { sendToAgreementIfRequired } from "@/lib/legal/agreement-client";
import { noteChange } from "../ReadAgain";

type Props = {
  entryId: string;
  /** Names the entry to a screen reader, among a page of identical buttons. */
  entryTitle?: string;
  isFavorite: boolean;
  favoriteLabel: string;
  /** The page's language. */
  locale: string;
  /** What the alert says when the change could not be saved. */
  failedLabel: string;
  /** What it says when the member is logged in here no more. */
  loggedOut: LoggedOutLabels;
};

export function JournalFavoriteButton({
  entryId,
  entryTitle,
  isFavorite,
  favoriteLabel,
  locale,
  failedLabel,
  loggedOut,
}: Props) {
  const [fav, setFav] = useState(isFavorite);
  // Back brings the page as it was last read, and then it is read again.
  const [read, setRead] = useState(isFavorite);
  if (isFavorite !== read) {
    setRead(isFavorite);
    setFav(isFavorite);
  }
  const [failed, setFailed] = useState<"failed" | "logged_out" | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    if (pending) return;
    setFailed(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/journal/${entryId}/favorite`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ isFavorite: !fav }),
        });
        if (await sendToAgreementIfRequired(res)) return;
        if (!res.ok) return setFailed(isLoggedOut(res) ? "logged_out" : "failed");
        setFav((v) => !v);
        noteChange();
      } catch {
        setFailed("failed");
      }
    });
  }

  // One name and a pressed state: VoiceOver says "selected" as it changes, where a
  // label that swaps under the cursor goes unannounced. The blue fill says it to the eye.
  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={fav}
        aria-disabled={pending}
        aria-busy={pending}
        aria-label={entryTitle ? `${favoriteLabel}${colon(locale)}${entryTitle}` : favoriteLabel}
        className="vf-btn vf-btn-sm vf-btn-ghost"
      >
        <span aria-hidden="true">{fav ? "★" : "☆"}</span>
        <span>{favoriteLabel}</span>
      </button>
      {failed ? (
        <p role="alert" className="vf-field-error w-full">
          {failed === "logged_out" ? <LoggedOut labels={loggedOut} /> : failedLabel}
        </p>
      ) : null}
    </>
  );
}
