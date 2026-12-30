"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { useHydrated } from "@/components/admin/use-hydrated";
import { spamConsequence, spamQuestion } from "@/lib/support/spam-words";

import { deskRequest, failureSentence, field, ticketApi } from "./client";
import { announce } from "./desk-events";

/**
 * "Move to Spam" on a ticket, and "Not spam" on one that is there.
 *
 * Moving asks once, in a dialog that says who is blocked and which number
 * becomes free, with the cursor on Cancel; Escape and Cancel put it back on
 * the button. Afterwards the page opens under the ticket's new label and
 * says what happened first thing (`?done=`). A refusal is said on the
 * outcome line and nothing has changed.
 *
 * Without JavaScript the button is a link that draws the same question in
 * the page, and both answers are plain forms.
 */
export interface SpamControlProps {
  /** By its id: its number may be another ticket's by the time this is pressed. */
  ticketId: string;
  label: string;
  inSpam: boolean;
  /** Who is blocked, or would be. */
  who: string | null;
  /** The page was opened to ask (`?confirm=spam`). */
  asking: boolean;
}

export function SpamControl({ ticketId, label, inSpam, who, asking }: SpamControlProps) {
  const id = useId();
  const hydrated = useHydrated();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const path = ticketApi(ticketId, "/spam");

  // Asked in the address and the script arrived since: the dialog takes over.
  useEffect(() => {
    if (hydrated && asking && !inSpam && dialog.current !== null && !dialog.current.open) {
      dialog.current.showModal();
      cancel.current?.focus();
    }
  }, [hydrated, asking, inSpam]);

  async function send(event: FormEvent<HTMLFormElement>, action: "spam" | "unspam"): Promise<void> {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    const reply = await deskRequest(path, { body: { action } });
    const href = field(reply, "href");
    if (reply !== null && reply.ok && href !== null && /^\/admin\/support\/[VS]\d+$/.test(href)) {
      window.location.assign(`${href}?done=${encodeURIComponent(field(reply, "done") ?? action)}`);
      return;
    }
    busy.current = false;
    setSending(false);
    dialog.current?.close();
    announce(failureSentence(reply), "alert", { focus: true });
  }

  if (inSpam) {
    return (
      <form method="post" action={path} onSubmit={(event) => void send(event, "unspam")}>
        <input type="hidden" name="action" value="unspam" />
        <button
          type="submit"
          className="btn btn--quiet"
          aria-disabled={sending || undefined}
          aria-busy={sending || undefined}
        >
          Not spam
        </button>
      </form>
    );
  }

  const question = (
    <>
      <h2 id={`${id}-title`} className="ticket-dialog__title">
        {spamQuestion(label)}
      </h2>
      <p id={`${id}-about`}>{spamConsequence(label, who)}</p>
    </>
  );

  if (!hydrated) {
    if (!asking) {
      return (
        <a className="btn btn--quiet" href="?confirm=spam">
          Move to Spam
        </a>
      );
    }
    return (
      <section className="ticket-spam" aria-labelledby={`${id}-title`}>
        {question}
        <form method="post" action={path} className="ticket-spam__actions">
          <input type="hidden" name="action" value="spam" />
          <a className="btn btn--quiet" href="?">
            Cancel
          </a>
          <button type="submit" className="btn">
            Move to Spam
          </button>
        </form>
      </section>
    );
  }

  return (
    <>
      <button
        type="button"
        className="btn btn--quiet"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          cancel.current?.focus();
        }}
      >
        Move to Spam
      </button>
      <dialog
        ref={dialog}
        role="alertdialog"
        className="ticket-dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-about`}
      >
        {question}
        <form className="ticket-spam__actions" onSubmit={(event) => void send(event, "spam")}>
          <button
            ref={cancel}
            type="button"
            className="btn btn--quiet"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn"
            aria-disabled={sending || undefined}
            aria-busy={sending || undefined}
          >
            {sending ? "Moving…" : "Move to Spam"}
          </button>
        </form>
      </dialog>
    </>
  );
}
