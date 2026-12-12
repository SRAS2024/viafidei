"use client";

import { useEffect, useRef, useState } from "react";
import { optimizeProfileImage } from "@/lib/media/image-optimizer";
import { sendToAgreementIfRequired } from "@/lib/legal/agreement-client";

import { isLoggedOut, LoggedOut } from "./logged-out";
import type { LoggedOutLabels } from "./logged-out-labels";

type Props = {
  initials: string;
  src?: string | null;
  editable?: boolean;
  /** The button's name: "Change photo". */
  tooltip: string;
  /**
   * Called after the optimized photo has been persisted by the server.
   * Lets the surrounding page refresh state if it cares (the component
   * itself already shows the optimized preview immediately).
   */
  onSaved?: (avatarUrl: string | null) => void;
  labels: LoggedOutLabels & {
    /** What the photo is called, for a reader who cannot see it. */
    name: string;
    saving: string;
    saved: string;
    error: string;
    unsupported: string;
    tooLarge: string;
  };
};

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "logged_out" }
  | { kind: "error"; message: string };

export function ProfileAvatar({
  initials,
  src,
  editable = false,
  tooltip,
  onSaved,
  labels,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(src ?? null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // Keep the preview in sync if the parent server-rendered a fresh src
  // (e.g. after navigation between profile pages).
  useEffect(() => {
    setPreviewSrc(src ?? null);
  }, [src]);

  // Auto-clear the "saved" toast after a moment so it doesn't linger.
  useEffect(() => {
    if (status.kind !== "saved") return;
    const timer = setTimeout(() => setStatus({ kind: "idle" }), 2200);
    return () => clearTimeout(timer);
  }, [status]);

  const saving = status.kind === "saving";
  const handleClick = () => {
    if (!saving) inputRef.current?.click();
  };

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset the input so re-selecting the same file still triggers change.
    e.target.value = "";
    if (!file) return;

    // From the first moment: a large photo takes a while to be made smaller.
    setStatus({ kind: "saving" });
    const optimized = await optimizeProfileImage(file);
    if (!optimized) {
      setStatus({ kind: "error", message: labels.unsupported });
      return;
    }

    // Show the optimized preview immediately so the user sees the new
    // photo before the network call finishes. If it is refused, the photo the
    // account still has comes back: one on the page reads as one that was saved.
    const before = previewSrc;
    const refused = (why: Status) => {
      setPreviewSrc(before);
      setStatus(why);
    };
    setPreviewSrc(optimized.dataUrl);

    try {
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dataUrl: optimized.dataUrl }),
      });
      // Left as it was before, for the browser may bring this very page back later.
      if (await sendToAgreementIfRequired(res)) return refused({ kind: "idle" });
      if (!res.ok) {
        if (isLoggedOut(res)) return refused({ kind: "logged_out" });
        return refused({
          kind: "error",
          message: res.status === 413 ? labels.tooLarge : labels.error,
        });
      }
      const json = (await res.json()) as {
        ok?: boolean;
        profile?: { avatarMedia?: { url?: string | null } | null };
      };
      const persistedUrl = json?.profile?.avatarMedia?.url ?? optimized.dataUrl;
      setPreviewSrc(persistedUrl);
      setStatus({ kind: "saved" });
      onSaved?.(persistedUrl);
    } catch {
      refused({ kind: "error", message: labels.error });
    }
  }

  const initialsLabel = initials.slice(0, 2).toUpperCase();
  const statusMessage =
    status.kind === "saving"
      ? labels.saving
      : status.kind === "saved"
        ? labels.saved
        : status.kind === "error"
          ? status.message
          : null;
  const statusTone = status.kind === "error" ? "vf-avatar-status-error" : "vf-avatar-status-info";

  return (
    <div className="vf-avatar-wrapper">
      <div className="vf-avatar" role="group" aria-label={labels.name}>
        {previewSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewSrc} alt="" className="vf-avatar-img" />
        ) : (
          <span aria-hidden="true">{initialsLabel}</span>
        )}

        {editable ? (
          <>
            <button
              type="button"
              onClick={handleClick}
              aria-label={tooltip}
              data-tooltip={tooltip}
              className="vf-avatar-edit vf-tooltip"
              // Not `disabled`: focus would fall off it while the photo is saved.
              aria-disabled={saving}
              aria-busy={saving}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
              </svg>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFile}
              aria-hidden="true"
              tabIndex={-1}
            />
          </>
        ) : null}
      </div>

      {/* Kept on the page empty, so its text is announced when it arrives. */}
      {editable ? (
        <p className={`vf-avatar-status ${statusTone}`} role="status" aria-live="polite">
          {statusMessage}
        </p>
      ) : null}
      {status.kind === "logged_out" ? (
        <p role="alert" className="vf-notice vf-notice-error">
          <LoggedOut labels={labels} />
        </p>
      ) : null}
    </div>
  );
}
