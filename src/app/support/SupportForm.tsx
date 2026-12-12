"use client";

import Link from "next/link";
import { useEffect, useRef, useState, version as reactVersion } from "react";
import {
  SUPPORT_ADDRESS,
  SUPPORT_FORM_MIN_FILL_MS,
  SUPPORT_FORM_PROOF_FIELD,
  SUPPORT_FORM_TOKEN_FIELD,
  SUPPORT_FORM_TRAP_FIELD,
  SUPPORT_LIMITS,
  SUPPORT_MAILTO_SUBJECT,
  type SupportField,
  type SupportOutcome,
} from "@/lib/support/fields";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { visibleText } from "@/lib/content-shared/plain-text";
import { fill } from "@/lib/i18n/fill";
import { formatJournalCount } from "../profile/journal/limits";

/** A little past the server's minimum, so its clock never sees a press as early. */
const HOLD_UNTIL_MS = SUPPORT_FORM_MIN_FILL_MS + 500;

const TRAP_ID = "support-homepage";
const ERROR_ID = "support-error";
const STATUS_ID = "support-status";

// See RegisterForm: `inert` is a boolean in React 19 (the pages) and a string in 18 (tests).
const INERT = (Number.parseInt(reactVersion, 10) >= 19 ? { inert: true } : { inert: "" }) as Record<
  string,
  boolean | string
>;

// The same rule the server applies, so a person is told here, before anything is sent.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SupportFormLabels = {
  name: string;
  email: string;
  subject: string;
  message: string;
  fromAccount: string;
  submit: string;
  sending: string;
  sentTitle: string;
  /** Contains {number}. */
  sentNumber: string;
  sentBody: string;
  queuedBody: string;
  another: string;
  errors: Record<SupportField, string> & {
    retry: string;
    rate: string;
    busy: string;
    server: string;
    offline: string;
    /** Contains {count} and {max}. */
    tooLong: string;
  };
  /** The reader's language, for the numbers in it. */
  locale: string;
  needsScript: string;
  emailInstead: string;
  privacyBefore: string;
  privacyLink: string;
  privacyAfter: string;
  leaveEmpty: string;
};

export type SupportInitial =
  | { kind: "sent"; number: string | null }
  | { kind: "error"; outcome: SupportOutcome; field?: SupportField }
  | null;

type Done = { number: string | null; queued: boolean };
type Problem = { message: string; field?: SupportField };

function messageFor(labels: SupportFormLabels, outcome: SupportOutcome, field?: SupportField) {
  if (outcome === "invalid" && field) return labels.errors[field];
  if (outcome === "retry") return labels.errors.retry;
  if (outcome === "rate") return labels.errors.rate;
  if (outcome === "busy") return labels.errors.busy;
  return labels.errors.server;
}

