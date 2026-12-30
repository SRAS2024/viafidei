"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { SUPPORT_LIST_INFO } from "@/lib/support/list-names";

import { deskRequest, failureSentence, field as stringField } from "../ticket/client";
import { MixedTable } from "./MixedTable";
import type { MixedRow } from "./model";

/**
 * The search in the head of every Support page: a button with a magnifying glass that opens a
 * search bar beside it, with the cursor in the field.
 *
 * Escape, or Close search, closes it and puts the cursor back on the button. How many tickets
 * were found is said aloud, and they are listed below without leaving the page. What was typed
 * goes to the server in the body of a POST and nowhere else: not into an address, the browser's
 * history or a log.
 */

const LABEL = "Search tickets";
const FIELD = "Search tickets by name, email address, subject or ticket number";
const NOTHING_TYPED = "Type a name, an email address, a subject or a ticket number first.";

interface Found {
  seq: number;
  sentence: string;
  rows: MixedRow[];
}

function Glass() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="m13 13 4.5 4.5" />
    </svg>
  );
}

export function SupportSearch() {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [pending, setPending] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState<{ seq: number; text: string } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  /** Counts the searches, so an answer that arrives after a newer one, or after closing, is let go. */
  const latest = useRef(0);

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);

  function close(): void {
    latest.current += 1;
    setOpen(false);
    setPending(false);
    setFound(null);
    setProblem(null);
    setWords("");
    button.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const seq = (latest.current += 1);
    if (words.trim() === "") {
      setPending(false);
      setFound(null);
      setProblem({ seq, text: NOTHING_TYPED });
      field.current?.focus();
      return;
    }
    setPending(true);
    setProblem(null);
    const reply = await deskRequest("/api/admin/support/search", { body: { q: words } });
    if (latest.current !== seq) return;
    setPending(false);
    const sentence = stringField(reply, "message");
    const tickets = reply?.data?.["tickets"];
    if (reply !== null && reply.ok && sentence !== null && Array.isArray(tickets)) {
      setFound({ seq, sentence, rows: tickets as MixedRow[] });
      return;
    }
    setFound(null);
    setProblem({ seq, text: failureSentence(reply) });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  return (
    // Not a control: it only hears Escape from the ones inside it.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="desk-search" onKeyDown={onKeyDown}>
      <div className="desk-search__row">
        <button
          ref={button}
          type="button"
          className="desk-search__button"
          aria-label={LABEL}
          aria-expanded={open}
          aria-controls={`${id}-bar`}
          onClick={() => (open ? close() : setOpen(true))}
        >
          <Glass />
        </button>
        <noscript>
          <p className="small">
            Searching needs JavaScript. <a href={SUPPORT_LIST_INFO.history.path}>History</a> lists
            every ticket.
          </p>
        </noscript>
        <form
          id={`${id}-bar`}
          className="desk-search__bar"
          role="search"
          aria-label={LABEL}
          hidden={!open}
          noValidate
          onSubmit={(event) => void submit(event)}
        >
          <label htmlFor={`${id}-field`}>{FIELD}</label>
          <div className="desk-search__fields">
            <input
              ref={field}
              id={`${id}-field`}
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              value={words}
              aria-invalid={problem === null ? undefined : true}
              aria-describedby={problem === null ? undefined : `${id}-problem`}
              onChange={(event) => setWords(event.target.value)}
            />
            <button
              type="submit"
              className="btn"
              aria-disabled={pending || undefined}
              aria-busy={pending || undefined}
            >
              {pending ? "Searching…" : "Search"}
            </button>
            <button
              type="button"
              className="btn btn--quiet"
              aria-label="Close search"
              onClick={close}
            >
              Close
            </button>
          </div>
        </form>
      </div>
      <div className="desk-search__results" hidden={!open}>
        <p role="status" className="desk-search__said">
          {found === null ? null : <span key={found.seq}>{found.sentence}</span>}
        </p>
        <div role="alert" id={`${id}-problem`}>
          {problem === null ? null : (
            <p key={problem.seq} className="admin__error">
              {problem.text}
            </p>
          )}
        </div>
        {found === null || found.rows.length === 0 ? null : (
          <MixedTable rows={found.rows} caption="Tickets found" />
        )}
      </div>
    </div>
  );
}
