"use client";

import { useRef, useState } from "react";

import {
  AGREEMENT_FIELD,
  AGREEMENT_SHA_FIELD,
  AGREEMENT_VERSION_FIELD,
  FAITH_FIELD,
} from "@/lib/legal/fields";

/**
 * The clickwrap boxes (docs/legal/implementation.md §4), shared by the sign-up form and
 * the acceptance screen: the key points, a link to the whole Agreement, the agreement
 * box and the faith-consent box, both unchecked to start. The submit button stays
 * enabled: pressing it with a box unchecked keeps the person here, moves focus to the
 * first unchecked box and says "Check the boxes to continue." (a disabled button is
 * skipped or read as dimmed with no reason).
 */

export type AgreementConsentLabels = {
  /** The group's name ("Via Fidei Agreement"). */
  legend: string;
  keyPoints: string;
  points: readonly string[];
  read: string;
  agreement: string;
  faith: string;
  englishGoverns: string;
  missing: string;
};

export function useAgreementConsent(initiallyMissing = false) {
  const agreementRef = useRef<HTMLInputElement>(null);
  const faithRef = useRef<HTMLInputElement>(null);
  const [missing, setMissing] = useState(initiallyMissing);
  /** True when both boxes are checked; otherwise focuses the first unchecked one. */
  function check(): boolean {
    const first = [agreementRef.current, faithRef.current].find((box) => box && !box.checked);
    if (!first) {
      setMissing(false);
      return true;
    }
    setMissing(true);
    first.focus();
    return false;
  }
  return { agreementRef, faithRef, missing, setMissing, check };
}

export function AgreementConsent({
  labels,
  version,
  sha256,
  consent,
  idPrefix = "agreement",
  showPoints = true,
}: {
  labels: AgreementConsentLabels;
  version: string;
  sha256: string;
  consent: ReturnType<typeof useAgreementConsent>;
  idPrefix?: string;
  showPoints?: boolean;
}) {
  const errorId = `${idPrefix}-missing`;
  const invalid = consent.missing ? { "aria-invalid": true, "aria-describedby": errorId } : {};
  return (
    <fieldset className="vf-consent" data-testid="agreement-consent">
      <legend className="sr-only">{labels.legend}</legend>
      <input type="hidden" name={AGREEMENT_VERSION_FIELD} value={version} />
      <input type="hidden" name={AGREEMENT_SHA_FIELD} value={sha256} />
      {showPoints ? (
        <>
          <h2 className="vf-subhead-sm" id={`${idPrefix}-points`}>
            {labels.keyPoints}
          </h2>
          <ul className="vf-consent-points" aria-labelledby={`${idPrefix}-points`}>
            {labels.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </>
      ) : null}
      <p>
        <a href="/agreement" target="_blank" rel="noopener" className="vf-link">
          {labels.read}
        </a>
      </p>
      {consent.missing ? (
        <p id={errorId} role="alert" className="vf-notice vf-notice-error">
          {labels.missing}
        </p>
      ) : null}
      <div className="vf-consent-box">
        <input
          ref={consent.agreementRef}
          id={`${idPrefix}-accept`}
          name={AGREEMENT_FIELD}
          type="checkbox"
          value="on"
          onChange={() => consent.missing && consent.setMissing(false)}
          {...invalid}
        />
        <label htmlFor={`${idPrefix}-accept`}>{labels.agreement}</label>
      </div>
      <div className="vf-consent-box">
        <input
          ref={consent.faithRef}
          id={`${idPrefix}-faith`}
          name={FAITH_FIELD}
          type="checkbox"
          value="on"
          onChange={() => consent.missing && consent.setMissing(false)}
          {...invalid}
        />
        <label htmlFor={`${idPrefix}-faith`}>{labels.faith}</label>
      </div>
      <p className="vf-form-note">{labels.englishGoverns}</p>
    </fieldset>
  );
}
