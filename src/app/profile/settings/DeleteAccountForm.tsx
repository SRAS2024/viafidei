"use client";

import { useId, useRef, useState, type ReactNode } from "react";

import { isLoggedOut, LoggedOut } from "@/components/profile/logged-out";
import type { LoggedOutLabels } from "@/components/profile/logged-out-labels";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

type Labels = LoggedOutLabels & {
  heading: string;
  body: string;
  password: string;
  submit: string;
  confirmTitle: string;
  confirmBody: string;
  confirm: string;
  cancel: string;
  wrongPassword: string;
  rateLimited: string;
  error: string;
};

/**
 * Delete account, on Settings (Apple 5.1.1(v); Google Play's account-deletion policy).
 * The password, then a dialog that opens on Cancel; on success the browser goes to the
 * public account-deletion page, which says the account is gone.
 */
export function DeleteAccountForm({ labels }: { labels: Labels }) {
  const ids = { heading: useId(), body: useId(), password: useId() };
  const passwordRef = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode>(null);

  function begin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!passwordRef.current?.value) {
      setError(labels.wrongPassword);
      passwordRef.current?.focus();
      return;
    }
    setAsking(true);
  }

  async function confirmDeletion() {
    setAsking(false);
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: passwordRef.current?.value ?? "" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (res.ok && data.ok) {
        window.location.assign("/account-deletion?deleted=1");
        return;
      }
      setError(
        res.status === 429 ? (
          labels.rateLimited
        ) : data.message === "wrong_password" ? (
          labels.wrongPassword
        ) : isLoggedOut(res) ? (
          <LoggedOut labels={labels} />
        ) : (
          labels.error
        ),
      );
      passwordRef.current?.focus();
    } catch {
      setError(labels.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      method="post"
      action="/api/account/delete"
      onSubmit={begin}
      noValidate
      aria-labelledby={ids.heading}
      aria-describedby={ids.body}
    >
      <h3 id={ids.heading} className="vf-label text-base">
        {labels.heading}
      </h3>
      <p id={ids.body} className="vf-panel-text mt-0">
        {labels.body}
      </p>
      <label className="vf-label mt-3" htmlFor={ids.password}>
        {labels.password}
      </label>
      <input
        ref={passwordRef}
        id={ids.password}
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        className="vf-input"
        required
        aria-invalid={error === labels.wrongPassword || undefined}
      />
      <p role="alert" className={error ? "vf-notice vf-notice-error mt-3" : "sr-only"}>
        {error}
      </p>
      <div className="vf-panel-actions">
        <button
          type="submit"
          className="vf-btn vf-btn-sm vf-btn-danger"
          aria-disabled={busy || undefined}
        >
          {labels.submit}
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        title={labels.confirmTitle}
        body={labels.confirmBody}
        cancelLabel={labels.cancel}
        confirmLabel={labels.confirm}
        destructive
        onCancel={() => {
          setAsking(false);
          passwordRef.current?.focus();
        }}
        onConfirm={() => void confirmDeletion()}
      />
    </form>
  );
}
