"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { AGREEMENT_SHA_FIELD, AGREEMENT_VERSION_FIELD, TERMS_FIELD } from "@/lib/legal/fields";
import { TERMS_PATH } from "@/lib/legal/pages";

/**
 * The one control that agrees to the Terms & Conditions, shared by the sign-up form and the
 * acceptance page (owner, 2026-12-11): an empty box and the words "I Agree with Terms &
 * Conditions". What agreeing means (the Privacy Policy too, at sign-up and at every later
 * update, and the consent to keep what a member saves) is in the Terms & Conditions
 * themselves, section 2, not here.
 *
 * A screen reader meets two stops: the box, whose name is exactly the sentence, and the
 * link "Terms & Conditions", which says that it opens in a new tab. The words around the
 * link are the box's own name, so they are not read a second time. Pressing the words
 * checks the box; pressing the link only opens the page.
 *
 * The submit button stays enabled: pressing it with the box empty keeps the person here,
 * moves focus to the box and says "Check this box to continue." (a disabled button is
 * skipped or read as dimmed with no reason).
 */

/** The words of the control; the sentence is taken apart by linkParts. */
export type AgreementConsentLabels = {
  /** The whole sentence: the box's name. */
  name: string;
  before: string;
  /** The link's own words. */
  link: string;
  after: string;
  /** "(opens in a new tab)", for a screen reader, on the link only. */
  opensInNewTab: string;
  missing: string;
};

export interface AgreementConsentState {
  boxRef: React.RefObject<HTMLInputElement>;
  /** How many presses found the box empty since it was last checked; 0 shows no message. */
  missing: number;
  clearMissing: () => void;
  /** True when the box is checked; otherwise says so next to it and moves focus to it. */
  check: () => boolean;
}

export function useAgreementConsent(initiallyMissing = false): AgreementConsentState {
  const boxRef = useRef<HTMLInputElement>(null);
  const [missing, setMissing] = useState(initiallyMissing ? 1 : 0);
  const focusNext = useRef(false);

  // Once the message is on the page: the box is then read with it, and the two are brought
  // into view together, however large the text.
  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    const box = boxRef.current;
    if (!box) return;
    box.focus({ preventScroll: true });
    const message = box.getAttribute("aria-describedby");
    if (message) document.getElementById(message)?.scrollIntoView?.({ block: "nearest" });
    box.scrollIntoView?.({ block: "nearest" });
  }, [missing]);

  const clearMissing = useCallback(() => setMissing(0), []);
  const check = useCallback(() => {
    if (boxRef.current?.checked) {
      setMissing(0);
      return true;
    }
    focusNext.current = true;
    setMissing((presses) => presses + 1);
    return false;
  }, []);
  return { boxRef, missing, clearMissing, check };
}

export function AgreementConsent({
  labels,
  version,
  sha256,
  consent,
  idPrefix = "agreement",
}: {
  labels: AgreementConsentLabels;
  version: string;
  sha256: string;
  consent: AgreementConsentState;
  idPrefix?: string;
}) {
  const boxId = `${idPrefix}-accept`;
  const errorId = `${idPrefix}-missing`;
  return (
    <div className="vf-consent" data-testid="agreement-consent">
      <input type="hidden" name={AGREEMENT_VERSION_FIELD} value={version} />
      <input type="hidden" name={AGREEMENT_SHA_FIELD} value={sha256} />
      {/* The whole row is the label, so a finger anywhere on it but the link checks the box. */}
      <label htmlFor={boxId} className="vf-consent-box vf-consent-terms">
        <input
          ref={consent.boxRef}
          id={boxId}
          name={TERMS_FIELD}
          type="checkbox"
          value="on"
          aria-label={labels.name}
          aria-invalid={consent.missing ? true : undefined}
          aria-describedby={consent.missing ? errorId : undefined}
          onChange={() => consent.missing && consent.clearMissing()}
        />
        <span>
          {labels.before ? <span aria-hidden="true">{labels.before}</span> : null}
          <a href={TERMS_PATH} target="_blank" rel="noopener noreferrer" className="vf-link">
            {labels.link}
            <span className="sr-only"> {labels.opensInNewTab}</span>
          </a>
          {labels.after ? <span aria-hidden="true">{labels.after}</span> : null}
        </span>
      </label>
      {consent.missing ? (
        // Made anew at each press, so that a second press is said as the first was.
        <p key={consent.missing} id={errorId} role="alert" className="vf-field-error">
          {labels.missing}
        </p>
      ) : null}
    </div>
  );
}
