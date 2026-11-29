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
 * The acceptance screen's form. Without JavaScript it is a plain form post that lands
 * on `next`; with it, the answer comes back here first so a screen reader hears
 * "Agreement accepted." before the next page opens.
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
  const consent = useAgreementConsent();
  const [state, setState] = useState<"idle" | "sending" | "accepted" | "failed" | "outdated">(
    error === "outdated" ? "outdated" : error ? "failed" : "idle",
  );
  const statusRef = useRef<HTMLParagraphElement>(null);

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
      else if (res.status === 409) window.location.reload();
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
