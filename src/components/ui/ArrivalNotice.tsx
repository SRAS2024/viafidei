"use client";

import { useEffect, useRef } from "react";

/**
 * What happened just before this page opened: above the log-in form, logged out of every
 * device, the password reset, the account made; in Settings, a form that was not read. The
 * words are on the page from the start, where a live region stays silent, so focus goes to
 * them and a screen reader says them. A reader who had already moved into the page while it
 * was loading is left there.
 */
export function ArrivalNotice({ text, failed = false }: { text: string; failed?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    ref.current?.focus();
  }, []);
  return (
    <p
      ref={ref}
      tabIndex={-1}
      className={`vf-notice mb-4 ${failed ? "vf-notice-error" : ""}`.trimEnd()}
    >
      {text}
    </p>
  );
}
