"use client";

import { useRef, useState } from "react";

import { deskRequest, failureSentence, ticketApi } from "./client";
import { announce } from "./desk-events";
import { replySentence } from "./ticket-text";

/**
 * "Send again" for a reply that was saved but not emailed (or whose sending
 * was interrupted): it asks the server to send the same reply once more,
 * under the reply's own provider key, so a first attempt that did get
 * through is never delivered twice (`POST …/replies/<id>/retry`).
 *
 * Whatever the answer, the focus moves to the outcome line that replaces
 * this button, so VoiceOver never loses its place; after a failure that may
 * pass (no connection, a rate limit, the provider down) Send again is offered
 * there once more.
 */
export function RetryReply({
  ticketId,
  itemId,
  describedBy,
}: {
  ticketId: string;
  itemId: string;
  describedBy?: string;
}) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);

  async function retry(): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      const reply = await deskRequest(
        ticketApi(ticketId, `/replies/${encodeURIComponent(itemId)}/retry`),
      );
      if (reply !== null && reply.ok) {
        const done = reply.data?.["done"];
        const said = replySentence(done, reply.data ?? {});
        announce(said.message, said.tone, {
          focus: true,
          changed: true,
          ...(done === "reply_saved_not_sent" ? { retry: { ticketId, itemId } } : {}),
        });
        return;
      }
      // The focus is on Send again, which this alert replaces: it moves to
      // the alert line (never left on the page's body), and Send again stays
      // beside it when trying again can help — no answer at all, a rate
      // limit or a server failure — but not for a reply that cannot be sent.
      const transient = reply === null || reply.status === 429 || reply.status >= 500;
      announce(failureSentence(reply), "alert", {
        focus: true,
        ...(transient ? { retry: { ticketId, itemId } } : {}),
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      className="btn btn--quiet ticket-retry"
      aria-describedby={describedBy}
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) void retry();
      }}
    >
      {pending ? "Sending again…" : "Send again"}
    </button>
  );
}
