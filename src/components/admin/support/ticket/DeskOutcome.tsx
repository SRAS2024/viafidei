"use client";

import { useEffect, useRef, useState } from "react";

import { UNSAVED_ATTRIBUTE } from "@/components/admin/console-refresh";

import { onDesk } from "./desk-events";
import { RetryReply } from "./RetryReply";

interface Shown {
  message: string;
  tone: "status" | "alert";
  /** The control that acted has gone, so the focus comes here. */
  focus: boolean;
  retry?: { ticketId: string; itemId: string };
  /** Bumped for every outcome, so the same sentence twice is still read twice. */
  seq: number;
}

interface Stale {
  /** Bumped for every refresh that could not be shown, so the sentence is read again; 0 while the page is up to date. */
  count: number;
  /** Something on the page was unsaved then, so reloading would throw it away. */
  unsaved: boolean;
}

/**
 * The one outcome line under the ticket's title: what the last action did
 * ("Status changed to Closed.", "Reply sent to s•••@gmail.com. The ticket is now
 * Closed."), or why it did not.
 *
 * Said once. While the focus stays on the control that acted, the sentence goes into a
 * `role="status"` or `role="alert"` line, both always in the page so that every change is
 * heard. When that control has gone (a sent composer, a deleted note) the sentence is drawn
 * in a line that is no live region and the focus moves to it, which reads it; in a live one
 * it would be read a second time.
 *
 * A reply that was saved but could not be emailed is a refusal with Send again after it;
 * while it is shown it counts as unsaved work (`data-unsaved`), so the console never reloads
 * the page out from under it. `initial` is a plain form's answer (`?done=` / `?error=` from
 * the closed sets), drawn by the server and focused on arrival.
 *
 * When a change could not be shown because the page would not refresh (`stale`), the status
 * line also says so, until the next outcome. The page is never loaded again by itself — that
 * would send VoiceOver back to the top with nothing said — so the sentence asks for the
 * reload, and first for the save when something on the page is unsaved.
 */

/** Said when the page could not show a change and was not reloaded over unsaved work. */
export const STALE_SENTENCE =
  "This page could not show the latest change. Save or send what you are writing, then reload the page.";
/** Said when the page could not show a change and nothing on it is unsaved. */
export const STALE_RELOAD_SENTENCE =
  "This page could not show the latest change. Reload the page to see it.";

export function DeskOutcome({
  initial,
}: {
  initial: { message: string; tone: "status" | "alert" } | null;
}) {
  const [shown, setShown] = useState<Shown | null>(
    initial === null ? null : { ...initial, focus: true, seq: 0 },
  );
  const [stale, setStale] = useState<Stale>({ count: 0, unsaved: false });
  const landing = useRef<HTMLParagraphElement>(null);

  useEffect(
    () =>
      onDesk((event) => {
        if (event.type === "stale") {
          const unsaved = document.querySelector(`[${UNSAVED_ATTRIBUTE}]`) !== null;
          setStale((previous) => ({ count: previous.count + 1, unsaved }));
          return;
        }
        if (event.type !== "outcome") return;
        // The focus stays here when this sentence takes the place of the one it is on.
        const here = landing.current !== null && landing.current === document.activeElement;
        setStale({ count: 0, unsaved: false });
        setShown((previous) => ({
          message: event.message,
          tone: event.tone,
          focus: event.focus || here || event.retry !== undefined,
          ...(event.retry === undefined ? {} : { retry: event.retry }),
          seq: (previous?.seq ?? 0) + 1,
        }));
      }),
    [],
  );

  useEffect(() => {
    if (shown?.focus) landing.current?.focus();
  }, [shown]);

  const live = shown === null || shown.focus ? null : shown;
  return (
    <div className="ticket-outcome">
      {shown?.focus ? (
        <div
          className="ticket-outcome__line"
          data-tone={shown.tone}
          {...(shown.retry === undefined ? {} : { [UNSAVED_ATTRIBUTE]: "" })}
        >
          <p ref={landing} key={shown.seq} className="admin__outcome" tabIndex={-1}>
            {shown.message}
          </p>
          {shown.retry === undefined ? null : (
            <RetryReply ticketId={shown.retry.ticketId} itemId={shown.retry.itemId} />
          )}
        </div>
      ) : null}
      <p className="ticket-outcome__line" role="status" data-tone="status">
        {live?.tone === "status" ? <span key={live.seq}>{live.message}</span> : null}
        {stale.count > 0 ? (
          <span key={`stale-${stale.count}`}>
            {live?.tone === "status" ? " " : null}
            {stale.unsaved ? STALE_SENTENCE : STALE_RELOAD_SENTENCE}
          </span>
        ) : null}
      </p>
      <p className="ticket-outcome__line" role="alert" data-tone="alert">
        {live?.tone === "alert" ? <span key={live.seq}>{live.message}</span> : null}
      </p>
    </div>
  );
}
