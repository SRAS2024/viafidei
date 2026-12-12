"use client";

import { useEffect, useRef } from "react";

/**
 * What has just happened to something that has left the page, with the control that was
 * pressed. Focus goes here in its place: a screen reader always speaks what focus lands on,
 * where a live region can be talked over, and the next stop from here is the list. A new
 * object is a new notice, even in the same words.
 */
export function LandingNotice({
  notice,
  className = "mb-4",
}: {
  notice: { text: string } | null;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (notice) ref.current?.focus();
  }, [notice]);
  if (!notice) return null;
  return (
    <p ref={ref} tabIndex={-1} className={`vf-notice ${className}`}>
      {notice.text}
    </p>
  );
}