/** The first field that is not ready to send, by the server's own limits. */
function firstProblem(form: HTMLFormElement): SupportField | null {
  const value = (name: SupportField) =>
    visibleText((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "");
  if (!value("name") || value("name").length > SUPPORT_LIMITS.name) return "name";
  const email = value("email");
  if (!EMAIL_PATTERN.test(email) || email.length > SUPPORT_LIMITS.email) return "email";
  if (!value("subject") || value("subject").length > SUPPORT_LIMITS.subject) return "subject";
  const message = value("message");
  if (message.length < SUPPORT_LIMITS.messageMin || message.length > SUPPORT_LIMITS.message) {
    return "message";
  }
  return null;
}

/**
 * What to say of it. Text that is too long stays as it was typed and its length is said: at a
 * maxLength a browser cuts what is pasted without a word.
 */
function problemIn(form: HTMLFormElement, field: SupportField, labels: SupportFormLabels): string {
  const { value } = form.elements.namedItem(field) as HTMLInputElement;
  const { length } = visibleText(value);
  const max = SUPPORT_LIMITS[field];
  if (length <= max) return labels.errors[field];
  const [count, most] = [length, max].map((n) => formatJournalCount(n, labels.locale));
  return fill(labels.errors.tooLong, { count, max: most });
}

/**
 * The Support form. Its script sends the form in place and reads the answer, so a
 * failure never costs what was typed. The outcome is said where it happens: a field's
 * problem stands right above that field, which takes the focus; a problem with the
 * whole request heads the form as an alert; and on success the form gives way to a
 * "Thank you" heading that takes the focus, with the request number under it.
 */
export function SupportForm({
  labels,
  formToken: initialToken,
  member,
  initial,
}: {
  labels: SupportFormLabels;
  formToken: string;
  /** A signed-in member's name and address, shown and not editable. */
  member: { name: string; email: string } | null;
  initial: SupportInitial;
}) {
  const [token, setToken] = useState(initialToken);
  const [proof, setProof] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Done | null>(
    initial?.kind === "sent" ? { number: initial.number, queued: !initial.number } : null,
  );
  const [problem, setProblem] = useState<Problem | null>(
    initial?.kind === "error"
      ? { message: messageFor(labels, initial.outcome, initial.field), field: initial.field }
      : null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const shownAt = useRef<number | null>(null);
  const focusAfterRender = useRef<"done" | SupportField | null>(
    initial?.kind === "sent" ? "done" : initial?.kind === "error" ? (initial.field ?? null) : null,
  );

  useEffect(() => {
    setProof(signupFormProof(token));
  }, [token]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  // Focus goes where the outcome is, once it is on the page.
  useEffect(() => {
    const target = focusAfterRender.current;
    if (!target) return;
    focusAfterRender.current = null;
    if (target === "done") {
      doneRef.current?.focus();
      return;
    }
    const field = formRef.current?.elements.namedItem(target) as HTMLElement | null;
    field?.focus({ preventScroll: true });
    document.getElementById(ERROR_ID)?.scrollIntoView?.({ block: "nearest" });
    field?.scrollIntoView?.({ block: "nearest" });
  });

  async function send(form: HTMLFormElement) {
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        body: new FormData(form),
        headers: { accept: "application/json" },
        credentials: "same-origin",
      });
      const body = (await response.json().catch(() => ({}))) as {
        outcome?: SupportOutcome;
        number?: string;
        field?: SupportField;
        formToken?: string;
      };
      const outcome = body.outcome ?? "server";
      if (outcome === "filed" || outcome === "queued") {
        focusAfterRender.current = "done";
        setProblem(null);
        setDone({ number: body.number ?? null, queued: outcome === "queued" });
        return;
      }
      if (body.formToken) {
        setToken(body.formToken);
        shownAt.current = Date.now();
      }
      focusAfterRender.current = body.field ?? null;
      setProblem({ message: messageFor(labels, outcome, body.field), field: body.field });
    } catch {
      setProblem({ message: labels.errors.offline });
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    const wrong = firstProblem(form);
    if (wrong) {
      focusAfterRender.current = wrong;
      setProblem({ message: problemIn(form, wrong, labels), field: wrong });
      return;
    }
    setProblem(null);
    setSending(true);
    const wait = shownAt.current === null ? 0 : shownAt.current + HOLD_UNTIL_MS - Date.now();
    window.setTimeout(() => void send(form), Math.max(0, wait));
  }

  const invalid = (field: SupportField) =>
    problem?.field === field ? { "aria-invalid": true, "aria-describedby": ERROR_ID } : null;

  const noticeAbove = (field: SupportField | undefined) =>
    problem && problem.field === field ? (
      <p id={ERROR_ID} role="alert" className="vf-notice vf-notice-error">
        {problem.message}
      </p>
    ) : null;

  const mailto = `mailto:${SUPPORT_ADDRESS}?subject=${encodeURIComponent(SUPPORT_MAILTO_SUBJECT)}`;
  const alternatives = (
    <>
      <div className="vf-support-alt">
        <p className="vf-form-note">{labels.emailInstead}</p>
        <a href={mailto} className="vf-link">
          {SUPPORT_ADDRESS}
        </a>
      </div>
      <p className="vf-form-note">
        {labels.privacyBefore}
        <Link href="/privacy" className="vf-link">
          {labels.privacyLink}
        </Link>
        {labels.privacyAfter}
      </p>
    </>
  );

  if (done) {
    return (
      <div className="vf-support-done">
        <h2 ref={doneRef} tabIndex={-1} className="vf-support-done-title">
          {labels.sentTitle}
        </h2>
        {done.number ? (
          <p className="vf-support-number">{labels.sentNumber.replace("{number}", done.number)}</p>
        ) : null}
        <p className="vf-form-note">{done.queued ? labels.queuedBody : labels.sentBody}</p>
        {/* A fresh page, so the next request is a fresh copy of the form. */}
        <a href="/support" className="vf-link-action">
          {labels.another}
        </a>
        {alternatives}
      </div>
    );
  }

  return (
    <>
      <form
        ref={formRef}
        method="post"
        action="/api/support"
        className="vf-form"
        noValidate
        onSubmit={handleSubmit}
      >
        <input type="hidden" name={SUPPORT_FORM_TOKEN_FIELD} value={token} />
        {proof ? <input type="hidden" name={SUPPORT_FORM_PROOF_FIELD} value={proof} /> : null}
        <noscript>
          <p className="vf-notice vf-notice-error">{labels.needsScript}</p>
        </noscript>
        {noticeAbove(undefined)}

        {member ? <p className="vf-form-note">{labels.fromAccount}</p> : null}

        {noticeAbove("name")}
        <div>
          <label htmlFor="support-name" className="vf-label">
            {labels.name}
          </label>
          <input
            id="support-name"
            name="name"
            type="text"
            required
            className="vf-input"
            autoComplete="name"
            autoCapitalize="words"
            readOnly={member !== null}
            defaultValue={member?.name}
            {...invalid("name")}
          />
        </div>

        {/* A box only a machine fills in; see RegisterForm for why it is built so. */}
        <div className="vf-form-trap" aria-hidden="true" {...INERT}>
          <label htmlFor={TRAP_ID}>{labels.leaveEmpty}</label>
          <input
            id={TRAP_ID}
            name={SUPPORT_FORM_TRAP_FIELD}
            type="text"
            tabIndex={-1}
            autoComplete="off"
            data-1p-ignore=""
            data-lpignore="true"
            data-bwignore=""
            data-form-type="other"
            defaultValue=""
          />
        </div>

        {noticeAbove("email")}
        <div>
          <label htmlFor="support-email" className="vf-label">
            {labels.email}
          </label>
          <input
            id="support-email"
            name="email"
            type="email"
            required
            className="vf-input"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={member !== null}
            defaultValue={member?.email}
            {...invalid("email")}
          />
        </div>

        {noticeAbove("subject")}
        <div>
          <label htmlFor="support-subject" className="vf-label">
            {labels.subject}
          </label>
          <input
            id="support-subject"
            name="subject"
            type="text"
            required
            className="vf-input"
            autoComplete="off"
            {...invalid("subject")}
          />
        </div>

        {noticeAbove("message")}
        <div>
          <label htmlFor="support-message" className="vf-label">
            {labels.message}
          </label>
          <textarea
            id="support-message"
            name="message"
            required
            rows={8}
            className="vf-input vf-support-message"
            {...invalid("message")}
          />
        </div>

        <button
          type="submit"
          className="vf-btn vf-btn-primary vf-btn-block"
          aria-disabled={sending || undefined}
          aria-describedby={sending ? STATUS_ID : undefined}
        >
          {labels.submit}
        </button>
        <p id={STATUS_ID} role="status" className="vf-form-note">
          {sending ? labels.sending : ""}
        </p>
      </form>
      {alternatives}
    </>
  );
}
