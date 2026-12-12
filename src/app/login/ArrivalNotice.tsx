"use client";

import { useEffect, useRef } from "react";

/**
 * What just happened, above the log-in form: logged out of every device, the password reset,
 * the account made. The words are on the page from the start, where a live region stays
 * silent, so focus goes to them and a screen reader says them. A reader who had already
 * moved into the form while the page was loading is left there.
 */
export function ArrivalNotice({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    ref.current?.focus();
  }, []);
  return (
    <p ref={ref} tabIndex={-1} className="vf-notice mb-4">
      {text}
    </p>
  );
}
