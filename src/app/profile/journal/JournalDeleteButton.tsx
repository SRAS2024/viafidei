"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

type Props = {
  entryId: string;
  entryTitle: string;
  labels: {
    delete: string;
    cancel: string;
    confirmTitle: string;
    confirmBody: string;
  };
};

export function JournalDeleteButton({ entryId, entryTitle, labels }: Props) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  /** Which page of which entries this one is on, where the reader comes back to. */
  const query = useSearchParams().toString();

  return (
    <>
      <button
        type="button"
        className="vf-link-danger"
        aria-label={`${labels.delete}: ${entryTitle}`}
        onClick={() => setOpen(true)}
      >
        {labels.delete}
      </button>
      <form
        ref={formRef}
        method="post"
        action={`/api/journal/${entryId}/delete`}
        className="hidden"
      >
        <input type="hidden" name="next" value={`/profile/journal${query && `?${query}`}`} />
      </form>
      <ConfirmDialog
        open={open}
        title={labels.confirmTitle}
        body={labels.confirmBody}
        entityName={entryTitle}
        cancelLabel={labels.cancel}
        confirmLabel={labels.delete}
        destructive
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          formRef.current?.submit();
        }}
      />
    </>
  );
}
