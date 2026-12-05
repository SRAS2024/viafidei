"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { normalizeEmailCode } from "@/lib/auth/email-code-format";

export type VerifyCodeLabels = {
  /** "We have sent a verification email to {email}. Open it and select Verify email, …" */
  sent: string;
  /** Shown instead when the sign-up email could not be sent. */
  notSent: string;
  label: string;
  submit: string;
  format: string;
  wrong: string;
  expired: string;
  tooManyTries: string;
  rateLimited: string;
  error: string;
  success: string;
  alreadyVerified: string;
  resend: string;
  /** "We have sent a new verification email to {email}." */
  resent: string;
  resendRateLimited: string;
  resendDeliveryFailed: string;
  resendError: string;
  later: string;
  continue: string;
};

export type CodeErrorKind =
  | "format"
  | "invalid_code"
  | "expired"
  | "too_many_tries"
  | "rate_limited"
  | "error";

type ResendState = "idle" | "sending" | "sent" | "rate_limited" | "not_sent" | "error";

/** What a plain post of one of the forms came back with (the page reads it from the URL). */
export type VerifyCodeArrival =
  | { kind: "code_error"; reason: Exclude<CodeErrorKind, "format"> }
  | { kind: "resent" }
  | { kind: "resend_error"; reason: "rate_limited" | "not_sent" };

const CODE_ID = "verify-code";
const CODE_ERROR_ID = "verify-code-error";

/**
 * The member's next step after sign-up (and from the "not verified" notice): where the
 * email went, one field for the six-digit code, Verify, Resend, and "Not now", which goes
 * on to where the member was going. Verifying is never required to use the site.
 *
 * For a screen reader: the field has its label; a refusal is written under the field, tied
 * to it (aria-describedby, aria-invalid) and announced (role=alert); focus returns to the
 * field when retyping is the fix. Success replaces the form with a message that takes
 * focus. Resend reports in a status region kept on the page from the start, so its words
 * are announced when they arrive. Both forms are real posts, so a press before the script
 * has run still reaches the server, which answers with this page again.
 */
