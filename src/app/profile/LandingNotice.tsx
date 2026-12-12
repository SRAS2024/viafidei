"use client";

import { useEffect, useRef } from "react";
import { stillAt } from "./still-at";

/**
 * `focus` is whether the reader goes to it. They stay where they are, and are only told, on
 * a control that is still there, or once they have gone on to something else (still-at.ts).
 */
export type Notice = { text: string; focus: boolean };

/**
 * What has just happened, often to something that has left the page with the control that
 * was pressed. Focus goes here in its place: a screen reader always speaks what focus lands
 * on, where a live region can be talked over, and the next stop from here is the list. A
 * new object is a new notice, even in the same words.
 */
export function LandingNotice({
  notice,
  className = "mb-4",
}: {
  notice: Notice | null;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  // Its own element for each notice: the same words in the same one are not announced.
  const shown = useRef({ notice, count: 0 });
  if (shown.current.notice !== notice) {
    shown.current = { notice, count: shown.current.count + 1 };
  }

  useEffect(() => {
    // Or at no place at all by now: the notice before this one may have had focus.
    if (notice && (notice.focus || stillAt(null))) ref.current?.focus();
  }, [notice]);

  const words = notice && (
    <p key={shown.current.count} ref={ref} tabIndex={-1} className={`vf-notice ${className}`}>
      {notice.text}
    </p>
  );
  return (
    <>
      {notice?.focus ? words : null}
      {/* On the page before there is anything to say, so its text is announced. */}
      <div role="status">{notice?.focus ? null : words}</div>
    </>
  );
}
