"use client";

import Link from "next/link";
import { useEffect, useId, useState, useSyncExternalStore } from "react";

import { TermsChanges } from "@/components/legal/TermsChanges";
import { LOADING_SPOKEN_AFTER_MS } from "@/components/ui/LoadingStatus";
import type { TermsChange } from "@/lib/legal/changes";
import { TERMS_PATH } from "@/lib/legal/pages";
import { keepTermsTold, termsToldTo } from "@/lib/legal/terms-notice-store";

export type TermsUpdateNoticeLabels = { title: string; read: string; ok: string };

const noSubscription = () => () => {};

/**
 * The one-time notice on Profile that the Terms & Conditions were updated, for a version
 * that asks no one to agree again: the day, what changed, a link to read them and OK.
 * Shown once per version, for each account, in this browser (Agreement section 32).
 *
 * Only the browser knows what was closed, so the notice arrives once the page's script
 * runs: its place is a status region that is on the page from the start, so a screen reader
 * says it when it comes, and no one ever sees a notice they have closed. Where the browser
 * made the page itself (a link within the site), the region is as new as the notice would
 * be, and VoiceOver says nothing of a region that arrives holding its words: the notice
 * then follows a moment later, as the loading messages do (LoadingStatus). OK closes it and
 * puts focus on the page's heading, which comes right after it.
 */
export function TermsUpdateNotice({
  account,
  changes,
  labels,
  locale,
  focusId,
}: {
  /** The account's name in this browser's storage (termsNoticeAccount). */
  account: string;
  /** Every version since the one the member agreed to, newest first. */
  changes: readonly TermsChange[];
  labels: TermsUpdateNoticeLabels;
  locale: string;
  /** The page's heading, where focus goes when the notice closes. */
  focusId: string;
}) {
  // False on the server and while hydrating what it sent; true when the browser made the page.
  const madeHere = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [waits] = useState(madeHere);
  const [untold, setUntold] = useState<readonly TermsChange[]>([]);
  const titleId = useId();

  useEffect(() => {
    const tell = () => {
      const told = termsToldTo(account);
      setUntold(changes.filter((one) => told === null || one.version > told));
    };
    if (!waits) return tell();
    const timer = window.setTimeout(tell, LOADING_SPOKEN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [account, changes, waits]);

  const keep = () => {
    const newest = untold[0];
    if (newest) keepTermsTold(account, newest.version);
  };

  function close() {
    keep();
    setUntold([]);
    document.getElementById(focusId)?.focus();
  }

  return (
    <div role="status" className="vf-terms-notice">
      {untold.length > 0 ? (
        <section aria-labelledby={titleId} className="vf-notice">
          <h2 id={titleId} className="vf-terms-notice-title">
            {labels.title}
          </h2>
          <TermsChanges changes={untold} locale={locale} dated />
          <div className="vf-terms-notice-actions">
            {/* Reading them is being told, so the notice does not come back after it. */}
            <Link href={TERMS_PATH} className="vf-btn vf-btn-sm vf-btn-ghost" onClick={keep}>
              {labels.read}
            </Link>
            <button type="button" className="vf-btn vf-btn-sm vf-btn-ghost" onClick={close}>
              {labels.ok}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
