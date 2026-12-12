"use client";

import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChangeAlert, sendChange, type ChangeProblem } from "../member-change";
import { stillAt } from "../still-at";
import type { MilestoneLabels } from "./labels";

type Props = {
  milestoneId: string;
  milestoneTitle: string;
  labels: MilestoneLabels;
  /** `here` is whether the reader is still on the button, which goes with its milestone. */
  onRemoved: (here: boolean) => void;
};

export function MilestoneDeleteButton({ milestoneId, milestoneTitle, labels, onRemoved }: Props) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  async function remove() {
    setOpen(false);
    if (busy) return;
    setProblem(null);
    setBusy(true);
    const { failure } = await sendChange(`/api/milestones/${milestoneId}`, "DELETE");
    setBusy(false);
    // Removed already, in the app or another window, is what was asked for.
    if (failure && failure !== "gone") setProblem({ failure, message: labels.removeFailed });
    else onRemoved(stillAt(buttonRef.current));
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="vf-link-danger"
        aria-disabled={busy}
        aria-busy={busy}
        aria-label={`${labels.delete}: ${milestoneTitle}`}
        onClick={() => {
          if (!busy) setOpen(true);
        }}
      >
        {labels.delete}
      </button>
      <ChangeAlert
        problem={problem}
        labels={labels.change}
        next="/profile/milestones"
        className="w-full"
      />
      <ConfirmDialog
        open={open}
        title={labels.deleteTitle}
        body={labels.deleteBody}
        entityName={milestoneTitle}
        cancelLabel={labels.cancel}
        confirmLabel={labels.delete}
        destructive
        onCancel={() => setOpen(false)}
        onConfirm={() => void remove()}
      />
    </>
  );
}
