"use client";

import { useId, useRef, useState, type ReactNode } from "react";

import { isLoggedOut, LoggedOut } from "@/components/profile/logged-out";
import type { LoggedOutLabels } from "@/components/profile/logged-out-labels";
import { checkPasswordStrength } from "@/lib/auth/schemas";

type Labels = LoggedOutLabels & {
  heading: string;
  current: string;
  newPassword: string;
  confirm: string;
  requirements: string;
  submit: string;
  changed: string;
  wrongCurrent: string;
  weak: string;
  mismatch: string;
  rateLimited: string;
  error: string;
};

type Outcome =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "done" }
  | { kind: "error"; message: ReactNode; field?: "current" | "new" | "confirm" };

/**
 * Change password, on Settings. Every other device is signed out; this one stays signed
 * in. The outcome is said at once (an alert for a refusal, a status for success), and
 * focus goes to the field that needs correcting.
 */
export function ChangePasswordForm({ labels }: { labels: Labels }) {
  const ids = {
    current: useId(),
    next: useId(),
    confirm: useId(),
    rules: useId(),
    heading: useId(),
  };
  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });

  function refuse(message: ReactNode, field?: "current" | "new" | "confirm") {
    setOutcome({ kind: "error", message, field });
    const ref =
      field === "current"
        ? currentRef
        : field === "confirm"
          ? confirmRef
          : field === "new"
            ? newRef
            : null;
    ref?.current?.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (outcome.kind === "busy") return;
    const currentPassword = currentRef.current?.value ?? "";
    const newPassword = newRef.current?.value ?? "";
    const newPasswordConfirm = confirmRef.current?.value ?? "";
    if (!currentPassword) return refuse(labels.wrongCurrent, "current");
    if (checkPasswordStrength(newPassword) !== null) return refuse(labels.weak, "new");
    if (newPassword !== newPasswordConfirm) return refuse(labels.mismatch, "confirm");
    setOutcome({ kind: "busy" });
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, newPasswordConfirm }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (res.ok && data.ok) {
        for (const ref of [currentRef, newRef, confirmRef]) if (ref.current) ref.current.value = "";
        setOutcome({ kind: "done" });
        return;
      }
      if (res.status === 429) return refuse(labels.rateLimited);
      if (data.message === "wrong_password") return refuse(labels.wrongCurrent, "current");
      if (data.message === "weak") return refuse(labels.weak, "new");
      if (data.message === "mismatch") return refuse(labels.mismatch, "confirm");
      if (isLoggedOut(res)) return refuse(<LoggedOut labels={labels} />);
      refuse(labels.error);
    } catch {
      refuse(labels.error);
    }
  }

  const error = outcome.kind === "error" ? outcome : null;
  return (
    <form
      method="post"
      action="/api/account/password"
      onSubmit={submit}
      noValidate
      aria-labelledby={ids.heading}
    >
      <h3 id={ids.heading} className="vf-label text-base">
        {labels.heading}
      </h3>
      <label className="vf-label" htmlFor={ids.current}>
        {labels.current}
      </label>
      <input
        ref={currentRef}
        id={ids.current}
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        className="vf-input"
        required
        aria-invalid={error?.field === "current" || undefined}
      />
      <label className="vf-label mt-3" htmlFor={ids.next}>
        {labels.newPassword}
      </label>
      <input
        ref={newRef}
        id={ids.next}
        name="newPassword"
        type="password"
        autoComplete="new-password"
        className="vf-input"
        required
        aria-describedby={ids.rules}
        aria-invalid={error?.field === "new" || undefined}
      />
      <p id={ids.rules} className="vf-fineprint mt-1.5">
        {labels.requirements}
      </p>
      <label className="vf-label mt-3" htmlFor={ids.confirm}>
        {labels.confirm}
      </label>
      <input
        ref={confirmRef}
        id={ids.confirm}
        name="newPasswordConfirm"
        type="password"
        autoComplete="new-password"
        className="vf-input"
        required
        aria-invalid={error?.field === "confirm" || undefined}
      />
      <p role="alert" className={error ? "vf-notice vf-notice-error mt-3" : "sr-only"}>
        {error?.message ?? ""}
      </p>
      <p role="status" className={outcome.kind === "done" ? "vf-notice mt-3" : "sr-only"}>
        {outcome.kind === "done" ? labels.changed : ""}
      </p>
      <div className="vf-panel-actions">
        <button
          type="submit"
          className="vf-btn vf-btn-sm vf-btn-primary"
          aria-disabled={outcome.kind === "busy" || undefined}
        >
          {labels.submit}
        </button>
      </div>
    </form>
  );
}
