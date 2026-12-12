"use client";

import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { colon } from "@/lib/i18n/typography";
import type { ChangeLabels } from "./change-labels";
import { ChangeAlert, sendChange, type ChangeProblem } from "./member-change";
import { stillAt } from "./still-at";

type Props = {
  /** What deletes it, and how. */
  url: string;
  method?: "DELETE" | "POST";
  /** Names the row to a screen reader, among a page of identical buttons. */
  name: string;
  labels: {
    delete: string;
    cancel: string;
    deleteTitle: string;
    /** `{name}` is the row's. */
    deleteBody: string;
    /** Said when it was not deleted, for a reason that is none of the shared ones. */
    deleteFailed: string;
    change: ChangeLabels;
  };
  /** The page to come back to after logging in or accepting the Agreement. */
  next: string;
  /** `here` is whether the reader is still on the button, which goes with its row. */
  onDeleted: (here: boolean) => void;
};

/** The button that deletes a milestone or a journal entry, once the reader has confirmed it. */
export function DeleteButton({ url, method = "DELETE", name, labels, next, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  async function remove() {
    setOpen(false);
    if (busy) return;
    setProblem(null);
    setBusy(true);
    const { failure } = await sendChange(url, method);
    setBusy(false);
    // Deleted already, in the app or another window, is what was asked for.
    if (failure && failure !== "gone") setProblem({ failure, message: labels.deleteFailed });
    else onDeleted(stillAt(buttonRef.current));
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="vf-link-danger"
        aria-disabled={busy}
        aria-busy={busy}
        aria-label={`${labels.delete}${colon(labels.change.locale)}${name}`}
        onClick={() => {
          if (!busy) setOpen(true);
        }}
      >
        {labels.delete}
      </button>
      <ChangeAlert problem={problem} labels={labels.change} next={next} className="w-full" />
      <ConfirmDialog
        open={open}
        title={labels.deleteTitle}
        body={labels.deleteBody}
        entityName={name}
        cancelLabel={labels.cancel}
        confirmLabel={labels.delete}
        destructive
        onCancel={() => setOpen(false)}
        onConfirm={() => void remove()}
      />
    </>
  );
}
