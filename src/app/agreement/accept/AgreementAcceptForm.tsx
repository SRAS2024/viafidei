"use client";

import { useEffect, useRef, useState } from "react";

import {
  AgreementConsent,
  useAgreementConsent,
  type AgreementConsentLabels,
} from "@/components/legal/AgreementConsent";

export type AgreementAcceptLabels = {
  consent: AgreementConsentLabels;
  submit: string;
  accepting: string;
  accepted: string;
  failed: string;
  outdated: string;
};

/**
 * The acceptance page's form: the one control and Continue. Without JavaScript it is a
 * plain form post that lands on `next`; with it, the answer comes back here first so a
 * screen reader hears "You agreed to the Terms & Conditions." before the next page opens.
 */
export function AgreementAcceptForm({
  labels,
  version,
  sha256,
  next,
  error,
}: {
  labels: AgreementAcceptLabels;
  version: string;
  sha256: string;
  next: string;
  error?: string | null;
}) {
  // A post without JavaScript comes back here with ?error: "missing" marks the box,
  // "outdated" says the text changed, anything else says it could not be saved.
  const consent = useAgreementConsent(error === "missing");
  const [state, setState] = useState<"idle" | "sending" | "accepted" | "failed" | "outdated">(
    error === "outdated" ? "outdated" : error && error !== "missing" ? "failed" : "idle",
  );
  const statusRef = useRef<HTMLParagraphElement>(null);

  // A message present when the page loads is not announced by a live region, so focus
  // goes to it (or to the box to check), and VoiceOver reads it at once.
  const { boxRef } = consent;
  useEffect(() => {
    if (!error) return;
    if (error === "missing") boxRef.current?.focus();
    else statusRef.current?.focus();
  }, [error, boxRef]);

  useEffect(() => {
    if (state !== "accepted") return;
    const timer = window.setTimeout(() => window.location.assign(next), 1500);
    return () => window.clearTimeout(timer);
  }, [state, next]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!consent.check()) {
      event.preventDefault();
      return;
    }
    if (typeof fetch !== "function") return;
    event.preventDefault();
    if (state === "sending" || state === "accepted") return;
    setState("sending");
    try {
      const res = await fetch(event.currentTarget.action, {
        method: "POST",
        body: new FormData(event.currentTarget),
        headers: { accept: "application/json" },
        credentials: "same-origin",
      });
      if (res.ok) setState("accepted");
      else if (res.status === 409)
        // A new page that says why: a bare reload emptied the box without a word.
        window.location.assign(`/agreement/accept?error=outdated&next=${encodeURIComponent(next)}`);
      else if (res.status === 401)
        window.location.assign(`/login?next=${encodeURIComponent(next)}`);
      else setState("failed");
    } catch {
      setState("failed");
    }
  }

  const message =
    state === "sending"
      ? labels.accepting
      : state === "accepted"
        ? labels.accepted
        : state === "failed"
          ? labels.failed
          : state === "outdated"
            ? labels.outdated
            : "";

  return (
    <form
      method="post"
      action="/api/account/agreement"
      className="vf-form"
      onSubmit={onSubmit}
      noValidate
    >
      <input type="hidden" name="next" value={next} />
      <AgreementConsent
        labels={labels.consent}
        version={version}
        sha256={sha256}
        consent={consent}
      />
      <p
        ref={statusRef}
        tabIndex={-1}
        role={state === "failed" || state === "outdated" ? "alert" : "status"}
        className={
          state === "failed" || state === "outdated" ? "vf-notice vf-notice-error" : "vf-form-note"
        }
        data-testid="agreement-status"
      >
        {message}
      </p>
      <button
        type="submit"
        className="vf-btn vf-btn-primary vf-btn-block"
        aria-disabled={state === "sending" || state === "accepted" ? true : undefined}
      >
        {labels.submit}
      </button>
    </form>
  );
}
