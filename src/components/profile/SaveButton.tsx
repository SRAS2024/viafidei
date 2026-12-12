"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoginRequiredPopup } from "@/components/ui/LoginRequiredPopup";
import { sendToAgreementIfRequired } from "@/lib/legal/agreement-client";

import { isLoggedOut, LoggedOut } from "./logged-out";
import { noteSaved, useSaved } from "./saved-here";

// One segment per /api/saved/* route. Each must have a matching
// src/app/api/saved/<kind>/route.ts; see SAVEABLE_CONTENT.
export type SaveKind =
  | "prayers"
  | "saints"
  | "apparitions"
  | "devotions"
  | "parishes"
  | "novenas"
  | "guides"
  | "marian-titles"
  | "popes"
  | "doctors"
  | "sacraments"
  | "spiritual-practices"
  | "church-documents"
  | "liturgical"
  | "rites";

type Props = {
  kind: SaveKind;
  entityId: string;
  initiallySaved: boolean;
  /** When false, clicking the button opens the login-required popup instead. */
  isAuthed?: boolean;
  labels?: {
    save?: string;
    saved?: string;
    remove?: string;
    cancel?: string;
    confirmRemove?: string;
    loginRequired?: string;
    loginCta?: string;
    registerCta?: string;
    close?: string;
    failed?: string;
    removeFailed?: string;
    signedOut?: string;
    logInNewTab?: string;
  };
  className?: string;
};

const DEFAULT_LABELS = {
  save: "Favorite",
  saved: "Favorited",
  remove: "Remove",
  cancel: "Cancel",
  confirmRemove: "Remove this from your favorites?",
  loginRequired: "You must have an account for this action.",
  loginCta: "Log In",
  registerCta: "Create Account",
  close: "Close",
  failed: "Could not save. Please try again.",
  removeFailed: "Could not remove. Please try again.",
  signedOut:
    "You have been logged out, so nothing was changed. Log in again in a new tab, then come back and try again.",
  logInNewTab: "Log in (opens in a new tab)",
};

export function SaveButton({
  kind,
  entityId,
  initiallySaved,
  isAuthed = true,
  labels,
  className,
}: Props) {
  const merged = { ...DEFAULT_LABELS, ...labels };
  const saved = useSaved(kind, entityId, initiallySaved, labels);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<"failed" | "removeFailed" | "logged_out" | null>(null);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/saved/${kind}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: entityId }),
        });
        if (await sendToAgreementIfRequired(res)) return;
        if (!res.ok) return setError(isLoggedOut(res) ? "logged_out" : "failed");
        noteSaved(kind, entityId, true);
      } catch {
        setError("failed");
      }
    });
  }

  function remove() {
    setConfirmingRemoval(false);
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/saved/${kind}?id=${encodeURIComponent(entityId)}`, {
          method: "DELETE",
        });
        if (!res.ok) return setError(isLoggedOut(res) ? "logged_out" : "removeFailed");
        noteSaved(kind, entityId, false);
      } catch {
        setError("removeFailed");
      }
    });
  }

  function toggle() {
    if (pending) return;
    if (!isAuthed) {
      setShowLoginPrompt(true);
      return;
    }
    if (saved) setConfirmingRemoval(true);
    else save();
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={toggle}
        aria-disabled={pending}
        aria-busy={pending}
        aria-pressed={saved}
        className="vf-btn vf-btn-sm vf-btn-ghost"
      >
        {saved ? merged.saved : merged.save}
      </button>
      {error ? (
        <p role="alert" className="vf-field-error">
          {error === "logged_out" ? <LoggedOut labels={merged} /> : merged[error]}
        </p>
      ) : null}
      <LoginRequiredPopup
        open={showLoginPrompt}
        onClose={() => setShowLoginPrompt(false)}
        message={merged.loginRequired}
        loginLabel={merged.loginCta}
        registerLabel={merged.registerCta}
        closeLabel={merged.close}
      />
      <ConfirmDialog
        open={confirmingRemoval}
        title={merged.confirmRemove}
        body=""
        cancelLabel={merged.cancel}
        confirmLabel={merged.remove}
        destructive
        onCancel={() => setConfirmingRemoval(false)}
        onConfirm={remove}
      />
    </div>
  );
}
