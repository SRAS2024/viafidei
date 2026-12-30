"use client";

import { useEffect, useRef, useState } from "react";

import { UNSAVED_ATTRIBUTE } from "@/components/admin/console-refresh";

import { onDesk } from "./desk-events";
import { RetryReply } from "./RetryReply";

interface Shown {
  message: string;
  tone: "status" | "alert";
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
 * Closed.") in a `role="status"` line, or why it did not in a `role="alert"`
 * line. Both are always in the page, so VoiceOver hears every change; when
 * the control that acted has gone (a sent composer, a deleted note) the
 * focus moves here too, so it is never left nowhere.
 *
 * A reply that was saved but could not be emailed is an alert with Send
 * again beside it; while it is shown the line counts as unsaved work
 * (`data-unsaved`), so the console never reloads the page out from under
 * it. `initial` is a plain form's answer (`?done=` / `?error=` from the
 * closed sets), drawn by the server and focused on arrival.
 *
 * When a change could not be shown because the page would not refresh
 * (`stale`), the status line also says so, until the next outcome. The page
 * is never loaded again by itself — that would send VoiceOver back to the
 * top with nothing said — so the sentence asks for the reload, and first for
 * the save when something on the page is unsaved.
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
    initial === null ? null : { ...initial, seq: 0 },
  );
  const [stale, setStale] = useState<Stale>({ count: 0, unsaved: false });
  const statusLine = useRef<HTMLParagraphElement>(null);
  const alertLine = useRef<HTMLDivElement>(null);
  const focusNext = useRef(initial !== null);

  useEffect(
    () =>
      onDesk((event) => {
        if (event.type === "stale") {
          const unsaved = document.querySelector(`[${UNSAVED_ATTRIBUTE}]`) !== null;
          setStale((previous) => ({ count: previous.count + 1, unsaved }));
          return;
        }
        if (event.type !== "outcome") return;
        setStale({ count: 0, unsaved: false });
        focusNext.current = event.focus;
        setShown((previous) => ({
          message: event.message,
          tone: event.tone,
          ...(event.retry === undefined ? {} : { retry: event.retry }),
          seq: (previous?.seq ?? 0) + 1,
        }));
      }),
    [],
  );

  useEffect(() => {
    if (shown === null || !focusNext.current) return;
    focusNext.current = false;
    (shown.tone === "alert" ? alertLine.current : statusLine.current)?.focus();
  }, [shown]);

  return (
    <div className="ticket-outcome">
      <p
        ref={statusLine}
        className="admin__outcome ticket-outcome__line"
        role="status"
        tabIndex={-1}
        data-tone="status"
      >
        {shown?.tone === "status" ? <span key={shown.seq}>{shown.message}</span> : null}
        {stale.count > 0 ? (
          <span key={`stale-${stale.count}`}>
            {shown?.tone === "status" ? " " : null}
            {stale.unsaved ? STALE_SENTENCE : STALE_RELOAD_SENTENCE}
          </span>
        ) : null}
      </p>
      <div
        ref={alertLine}
        className="admin__outcome ticket-outcome__line"
        role="alert"
        tabIndex={-1}
        data-tone="alert"
        {...(shown?.tone === "alert" && shown.retry !== undefined
          ? { [UNSAVED_ATTRIBUTE]: "" }
          : {})}
      >
        {shown?.tone === "alert" ? (
          <>
            <span key={shown.seq}>{shown.message}</span>
            {shown.retry === undefined ? null : (
              <>
                {" "}
                <RetryReply ticketId={shown.retry.ticketId} itemId={shown.retry.itemId} />
              </>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
