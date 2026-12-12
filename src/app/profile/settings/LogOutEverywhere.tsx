"use client";

import { useRef, useState } from "react";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

type Labels = {
  heading: string;
  body: string;
  confirmTitle: string;
  confirmBody: string;
  cancel: string;
  busy: string;
  rateLimited: string;
  /** No answer came back, so the member's connection is where to look. */
  noAnswer: string;
  /** The server answered that it could not, so their connection is not the trouble. */
  failed: string;
};

/** How long an answer is waited for before the member is told that none came. */
const ANSWER_WAIT_MS = 30_000;

/**
 * Log out of every device, on Settings: a dialog that opens on Cancel, then every website
 * and app login of this account ends, this browser's too, and the browser goes to the log-in
 * page, which says so.
 *
 * A first try whose answer got lost has usually worked all the same, and the next one then
 * finds this browser logged out already. That is told apart from a login that had ended
 * some other way, after which the other devices may still be logged in.
 */
export function LogOutEverywhere({ account, labels }: { account: string; labels: Labels }) {
  const sending = useRef(false);
  const mayHaveWorked = useRef(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logOutEverywhere() {
    setAsking(false);
    if (sending.current) return;
    sending.current = true;
    setError(null);
    setBusy(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), ANSWER_WAIT_MS);
    let message = labels.failed;
    try {
      const res = await fetch("/api/account/logout-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      const alreadyDone = res.status === 401 && data.message === "ended" && mayHaveWorked.current;
      if ((res.ok && data.ok) || alreadyDone) {
        window.location.assign("/login?notice=logged_out_everywhere");
        return;
      }
      // Logged out here already, or someone else is logged in here now.
      if (res.status === 401 || res.status === 409) {
        window.location.assign("/login?notice=login_ended&next=/profile/settings");
        return;
      }
      if (res.status === 429) message = labels.rateLimited;
      else if (res.ok || res.status >= 500) mayHaveWorked.current = true;
    } catch {
      mayHaveWorked.current = true;
      message = labels.noAnswer;
    } finally {
      window.clearTimeout(timer);
    }
    sending.current = false;
    setBusy(false);
    setError(message);
  }

  return (
    <div>
      <h3 className="vf-label text-base">{labels.heading}</h3>
      <p className="vf-panel-text mt-0">{labels.body}</p>
      <p role="alert" className={error ? "vf-notice vf-notice-error mt-3" : "sr-only"}>
        {error ?? ""}
      </p>
      <p role="status" className={busy ? "vf-notice mt-3" : "sr-only"}>
        {busy ? labels.busy : ""}
      </p>
      <div className="vf-panel-actions">
        <button
          type="button"
          className="vf-btn vf-btn-sm vf-btn-ghost"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!sending.current) setAsking(true);
          }}
        >
          {labels.heading}
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        title={labels.confirmTitle}
        body={labels.confirmBody}
        cancelLabel={labels.cancel}
        confirmLabel={labels.heading}
        destructive
        onCancel={() => setAsking(false)}
        onConfirm={() => void logOutEverywhere()}
      />
    </div>
  );
}