export function VerifyCodeForm({
  email,
  next,
  notSent,
  arrival,
  labels,
}: {
  email: string;
  /** Where "Not now" and "Continue" go. */
  next: string;
  /** The sign-up email could not be sent: say so instead of "We have sent". */
  notSent: boolean;
  arrival?: VerifyCodeArrival | null;
  labels: VerifyCodeLabels;
}) {
  const [codeError, setCodeError] = useState<CodeErrorKind | null>(
    arrival?.kind === "code_error" ? arrival.reason : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState<null | "now" | "already">(null);
  const [resend, setResend] = useState<ResendState>(
    arrival?.kind === "resent"
      ? "sent"
      : arrival?.kind === "resend_error"
        ? arrival.reason
        : "idle",
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const resentRef = useRef<HTMLParagraphElement>(null);
  const resendErrorRef = useRef<HTMLParagraphElement>(null);

  // A plain post's answer is already on the page at first paint, where live regions stay
  // silent: focus is what makes a screen reader say it.
  useEffect(() => {
    if (arrival?.kind === "code_error") inputRef.current?.focus();
    else if (arrival?.kind === "resent") resentRef.current?.focus();
    else if (arrival?.kind === "resend_error") resendErrorRef.current?.focus();
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The form leaves the page on success; focus moves to the message that replaces it.
  useEffect(() => {
    if (verified) doneRef.current?.focus();
  }, [verified]);

  function refuse(kind: CodeErrorKind) {
    setCodeError(kind);
    // Retyping is the fix for these; for the others the next step is Resend or the link.
    if (kind === "format" || kind === "invalid_code" || kind === "error") {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }

  async function submitCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const typed = inputRef.current?.value ?? "";
    if (!normalizeEmailCode(typed)) {
      refuse("format");
      return;
    }
    setSubmitting(true);
    setCodeError(null);
    try {
      const res = await fetch("/api/auth/verify-email/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: typed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (res.ok && data.ok) {
        setVerified("now");
        return;
      }
      if (res.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent("/verify-email")}`);
        return;
      }
      if (res.status === 429) {
        refuse("rate_limited");
        return;
      }
      if (
        data.message === "invalid_code" ||
        data.message === "expired" ||
        data.message === "too_many_tries"
      ) {
        refuse(data.message);
        return;
      }
      refuse("error");
    } catch {
      refuse("error");
    } finally {
      setSubmitting(false);
    }
  }

  async function sendAgain(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resend === "sending") return;
    setResend("sending");
    try {
      const res = await fetch("/api/auth/verify-email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setResend("sent");
        // A new email brings a new code: a refusal about the old one no longer applies.
        setCodeError(null);
        return;
      }
      if (res.status === 409) {
        setVerified("already");
        return;
      }
      if (res.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent("/verify-email")}`);
        return;
      }
      if (res.status === 429) {
        setResend("rate_limited");
        return;
      }
      setResend(data.error === "server_error" ? "not_sent" : "error");
    } catch {
      setResend("error");
    }
  }

  if (verified) {
    return (
      <>
        <p ref={doneRef} tabIndex={-1} role="status" className="vf-notice">
          {verified === "already" ? labels.alreadyVerified : labels.success}
        </p>
        <div className="vf-account-links">
          <Link href={next} className="vf-link-action">
            {labels.continue}
          </Link>
        </div>
      </>
    );
  }

  const codeMessage =
    codeError === "format"
      ? labels.format
      : codeError === "invalid_code"
        ? labels.wrong
        : codeError === "expired"
          ? labels.expired
          : codeError === "too_many_tries"
            ? labels.tooManyTries
            : codeError === "rate_limited"
              ? labels.rateLimited
              : codeError === "error"
                ? labels.error
                : null;
  const resendError =
    resend === "rate_limited"
      ? labels.resendRateLimited
      : resend === "not_sent"
        ? labels.resendDeliveryFailed
        : resend === "error"
          ? labels.resendError
          : null;
  const [before, after] = splitAtEmail(labels.sent);
  const showNotSent = notSent && resend !== "sent";

  return (
    <>
      {showNotSent ? (
        <p className="vf-notice vf-notice-error vf-verify-lead-notice">{labels.notSent}</p>
      ) : (
        <p className="vf-verify-lead">
          {before}
          {after === null ? null : <strong>{email}</strong>}
          {after}
        </p>
      )}
      <form
        method="post"
        action="/api/auth/verify-email/code"
        onSubmit={submitCode}
        noValidate
        className="vf-form"
      >
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor={CODE_ID} className="vf-label">
            {labels.label}
          </label>
          <input
            ref={inputRef}
            id={CODE_ID}
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            enterKeyHint="go"
            className="vf-input vf-input-code"
            aria-invalid={codeError ? true : undefined}
            aria-describedby={codeError ? CODE_ERROR_ID : undefined}
            onChange={() => {
              // Editing answers a refusal about what was typed; the others stay until a
              // new email is on its way.
              if (codeError === "format" || codeError === "invalid_code" || codeError === "error") {
                setCodeError(null);
              }
            }}
          />
          {codeMessage ? (
            <p id={CODE_ERROR_ID} role="alert" className="vf-field-error">
              {codeMessage}
            </p>
          ) : null}
        </div>
        <button
          type="submit"
          className="vf-btn vf-btn-primary vf-btn-block"
          aria-disabled={submitting || undefined}
          aria-busy={submitting || undefined}
        >
          {labels.submit}
        </button>
      </form>
      <form
        method="post"
        action="/api/auth/verify-email/resend"
        onSubmit={sendAgain}
        className="vf-verify-resend"
      >
        <input type="hidden" name="next" value={next} />
        <button
          type="submit"
          className="vf-btn vf-btn-sm vf-btn-ghost"
          aria-disabled={resend === "sending" || undefined}
          aria-busy={resend === "sending" || undefined}
        >
          {labels.resend}
        </button>
        {/* Kept on the page empty, so its words are announced when they arrive. */}
        <p ref={resentRef} tabIndex={-1} role="status" className="vf-form-note vf-verify-status">
          {resend === "sent" ? labels.resent.replace("{email}", () => email) : ""}
        </p>
        {resendError ? (
          <p ref={resendErrorRef} tabIndex={-1} role="alert" className="vf-field-error !mt-0">
            {resendError}
          </p>
        ) : null}
      </form>
      <div className="vf-account-links">
        <Link href={next} className="vf-link-action">
          {labels.later}
        </Link>
      </div>
    </>
  );
}

/** The message around its {email} placeholder, so the address can be set in bold. */
function splitAtEmail(text: string): [string, string | null] {
  const at = text.indexOf("{email}");
  if (at < 0) return [text, null];
  return [text.slice(0, at), text.slice(at + "{email}".length)];
}
