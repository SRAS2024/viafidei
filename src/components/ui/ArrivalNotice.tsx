"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * What happened just before this page opened: above the log-in form, logged out of every
 * device, the password reset, the account made; above the sign-up form, why no account was
 * made, when that belongs to no one field; in Settings and the journal, a form that was not
 * read; after a deletion, that the account is gone. The words are on the page from the start,
 * where a live region stays silent, so focus goes to them and a screen reader says them. A
 * reader who had already moved into the page while it was loading is left there.
 */
export function ArrivalNotice({
  text,
  failed = false,
  id,
}: {
  text: ReactNode;
  failed?: boolean;
  id?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    ref.current?.focus();
  }, []);
  return (
    <p
      ref={ref}
      id={id}
      tabIndex={-1}
      className={`vf-notice mb-4 ${failed ? "vf-notice-error" : ""}`.trimEnd()}
    >
      {text}
    </p>
  );
}
