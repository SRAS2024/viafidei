"use client";

import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useModalDialog } from "@/components/ui/useModalDialog";
import { DEGREES, type Degree } from "@/lib/sacraments/received";

export type HolyOrdersDialogLabels = {
  /** The sacrament's name: the dialog's title. */
  title: string;
  /** "Which order did you receive?": the three choices' legend. */
  lede: string;
  degrees: Readonly<Record<Degree, string>>;
  save: string;
  cancel: string;
  /** "Remove Holy Orders", offered once one is recorded. */
  remove: string;
};

type Props = {
  open: boolean;
  /** The order recorded now; null for none, or for the Holy Orders of before, which has none. */
  current: Degree | null;
  /** Holy Orders is recorded, so it can be removed from here. */
  received: boolean;
  labels: HolyOrdersDialogLabels;
  onCancel: () => void;
  onChoose: (degree: Degree) => void;
  onRemove: () => void;
};

/**
 * The choice of the order received: deacon, priest or bishop, as three radio buttons in a
 * group, with the one recorded already chosen. Choosing moves the choice only, as radio
 * buttons do with the arrow keys; Save records it. Once Holy Orders is recorded the dialog
 * also offers to remove it, which asks first (SacramentAdd). Focus starts on the order chosen
 * (or the first), stays inside, and goes back to the control that opened it; Escape and a
 * press outside close it.
 */
export function HolyOrdersDialog({
  open,
  current,
  received,
  labels,
  onCancel,
  onChoose,
  onRemove,
}: Props) {
  const [choice, setChoice] = useState<Degree | null>(current);
  const [wasOpen, setWasOpen] = useState(open);
  // Each opening starts from what is recorded, not from a choice left unsaved last time.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setChoice(current);
  }
  const firstRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const name = useId();
  const dialogRef = useModalDialog({ open, onClose: onCancel, initialFocusRef: firstRef });

  if (!open || typeof document === "undefined") return null;

  const focusOn = current ?? DEGREES[0];
  const unchosen = choice === null;

  // Portalled to <body>, as ConfirmDialog is, so it paints above the sticky header.
  return createPortal(
    // Backdrop dismiss-on-click; Escape is the keyboard's way, in useModalDialog.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      className="vf-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="vf-modal vf-modal-narrow"
      >
        <h2 id={titleId} className="vf-modal-title">
          {labels.title}
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (choice === null) return;
            if (choice === current) onCancel();
            else onChoose(choice);
          }}
        >
          <fieldset className="vf-orders">
            <legend className="vf-modal-body">{labels.lede}</legend>
            <div className="vf-give-choices vf-orders-choices">
              {DEGREES.map((degree) => (
                <label key={degree} className="vf-give-choice">
                  <input
                    ref={degree === focusOn ? firstRef : undefined}
                    type="radio"
                    name={name}
                    value={degree}
                    checked={choice === degree}
                    onChange={() => setChoice(degree)}
                  />
                  <span>{labels.degrees[degree]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="vf-modal-actions">
            <button type="button" className="vf-btn vf-btn-ghost" onClick={onCancel}>
              {labels.cancel}
            </button>
            {/* Not `disabled`: it stays in the order of Tab and is heard as dimmed. */}
            <button type="submit" className="vf-btn vf-btn-primary" aria-disabled={unchosen}>
              {labels.save}
            </button>
          </div>
          {received ? (
            <button
              type="button"
              className="vf-btn vf-btn-ghost vf-orders-remove"
              onClick={onRemove}
            >
              {labels.remove}
            </button>
          ) : null}
        </form>
      </div>
    </div>,
    document.body,
  );
}
