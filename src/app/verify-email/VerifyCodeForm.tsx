"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { normalizeEmailCode } from "@/lib/auth/email-code-format";
import { pluralCategory } from "@/lib/i18n/plural";

export type VerifyCodeLabels = {
  /** "We have sent a verification email to {email}. Open it and select “Verify email”, …" */
  sent: string;
  /** Shown instead when the sign-up email (or the last Resend) could not be sent. */
  notSent: string;
  /** Shown instead when the live email has a link but no code (sent before codes). */
  leadLinkOnly: string;
  /** Shown instead when no email is live (all past their 24 hours, or none was ever sent). */
  leadExpired: string;
  label: string;
  submit: string;
  format: string;
  wrong: string;
  /** "That code is not right. You have {count} tries left." by plural category. */
  wrongLeft: Record<string, string>;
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

/** What the page leads with, above the code field. */
export type VerifyLead = "sent" | "notSent" | "linkOnly" | "expired";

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

/** A wrong code says how many tries are left once this few remain, before the code stops. */
const WARN_AT_TRIES_LEFT = 2;

/** Refusals that retyping can fix: focus goes back to the field for them. */
const RETYPE: ReadonlySet<CodeErrorKind> = new Set(["format", "invalid_code", "error"]);

/**
 * The member's next step after sign-up (and from the "not verified" notice): where the
 * email went, one field for the six-digit code, Verify, Resend, and "Not now", which goes
 * on to where the member was going. Verifying is never required to use the site.
 *
 * For a screen reader: the field has its label; a refusal is written under the field, tied
 * to it (aria-describedby, aria-invalid) and announced (role=alert), and when retyping is
 * the fix, focus returns to the field once the refusal is on the page, so the field is
 * read with it. Success replaces the form with a message that takes focus. Resend reports in
 * a status region kept on the page from the start, so its words are announced when they
 * arrive. The lead is one plain sentence (no inline markup to split it into several stops).
 * Both forms are real posts, so a press before the script has run still reaches the server,
 * which answers with this page again.
 */
export function VerifyCodeForm({
  email,
  next,
  lead,
  locale,
  arrival,
  labels,
}: {
  email: string;
  /** Where "Not now" and "Continue" go. */
  next: string;
  lead: VerifyLead;
  /** The reader's language, for the plural of "tries left". */
  locale: string;
  arrival?: VerifyCodeArrival | null;
  labels: VerifyCodeLabels;
}) {
  const [codeError, setCodeError] = useState<CodeErrorKind | null>(
    arrival?.kind === "code_error" ? arrival.reason : null,
  );
  const [triesLeft, setTriesLeft] = useState<number | null>(null);
  // Bumped with each refusal that sends focus back to the field, so it moves even when the
  // same refusal comes twice in a row.
  const [refocus, setRefocus] = useState(arrival?.kind === "code_error" ? 1 : 0);
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState<null | "now" | "already">(null);
  const [currentLead, setCurrentLead] = useState<VerifyLead>(lead);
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
    if (arrival?.kind === "resent") resentRef.current?.focus();
    else if (arrival?.kind === "resend_error") resendErrorRef.current?.focus();
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After the refusal is on the page and tied to the field, the field takes focus, with
  // what was typed selected to type over.
  useEffect(() => {
    if (refocus === 0) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [refocus]);

  // The form leaves the page on success; focus moves to the message that replaces it.
  useEffect(() => {
    if (verified) doneRef.current?.focus();
  }, [verified]);

  function refuse(kind: CodeErrorKind, left: number | null = null) {
    setCodeError(kind);
    setTriesLeft(left);
    if (RETYPE.has(kind)) setRefocus((n) => n + 1);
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
        details?: { triesLeft?: number };
      };
      if (res.ok && data.ok) {
        setVerified("now");
        return;
      }
      if (res.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(pagePath(next))}`);
        return;
      }
      if (res.status === 429) {
        refuse("rate_limited");
        return;
      }
      if (data.message === "invalid_code") {
        refuse(
          "invalid_code",
          typeof data.details?.triesLeft === "number" ? data.details.triesLeft : null,
        );
        return;
      }
      if (data.message === "expired" || data.message === "too_many_tries") {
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
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (res.ok && data.ok) {
        setResend("sent");
        // A new email brings a new link and code: the lead says so, and a refusal about
        // the old code no longer applies.
        setCurrentLead("sent");
        setCodeError(null);
        setTriesLeft(null);
        return;
      }
      if (res.status === 409) {
        setVerified("already");
        return;
      }
      if (res.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(pagePath(next))}`);
        return;
      }
      if (res.status === 429) {
        setResend("rate_limited");
        return;
      }
      const notSent =
        data.error === "server_error" &&
        (data.message === "delivery_failed" ||
          data.message === "email_not_configured" ||
          data.message === "token_creation_failed");
      setResend(notSent ? "not_sent" : "error");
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

  const wrongMessage = (): string => {
    if (triesLeft === null || triesLeft > WARN_AT_TRIES_LEFT) return labels.wrong;
    const template = labels.wrongLeft[pluralCategory(locale, triesLeft)] ?? labels.wrongLeft.other;
    return template ? template.replace("{count}", String(triesLeft)) : labels.wrong;
  };
  const codeMessage =
    codeError === "format"
      ? labels.format
      : codeError === "invalid_code"
        ? wrongMessage()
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
  // A failed Resend leaves the lead as it was: what it says is still true.
  const shownLead = currentLead;
  // Carried by both forms' plain posts, so the page still says the email was not sent.
  const keepNotSent = shownLead === "notSent";

  return (
    <>
      {shownLead === "notSent" ? (
        <p className="vf-notice vf-notice-error vf-verify-lead-notice">{labels.notSent}</p>
      ) : shownLead === "expired" ? (
        <p className="vf-notice vf-verify-lead-notice">{labels.leadExpired}</p>
      ) : (
        <p className="vf-verify-lead">
          {(shownLead === "linkOnly" ? labels.leadLinkOnly : labels.sent).replace(
            "{email}",
            () => email,
          )}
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
        {keepNotSent ? <input type="hidden" name="sent" value="0" /> : null}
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
              if (codeError && RETYPE.has(codeError)) {
                setCodeError(null);
                setTriesLeft(null);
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
        {keepNotSent ? <input type="hidden" name="sent" value="0" /> : null}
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

/** This page again, still going where the member was going (for the way back from log in). */
function pagePath(next: string): string {
  return next === "/profile" ? "/verify-email" : `/verify-email?next=${encodeURIComponent(next)}`;
}
